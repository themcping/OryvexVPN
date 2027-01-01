package transport

import (
	"context"
	"crypto/tls"
	"net"
	"net/http"
	"strings"
	"sync"
	"time"
)

// DialOptions controls Google Edge IP pinning, custom SNI, and TLS ClientHello fragmentation.
type DialOptions struct {
	EdgeIP          string
	SNI             string
	TLSFragment     bool
	FragmentBytes   int
	FragmentDelayMs int
	DialTimeout     time.Duration
}

// ModeLabel returns a human-readable summary of the active transport mode.
func (o DialOptions) ModeLabel() string {
	parts := make([]string, 0, 3)
	if o.EdgeIP != "" {
		parts = append(parts, "Edge "+o.EdgeIP)
	} else {
		parts = append(parts, "Direct")
	}
	if o.SNI != "" && !strings.EqualFold(o.SNI, "script.google.com") {
		parts = append(parts, "SNI "+o.SNI)
	}
	if o.TLSFragment {
		parts = append(parts, "Fragment")
	}
	return strings.Join(parts, " + ")
}

// NewHTTPTransport creates an *http.Transport configured with DialOptions.
func NewHTTPTransport(opts DialOptions, timeout time.Duration) *http.Transport {
	dialCtx := NewDialContext(opts)
	tr := &http.Transport{
		DialContext:           dialCtx,
		TLSClientConfig:       &tls.Config{MinVersion: tls.VersionTLS12},
		MaxIdleConns:          64,
		MaxIdleConnsPerHost:   32,
		IdleConnTimeout:       60 * time.Second,
		TLSHandshakeTimeout:   12 * time.Second,
		ResponseHeaderTimeout: timeout,
		ForceAttemptHTTP2:     true,
	}

	// If a custom Google Fronting SNI is configured, override DialTLSContext for Google hosts
	// while keeping the real HTTP Host header (script.google.com) intact inside the TLS tunnel.
	if opts.SNI != "" && !strings.EqualFold(opts.SNI, "script.google.com") {
		tr.ForceAttemptHTTP2 = false
		tr.DialTLSContext = func(ctx context.Context, network, addr string) (net.Conn, error) {
			rawConn, err := dialCtx(ctx, network, addr)
			if err != nil {
				return nil, err
			}
			host, _, _ := net.SplitHostPort(addr)
			serverName := host
			if isGoogleHost(host) {
				serverName = opts.SNI
			}
			tlsConn := tls.Client(rawConn, &tls.Config{
				ServerName: serverName,
				MinVersion: tls.VersionTLS12,
				NextProtos: []string{"http/1.1"},
			})
			if err := tlsConn.HandshakeContext(ctx); err != nil {
				_ = rawConn.Close()
				return nil, err
			}
			return tlsConn, nil
		}
	}

	return tr
}

// NewDialContext returns a DialContext function that optionally pins Google
// hosts (script.google.com & script.googleusercontent.com) to a chosen clean
// Google Edge IP and fragments the initial TLS ClientHello packet.
func NewDialContext(opts DialOptions) func(ctx context.Context, network, addr string) (net.Conn, error) {
	timeout := opts.DialTimeout
	if timeout <= 0 {
		timeout = 12 * time.Second
	}
	baseDialer := &net.Dialer{
		Timeout:   timeout,
		KeepAlive: 30 * time.Second,
	}

	return func(ctx context.Context, network, addr string) (net.Conn, error) {
		targetAddr := addr
		host, port, err := net.SplitHostPort(addr)
		if err == nil && opts.EdgeIP != "" && isGoogleHost(host) {
			targetAddr = net.JoinHostPort(opts.EdgeIP, port)
		}

		conn, err := baseDialer.DialContext(ctx, network, targetAddr)
		if err != nil {
			return nil, err
		}

		if opts.TLSFragment {
			chunkSize := opts.FragmentBytes
			if chunkSize <= 0 {
				chunkSize = 40
			}
			delay := time.Duration(opts.FragmentDelayMs) * time.Millisecond
			return &fragmentConn{
				Conn:      conn,
				chunkSize: chunkSize,
				delay:     delay,
			}, nil
		}

		return conn, nil
	}
}

func isGoogleHost(host string) bool {
	h := strings.ToLower(strings.TrimSuffix(host, "."))
	return h == "script.google.com" ||
		strings.HasSuffix(h, ".google.com") ||
		strings.HasSuffix(h, ".googleusercontent.com") ||
		strings.HasSuffix(h, ".googleapis.com")
}

// fragmentConn splits the very first Write (TLS ClientHello) into small TCP
// chunks with an optional delay to bypass naive SNI DPI inspection.
type fragmentConn struct {
	net.Conn
	mu        sync.Mutex
	done      bool
	chunkSize int
	delay     time.Duration
}

func (f *fragmentConn) Write(p []byte) (int, error) {
	f.mu.Lock()
	alreadyDone := f.done
	if !alreadyDone {
		f.done = true
	}
	f.mu.Unlock()

	if alreadyDone || len(p) <= f.chunkSize {
		return f.Conn.Write(p)
	}

	total := 0
	for total < len(p) {
		end := total + f.chunkSize
		if end > len(p) {
			end = len(p)
		}
		n, err := f.Conn.Write(p[total:end])
		total += n
		if err != nil {
			return total, err
		}
		if total < len(p) && f.delay > 0 {
			time.Sleep(f.delay)
		}
	}
	return total, nil
}
