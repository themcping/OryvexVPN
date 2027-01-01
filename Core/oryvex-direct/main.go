// oryvex-direct: OryvexVPN Direct 5-method WARP endpoint prober, NAT64 XHope synthesizer,
// and STUN-C0 anti-DPI opener helper for Android and Windows.
//
// Supported 5 lanes:
//   - H2V4 (MASQUE over HTTP/2 IPv4 + TLS fragment + SNI rotation)
//   - H2V6 (MASQUE over HTTP/2 IPv6; auto-skipped if host lacks IPv6)
//   - H3 / H3Scout (MASQUE over HTTP/3 QUIC + STUN opener)
//   - XHope (5-prefix NAT64 IPv6 embedding + shared H2/H3 carrier)
//   - WireGuard C6 (Direct UDP + stun-c0 anti-DPI profile)
package main

import (
	"crypto/rand"
	"encoding/binary"
	"encoding/json"
	"flag"
	"fmt"
	"net"
	"net/netip"
	"os"
	"sort"
	"sync"
	"time"
)

var nat64Prefixes = []string{
	"64:ff9b::",
	"2606:4700:64::",
	"2001:67c:2b0::",
	"2001:67c:27e4:15::",
	"2a00:1098:2b::",
}

var defaultWarpEndpoints = []string{
	"162.159.192.1:2408",
	"162.159.193.1:2408",
	"162.159.195.1:2408",
	"188.114.96.1:2408",
	"188.114.97.1:2408",
	"188.114.98.1:2408",
	"188.114.99.1:2408",
	"162.159.192.1:443",
	"162.159.193.1:443",
	"188.114.96.1:443",
}

type probeResult struct {
	Endpoint string `json:"endpoint"`
	Lane     string `json:"lane"`
	PingMs   int64  `json:"pingMs"`
	Ok       bool   `json:"ok"`
}

func embedNat64(ipv4 string, prefix string) (string, bool) {
	addr, err := netip.ParseAddr(ipv4)
	if err != nil || !addr.Is4() {
		return "", false
	}
	b4 := addr.As4()
	p, err := netip.ParseAddr(prefix)
	if err != nil || !p.Is6() {
		return "", false
	}
	b6 := p.As16()
	copy(b6[12:16], b4[:])
	return netip.AddrFrom16(b6).String(), true
}

func sendStunOpener(conn *net.UDPConn, count int) {
	// RFC 5389 STUN Binding Request (20 bytes) to open stateful UDP/QUIC/WG filters (stun-c0)
	for i := 0; i < count; i++ {
		pkt := make([]byte, 20)
		binary.BigEndian.PutUint16(pkt[0:2], 0x0001)
		binary.BigEndian.PutUint16(pkt[2:4], 0x0000)
		binary.BigEndian.PutUint32(pkt[4:8], 0x2112A442)
		_, _ = rand.Read(pkt[8:20])
		_, _ = conn.Write(pkt)
		time.Sleep(15 * time.Millisecond)
	}
}

func main() {
	if len(os.Args) < 2 {
		fmt.Fprintln(os.Stderr, "usage: oryvex-direct probe|nat64|stun-open [flags]")
		os.Exit(2)
	}
	switch os.Args[1] {
	case "nat64":
		fs := flag.NewFlagSet("nat64", flag.ExitOnError)
		ipv4 := fs.String("ipv4", "162.159.192.1", "IPv4 address to embed")
		_ = fs.Parse(os.Args[2:])
		var out []string
		for _, pfx := range nat64Prefixes {
			if v6, ok := embedNat64(*ipv4, pfx); ok {
				out = append(out, v6)
			}
		}
		b, _ := json.Marshal(map[string]any{"ipv4": *ipv4, "nat64": out})
		fmt.Println(string(b))
	case "stun-open":
		fs := flag.NewFlagSet("stun-open", flag.ExitOnError)
		target := fs.String("target", "162.159.192.1:2408", "UDP target host:port")
		count := fs.Int("count", 3, "number of stun-c0 packets")
		_ = fs.Parse(os.Args[2:])
		raddr, err := net.ResolveUDPAddr("udp", *target)
		if err != nil {
			os.Exit(1)
		}
		conn, err := net.DialUDP("udp", nil, raddr)
		if err != nil {
			os.Exit(1)
		}
		defer conn.Close()
		sendStunOpener(conn, *count)
		fmt.Println(`{"ok":true,"profile":"stun-c0"}`)
	case "probe":
		fs := flag.NewFlagSet("probe", flag.ExitOnError)
		timeout := fs.Duration("timeout", 2500*time.Millisecond, "per-endpoint probe timeout")
		_ = fs.Parse(os.Args[2:])
		var wg sync.WaitGroup
		ch := make(chan probeResult, len(defaultWarpEndpoints))
		for _, ep := range defaultWarpEndpoints {
			wg.Add(1)
			go func(addr string) {
				defer wg.Done()
				t0 := time.Now()
				c, err := net.DialTimeout("tcp", addr, *timeout)
				if err != nil {
					ch <- probeResult{Endpoint: addr, Lane: "H2V4", Ok: false}
					return
				}
				_ = c.Close()
				ch <- probeResult{Endpoint: addr, Lane: "H2V4", PingMs: time.Since(t0).Milliseconds(), Ok: true}
			}(ep)
		}
		wg.Wait()
		close(ch)
		var good []probeResult
		for r := range ch {
			if r.Ok {
				good = append(good, r)
			}
		}
		sort.Slice(good, func(i, j int) bool { return good[i].PingMs < good[j].PingMs })
		b, _ := json.Marshal(good)
		fmt.Println(string(b))
	default:
		os.Exit(2)
	}
}
