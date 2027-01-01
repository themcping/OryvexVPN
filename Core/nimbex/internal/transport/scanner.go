package transport

import (
	"context"
	"crypto/tls"
	"net"
	"sort"
	"sync"
	"time"
)

// DefaultGoogleEdgeIPs is a fallback set of Google Global Frontend (GFE) edge IPs
// serving script.google.com, fonts.google.com, and googleusercontent.com.
var DefaultGoogleEdgeIPs = []string{
	"216.239.38.120",
	"142.250.185.46",
	"142.250.186.14",
	"142.250.186.78",
	"142.250.186.110",
	"142.250.74.206",
	"142.250.184.206",
	"142.250.187.174",
	"142.250.190.46",
	"142.250.200.46",
	"142.251.36.46",
	"142.251.39.46",
	"142.251.140.46",
	"172.217.16.14",
	"172.217.18.14",
	"172.217.22.14",
	"172.217.168.14",
	"216.58.206.46",
	"216.58.212.142",
}

// ScanResult holds latency and reachability for one probed Google Edge IP.
type ScanResult struct {
	IP         string
	SNI        string
	Reachable  bool
	Latency    time.Duration
	TLSVersion string
	Err        string
}

// ScanEdgeIPs probes candidate Google Edge IPs concurrently using TCP + TLS handshake.
func ScanEdgeIPs(ctx context.Context, ips []string, sni string, timeout time.Duration, fragment bool) []ScanResult {
	if len(ips) == 0 {
		ips = EmbeddedEdges().EdgeIPs
	}
	if sni == "" {
		sni = "script.google.com"
	}
	if timeout <= 0 {
		timeout = 3500 * time.Millisecond
	}

	results := make([]ScanResult, len(ips))
	sem := make(chan struct{}, 10)
	var wg sync.WaitGroup

	for i, ip := range ips {
		wg.Add(1)
		go func(idx int, targetIP string) {
			defer wg.Done()
			select {
			case sem <- struct{}{}:
				defer func() { <-sem }()
			case <-ctx.Done():
				results[idx] = ScanResult{IP: targetIP, SNI: sni, Err: "canceled"}
				return
			}
			results[idx] = probeEdgeIP(ctx, targetIP, sni, timeout, fragment)
		}(i, ip)
	}
	wg.Wait()

	sort.Slice(results, func(i, j int) bool {
		if results[i].Reachable != results[j].Reachable {
			return results[i].Reachable
		}
		if !results[i].Reachable {
			return results[i].IP < results[j].IP
		}
		return results[i].Latency < results[j].Latency
	})
	return results
}

func probeEdgeIP(ctx context.Context, ip, sni string, timeout time.Duration, fragment bool) ScanResult {
	res := ScanResult{IP: ip, SNI: sni}
	probeCtx, cancel := context.WithTimeout(ctx, timeout)
	defer cancel()

	start := time.Now()
	dialer := &net.Dialer{Timeout: timeout}
	rawConn, err := dialer.DialContext(probeCtx, "tcp", net.JoinHostPort(ip, "443"))
	if err != nil {
		res.Err = err.Error()
		return res
	}
	defer rawConn.Close()

	var baseConn net.Conn = rawConn
	if fragment {
		baseConn = &fragmentConn{Conn: rawConn, chunkSize: 40, delay: 10 * time.Millisecond}
	}

	tlsConn := tls.Client(baseConn, &tls.Config{
		ServerName: sni,
		MinVersion: tls.VersionTLS12,
	})
	if err := tlsConn.HandshakeContext(probeCtx); err != nil {
		res.Err = err.Error()
		return res
	}
	defer tlsConn.Close()

	res.Reachable = true
	res.Latency = time.Since(start)
	res.TLSVersion = tlsVersionName(tlsConn.ConnectionState().Version)
	return res
}

func tlsVersionName(v uint16) string {
	switch v {
	case tls.VersionTLS13:
		return "TLS 1.3"
	case tls.VersionTLS12:
		return "TLS 1.2"
	default:
		return "TLS"
	}
}
