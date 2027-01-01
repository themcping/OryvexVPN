package oryvexdt

import (
	"context"
	"fmt"
	"net"
	"sort"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	utls "github.com/refraction-networking/utls"
)

// DefaultGoogleFrontSNIs lists verified Google-owned front SNIs compatible with
// Google's global TLS frontends when direct drive.googleapis.com SNI is filtered.
var DefaultGoogleFrontSNIs = []string{
	"www.google.com",
	"google.com",
	"dl.google.com",
	"update.googleapis.com",
	"fonts.googleapis.com",
	"accounts.google.com",
}

// DefaultGoogleEdgeIPs is a curated set of Google Global Frontend (GFE) anycast
// edge IPv4 addresses across diverse Google ASN prefixes for latency scanning and failover.
var DefaultGoogleEdgeIPs = []string{
	"216.239.38.120",
	"216.239.36.120",
	"216.239.34.120",
	"216.239.32.120",
	"142.250.185.100",
	"142.250.184.206",
	"142.250.186.110",
	"142.250.179.174",
	"142.250.74.110",
	"142.250.190.46",
	"142.251.36.142",
	"142.251.39.110",
	"142.251.32.46",
	"172.217.16.174",
	"172.217.18.110",
	"172.217.22.142",
	"172.217.168.206",
	"216.58.206.78",
	"216.58.212.142",
	"74.125.206.100",
}

// ResolveUTLSClientHelloID maps a user-friendly uTLS profile name to a uTLS ClientHelloID.
func ResolveUTLSClientHelloID(profile string) utls.ClientHelloID {
	switch strings.ToLower(strings.TrimSpace(profile)) {
	case "firefox":
		return utls.HelloFirefox_Auto
	case "safari":
		return utls.HelloSafari_Auto
	case "ios":
		return utls.HelloIOS_Auto
	case "random", "randomized":
		return utls.HelloRandomizedALPN
	case "chrome", "":
		return utls.HelloChrome_Auto
	default:
		return utls.HelloChrome_Auto
	}
}

// NormalizeUTLSProfile returns the canonical uTLS profile string.
func NormalizeUTLSProfile(profile string) string {
	switch strings.ToLower(strings.TrimSpace(profile)) {
	case "firefox":
		return "firefox"
	case "safari":
		return "safari"
	case "ios":
		return "ios"
	case "random", "randomized":
		return "random"
	default:
		return "chrome"
	}
}

// ResolveFrontSNI returns the active Google front SNI for a given route and attempt index.
func ResolveFrontSNI(route RouteConfig, attempt int) string {
	custom := strings.TrimSpace(route.FrontSNI)
	if !route.SNIRotation {
		if custom != "" {
			return custom
		}
		return DefaultGoogleFrontSNIs[0]
	}
	pool := make([]string, 0, len(DefaultGoogleFrontSNIs)+1)
	if custom != "" {
		pool = append(pool, custom)
	}
	for _, s := range DefaultGoogleFrontSNIs {
		if !strings.EqualFold(s, custom) {
			pool = append(pool, s)
		}
	}
	if attempt < 0 {
		attempt = 0
	}
	return pool[attempt%len(pool)]
}

// fragmentedConn wraps a net.Conn and splits the initial TLS ClientHello record
// (content type 0x16) into small TCP writes separated by a brief delay to evade
// stateful DPI SNI inspection and throttling. Subsequent writes pass through directly.
type fragmentedConn struct {
	net.Conn
	chunkSize int
	delay     time.Duration
	done      atomic.Bool
}

func newFragmentedConn(conn net.Conn, chunkSize int, delayMS int) net.Conn {
	if chunkSize <= 0 {
		chunkSize = 40
	}
	if chunkSize < 8 {
		chunkSize = 8
	}
	if chunkSize > 512 {
		chunkSize = 512
	}
	if delayMS < 0 {
		delayMS = 0
	}
	if delayMS > 200 {
		delayMS = 200
	}
	return &fragmentedConn{
		Conn:      conn,
		chunkSize: chunkSize,
		delay:     time.Duration(delayMS) * time.Millisecond,
	}
}

func (fc *fragmentedConn) Write(p []byte) (int, error) {
	if fc.done.Load() || len(p) <= fc.chunkSize || len(p) == 0 || p[0] != 0x16 {
		return fc.Conn.Write(p)
	}
	if !fc.done.CompareAndSwap(false, true) {
		return fc.Conn.Write(p)
	}
	total := 0
	for total < len(p) {
		end := total + fc.chunkSize
		if end > len(p) {
			end = len(p)
		}
		n, err := fc.Conn.Write(p[total:end])
		total += n
		if err != nil {
			return total, err
		}
		if total < len(p) && fc.delay > 0 {
			time.Sleep(fc.delay)
		}
	}
	return total, nil
}

// EdgeScanOptions configures the Google Edge IP scanner.
type EdgeScanOptions struct {
	Candidates      []string
	SNI             string
	Port            int
	Timeout         time.Duration
	MaxConcurrency  int
	TLSFragment     bool
	FragmentBytes   int
	FragmentDelayMS int
	UTLSProfile     string
	SkipVerify      bool // Used only in local unit tests with self-signed certs
}

// EdgeScanResult holds latency and TLS probe status for one Google Edge IP.
type EdgeScanResult struct {
	IP        string `json:"ip"`
	SNI       string `json:"sni"`
	LatencyMS int64  `json:"latency_ms"`
	Reachable bool   `json:"reachable"`
	Error     string `json:"error,omitempty"`
}

// ScanGoogleEdgeIPs concurrently probes candidate Google Edge IPs via TCP + uTLS
// handshake (with optional ClientHello fragmentation) and returns results sorted
// fastest reachable IP first.
func ScanGoogleEdgeIPs(ctx context.Context, opts EdgeScanOptions) []EdgeScanResult {
	candidates := opts.Candidates
	if len(candidates) == 0 {
		candidates = DefaultGoogleEdgeIPs
	}
	sni := strings.TrimSpace(opts.SNI)
	if sni == "" {
		sni = DefaultGoogleFrontSNIs[0]
	}
	port := opts.Port
	if port <= 0 {
		port = 443
	}
	timeout := opts.Timeout
	if timeout <= 0 {
		timeout = 3 * time.Second
	}
	maxConc := opts.MaxConcurrency
	if maxConc <= 0 {
		maxConc = 8
	}
	helloID := ResolveUTLSClientHelloID(opts.UTLSProfile)

	results := make([]EdgeScanResult, len(candidates))
	sem := make(chan struct{}, maxConc)
	var wg sync.WaitGroup

	for i, rawIP := range candidates {
		ip := strings.TrimSpace(rawIP)
		if ip == "" {
			continue
		}
		wg.Add(1)
		go func(idx int, targetIP string) {
			defer wg.Done()
			select {
			case sem <- struct{}{}:
				defer func() { <-sem }()
			case <-ctx.Done():
				results[idx] = EdgeScanResult{IP: targetIP, SNI: sni, Error: ctx.Err().Error()}
				return
			}
			results[idx] = probeSingleEdgeIP(ctx, targetIP, port, sni, timeout, helloID, opts)
		}(i, ip)
	}
	wg.Wait()

	filtered := make([]EdgeScanResult, 0, len(results))
	for _, r := range results {
		if r.IP != "" {
			filtered = append(filtered, r)
		}
	}
	sort.Slice(filtered, func(i, j int) bool {
		if filtered[i].Reachable != filtered[j].Reachable {
			return filtered[i].Reachable
		}
		if filtered[i].Reachable {
			return filtered[i].LatencyMS < filtered[j].LatencyMS
		}
		return filtered[i].IP < filtered[j].IP
	})
	return filtered
}

func probeSingleEdgeIP(
	ctx context.Context,
	ip string,
	port int,
	sni string,
	timeout time.Duration,
	helloID utls.ClientHelloID,
	opts EdgeScanOptions,
) EdgeScanResult {
	probeCtx, cancel := context.WithTimeout(ctx, timeout)
	defer cancel()

	addr := net.JoinHostPort(ip, fmt.Sprintf("%d", port))
	dialer := &net.Dialer{Timeout: timeout}
	started := time.Now()
	raw, err := dialer.DialContext(probeCtx, "tcp", addr)
	if err != nil {
		return EdgeScanResult{IP: ip, SNI: sni, Reachable: false, Error: err.Error()}
	}
	defer raw.Close()

	conn := raw
	if opts.TLSFragment {
		conn = newFragmentedConn(raw, opts.FragmentBytes, opts.FragmentDelayMS)
	}
	uconn := utls.UClient(conn, &utls.Config{
		ServerName:         sni,
		MinVersion:         utls.VersionTLS12,
		InsecureSkipVerify: opts.SkipVerify,
	}, helloID)
	if err := uconn.HandshakeContext(probeCtx); err != nil {
		return EdgeScanResult{IP: ip, SNI: sni, Reachable: false, Error: err.Error()}
	}
	rtt := time.Since(started).Milliseconds()
	if rtt < 1 {
		rtt = 1
	}
	return EdgeScanResult{
		IP:        ip,
		SNI:       sni,
		LatencyMS: rtt,
		Reachable: true,
	}
}

// PickBestGoogleEdgeIP scans the edge pool and returns the lowest-latency reachable IP.
func PickBestGoogleEdgeIP(ctx context.Context, opts EdgeScanOptions) (string, int64, error) {
	results := ScanGoogleEdgeIPs(ctx, opts)
	for _, r := range results {
		if r.Reachable {
			return r.IP, r.LatencyMS, nil
		}
	}
	return "", 0, fmt.Errorf("no reachable Google Edge IP found for SNI %q", opts.SNI)
}
