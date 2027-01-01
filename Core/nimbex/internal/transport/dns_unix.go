//go:build !windows

package transport

import (
	"bufio"
	"context"
	"net"
	"os"
	"path/filepath"
	"strings"
	"sync/atomic"
	"time"
)

// InitPlatformDNS configures a reliable pure-Go DNS resolver on Android/Termux
// where /etc/resolv.conf does not exist (which otherwise causes CGO_ENABLED=0
// binaries to fail DNS lookups against 127.0.0.1:53).
func InitPlatformDNS() {
	isTermux := os.Getenv("TERMUX_VERSION") != "" || strings.Contains(os.Getenv("PREFIX"), "com.termux")
	_, resolvErr := os.Stat("/etc/resolv.conf")
	if !isTermux && resolvErr == nil {
		return
	}

	var servers []string
	if prefix := os.Getenv("PREFIX"); prefix != "" {
		servers = append(servers, readResolvNameservers(filepath.Join(prefix, "etc", "resolv.conf"))...)
	}
	// Always append reliable public DNS fallbacks for Android mobile networks
	for _, fb := range []string{"1.1.1.1:53", "8.8.8.8:53", "9.9.9.9:53"} {
		servers = appendUnique(servers, fb)
	}

	var idx uint64
	net.DefaultResolver = &net.Resolver{
		PreferGo: true,
		Dial: func(ctx context.Context, network, _ string) (net.Conn, error) {
			d := &net.Dialer{Timeout: 4 * time.Second}
			start := int(atomic.AddUint64(&idx, 1)-1) % len(servers)
			var lastErr error
			for i := 0; i < len(servers); i++ {
				addr := servers[(start+i)%len(servers)]
				conn, err := d.DialContext(ctx, network, addr)
				if err == nil {
					return conn, nil
				}
				lastErr = err
			}
			return nil, lastErr
		},
	}
}

func readResolvNameservers(path string) []string {
	f, err := os.Open(path)
	if err != nil {
		return nil
	}
	defer f.Close()

	var out []string
	sc := bufio.NewScanner(f)
	for sc.Scan() {
		line := strings.TrimSpace(sc.Text())
		if strings.HasPrefix(line, "#") || !strings.HasPrefix(line, "nameserver") {
			continue
		}
		fields := strings.Fields(line)
		if len(fields) >= 2 {
			ip := strings.TrimSpace(fields[1])
			if net.ParseIP(ip) != nil {
				out = appendUnique(out, net.JoinHostPort(ip, "53"))
			}
		}
	}
	return out
}

func appendUnique(list []string, item string) []string {
	for _, v := range list {
		if v == item {
			return list
		}
	}
	return append(list, item)
}
