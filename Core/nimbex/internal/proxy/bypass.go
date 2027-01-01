package proxy

import (
	"io"
	"net"
	"strings"
	"sync"
	"time"
)

// DefaultBypassPatterns lists domestic and local domains that should bypass
// Apps Script and connect directly at full native speed.
var DefaultBypassPatterns = []string{
	"*.ir",
	"*.local",
	"*.lan",
	"localhost",
}

// ShouldBypass reports whether host should connect directly (raw TCP passthrough)
// instead of going through Google Apps Script.
func ShouldBypass(host string, patterns []string) bool {
	if h, _, err := net.SplitHostPort(host); err == nil {
		host = h
	}
	h := strings.ToLower(strings.TrimSuffix(strings.Trim(host, "[]"), "."))
	if h == "" {
		return false
	}

	// Always bypass loopback and private/LAN IPs.
	if h == "localhost" {
		return true
	}
	if ip := net.ParseIP(h); ip != nil {
		if ip.IsLoopback() || ip.IsPrivate() || ip.IsLinkLocalUnicast() || ip.IsLinkLocalMulticast() {
			return true
		}
	}

	for _, pat := range patterns {
		p := strings.ToLower(strings.TrimSpace(pat))
		if p == "" {
			continue
		}
		if strings.HasPrefix(p, "*.") {
			suffix := p[1:] // ".ir"
			bare := p[2:]   // "ir"
			if strings.HasSuffix(h, suffix) || h == bare {
				return true
			}
		} else if h == p {
			return true
		}
	}
	return false
}

// tunnelDirect bridges clientConn directly to targetAddr over raw TCP (zero MITM,
// zero Apps Script overhead) for bypassed domestic (.ir) and LAN hosts.
func tunnelDirect(clientConn net.Conn, targetAddr string) error {
	upstream, err := net.DialTimeout("tcp", targetAddr, 10*time.Second)
	if err != nil {
		return err
	}
	defer upstream.Close()

	var wg sync.WaitGroup
	wg.Add(2)

	go func() {
		defer wg.Done()
		_, _ = io.Copy(upstream, clientConn)
		if tc, ok := upstream.(*net.TCPConn); ok {
			_ = tc.CloseWrite()
		}
	}()
	go func() {
		defer wg.Done()
		_, _ = io.Copy(clientConn, upstream)
		if tc, ok := clientConn.(*net.TCPConn); ok {
			_ = tc.CloseWrite()
		}
	}()

	wg.Wait()
	return nil
}
