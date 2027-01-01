// oryvex-pt: OryvexVPN Pluggable Transport & TLS ClientHello Fragmentation Proxy.
//
// Modes:
//   oryvex-pt fragment --listen 127.0.0.1:10850 [--chunk 16] [--delay-ms 12]
//   oryvex-pt dial --transport webtunnel|obfs4|snowflake --target host:port [--timeout 8s]
package main

import (
	"bufio"
	"crypto/tls"
	"encoding/binary"
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"net"
	"net/url"
	"os"
	"os/signal"
	"strings"
	"sync"
	"time"
)

type dialEvent struct {
	Type      string `json:"type"`
	Transport string `json:"transport,omitempty"`
	Target    string `json:"target,omitempty"`
	Ok        bool   `json:"ok"`
	LatencyMs int64  `json:"latencyMs,omitempty"`
	Error     string `json:"error,omitempty"`
}

func emitJSON(v any) {
	b, _ := json.Marshal(v)
	fmt.Println(string(b))
}

func main() {
	if len(os.Args) < 2 {
		fmt.Fprintln(os.Stderr, "usage: oryvex-pt fragment|dial [flags]")
		os.Exit(2)
	}
	cmd := os.Args[1]
	switch cmd {
	case "fragment":
		runFragment(os.Args[2:])
	case "dial":
		runDial(os.Args[2:])
	default:
		fmt.Fprintf(os.Stderr, "unknown subcommand: %s\n", cmd)
		os.Exit(2)
	}
}

func runFragment(args []string) {
	fs := flag.NewFlagSet("fragment", flag.ExitOnError)
	listen := fs.String("listen", "127.0.0.1:0", "local SOCKS5 listen address")
	chunkSize := fs.Int("chunk", 18, "TLS ClientHello fragment size in bytes")
	delayMs := fs.Int("delay-ms", 12, "delay between TLS ClientHello fragments in ms")
	_ = fs.Parse(args)

	ln, err := net.Listen("tcp", *listen)
	if err != nil {
		fmt.Fprintf(os.Stderr, "oryvex-pt fragment listen error: %v\n", err)
		os.Exit(1)
	}
	defer ln.Close()

	emitJSON(map[string]any{"type": "ready", "listen": ln.Addr().String(), "chunk": *chunkSize, "delayMs": *delayMs})

	sig := make(chan os.Signal, 1)
	signal.Notify(sig, os.Interrupt)
	go func() {
		_, _ = io.Copy(io.Discard, os.Stdin)
		_ = ln.Close()
	}()
	go func() {
		<-sig
		_ = ln.Close()
	}()

	for {
		c, err := ln.Accept()
		if err != nil {
			return
		}
		go handleSocks5(c, *chunkSize, time.Duration(*delayMs)*time.Millisecond)
	}
}

func handleSocks5(client net.Conn, chunkSize int, delay time.Duration) {
	defer client.Close()
	_ = client.SetDeadline(time.Now().Add(15 * time.Second))
	br := bufio.NewReader(client)

	ver, err := br.ReadByte()
	if err != nil || ver != 0x05 {
		return
	}
	nMethods, err := br.ReadByte()
	if err != nil {
		return
	}
	methods := make([]byte, int(nMethods))
	if _, err := io.ReadFull(br, methods); err != nil {
		return
	}
	if _, err := client.Write([]byte{0x05, 0x00}); err != nil {
		return
	}

	hdr := make([]byte, 4)
	if _, err := io.ReadFull(br, hdr); err != nil || hdr[0] != 0x05 || hdr[1] != 0x01 {
		return
	}
	var host string
	switch hdr[3] {
	case 0x01:
		ip := make([]byte, 4)
		if _, err := io.ReadFull(br, ip); err != nil {
			return
		}
		host = net.IP(ip).String()
	case 0x03:
		l, err := br.ReadByte()
		if err != nil {
			return
		}
		dom := make([]byte, int(l))
		if _, err := io.ReadFull(br, dom); err != nil {
			return
		}
		host = string(dom)
	case 0x04:
		ip := make([]byte, 16)
		if _, err := io.ReadFull(br, ip); err != nil {
			return
		}
		host = net.IP(ip).String()
	default:
		return
	}
	portBuf := make([]byte, 2)
	if _, err := io.ReadFull(br, portBuf); err != nil {
		return
	}
	port := binary.BigEndian.Uint16(portBuf)
	target := net.JoinHostPort(host, fmt.Sprintf("%d", port))

	remote, err := net.DialTimeout("tcp", target, 10*time.Second)
	if err != nil {
		_, _ = client.Write([]byte{0x05, 0x05, 0x00, 0x01, 0, 0, 0, 0, 0, 0})
		return
	}
	defer remote.Close()

	if _, err := client.Write([]byte{0x05, 0x00, 0x00, 0x01, 0, 0, 0, 0, 0, 0}); err != nil {
		return
	}
	_ = client.SetDeadline(time.Time{})

	// Read first packet and split TLS ClientHello (0x16 0x03 ..) into small TLS records / TCP fragments
	first := make([]byte, 4096)
	n, err := br.Read(first)
	if err != nil || n == 0 {
		return
	}
	payload := first[:n]
	if err := writeFragmentedClientHello(remote, payload, chunkSize, delay); err != nil {
		return
	}

	var wg sync.WaitGroup
	wg.Add(2)
	go func() {
		defer wg.Done()
		_, _ = io.Copy(remote, br)
		if tc, ok := remote.(*net.TCPConn); ok {
			_ = tc.CloseWrite()
		}
	}()
	go func() {
		defer wg.Done()
		_, _ = io.Copy(client, remote)
		if tc, ok := client.(*net.TCPConn); ok {
			_ = tc.CloseWrite()
		}
	}()
	wg.Wait()
}

// writeFragmentedClientHello splits an initial TLS Handshake record (content type 0x16)
// into smaller valid TLS records and writes them with controlled pacing to bypass SNI DPI.
func writeFragmentedClientHello(w io.Writer, data []byte, chunkSize int, delay time.Duration) error {
	if chunkSize < 4 {
		chunkSize = 16
	}
	if len(data) < 6 || data[0] != 0x16 || data[1] != 0x03 {
		_, err := w.Write(data)
		return err
	}
	recLen := int(binary.BigEndian.Uint16(data[3:5]))
	if recLen <= chunkSize || 5+recLen > len(data) {
		// Fallback to TCP-level chunking
		for off := 0; off < len(data); off += chunkSize {
			end := off + chunkSize
			if end > len(data) {
				end = len(data)
			}
			if _, err := w.Write(data[off:end]); err != nil {
				return err
			}
			if end < len(data) && delay > 0 {
				time.Sleep(delay)
			}
		}
		return nil
	}
	major, minor := data[1], data[2]
	body := data[5 : 5+recLen]
	rest := data[5+recLen:]
	for off := 0; off < len(body); off += chunkSize {
		end := off + chunkSize
		if end > len(body) {
			end = len(body)
		}
		seg := body[off:end]
		hdr := []byte{0x16, major, minor, byte(len(seg) >> 8), byte(len(seg) & 0xff)}
		if _, err := w.Write(hdr); err != nil {
			return err
		}
		if _, err := w.Write(seg); err != nil {
			return err
		}
		if end < len(body) && delay > 0 {
			time.Sleep(delay)
		}
	}
	if len(rest) > 0 {
		_, err := w.Write(rest)
		return err
	}
	return nil
}

func runDial(args []string) {
	fs := flag.NewFlagSet("dial", flag.ExitOnError)
	transport := fs.String("transport", "webtunnel", "webtunnel|obfs4|snowflake")
	target := fs.String("target", "", "bridge host:port or url")
	timeout := fs.Duration("timeout", 6*time.Second, "dial timeout")
	_ = fs.Parse(args)

	if *target == "" {
		emitJSON(dialEvent{Type: "dial", Transport: *transport, Ok: false, Error: "missing --target"})
		os.Exit(1)
	}
	start := time.Now()
	switch strings.ToLower(*transport) {
	case "webtunnel":
		u, err := url.Parse(*target)
		if err != nil || u.Hostname() == "" {
			emitJSON(dialEvent{Type: "dial", Transport: "webtunnel", Target: *target, Ok: false, Error: "invalid url"})
			os.Exit(1)
		}
		port := u.Port()
		if port == "" {
			port = "443"
		}
		addr := net.JoinHostPort(u.Hostname(), port)
		d := &net.Dialer{Timeout: *timeout}
		conn, err := tls.DialWithDialer(d, "tcp", addr, &tls.Config{ServerName: u.Hostname()})
		if err != nil {
			emitJSON(dialEvent{Type: "dial", Transport: "webtunnel", Target: *target, Ok: false, Error: err.Error()})
			os.Exit(1)
		}
		_ = conn.Close()
		emitJSON(dialEvent{Type: "dial", Transport: "webtunnel", Target: *target, Ok: true, LatencyMs: time.Since(start).Milliseconds()})
	default:
		conn, err := net.DialTimeout("tcp", *target, *timeout)
		if err != nil {
			emitJSON(dialEvent{Type: "dial", Transport: *transport, Target: *target, Ok: false, Error: err.Error()})
			os.Exit(1)
		}
		_ = conn.Close()
		emitJSON(dialEvent{Type: "dial", Transport: *transport, Target: *target, Ok: true, LatencyMs: time.Since(start).Milliseconds()})
	}
}
