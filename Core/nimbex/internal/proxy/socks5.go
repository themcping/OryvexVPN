package proxy

import (
	"bufio"
	"crypto/tls"
	"encoding/binary"
	"errors"
	"fmt"
	"io"
	"net"
	"strconv"
	"sync/atomic"
	"time"
)

const (
	socks5Version     = 0x05
	socks5AuthNone    = 0x00
	socks5AuthNoMatch = 0xff
	socks5CmdConnect  = 0x01
	socks5AddrIPv4    = 0x01
	socks5AddrDomain  = 0x03
	socks5AddrIPv6    = 0x04

	socks5RepSuccess          = 0x00
	socks5RepGeneralFailure   = 0x01
	socks5RepCmdNotSupported  = 0x07
	socks5RepAddrNotSupported = 0x08
)

// ServeSOCKS5 accepts and serves RFC 1928 SOCKS5 connections on ln.
// Because Google Apps Script UrlFetchApp operates at the HTTP/HTTPS layer,
// HTTP streams are forwarded directly and TLS streams (0x16 ClientHello) are
// terminated locally via LocalCA and forwarded over HTTPS.
func (s *Server) ServeSOCKS5(ln net.Listener) error {
	for {
		conn, err := ln.Accept()
		if err != nil {
			if errors.Is(err, net.ErrClosed) {
				return nil
			}
			return err
		}
		go s.handleSOCKS5Conn(conn)
	}
}

func (s *Server) handleSOCKS5Conn(conn net.Conn) {
	defer conn.Close()
	_ = conn.SetDeadline(time.Now().Add(20 * time.Second))

	br := bufio.NewReader(conn)

	// 1. Greeting: VER | NMETHODS | METHODS
	ver, err := br.ReadByte()
	if err != nil || ver != socks5Version {
		return
	}
	nMethods, err := br.ReadByte()
	if err != nil || nMethods == 0 {
		return
	}
	methods := make([]byte, nMethods)
	if _, err := io.ReadFull(br, methods); err != nil {
		return
	}

	hasNoAuth := false
	for _, m := range methods {
		if m == socks5AuthNone {
			hasNoAuth = true
			break
		}
	}
	if !hasNoAuth {
		_, _ = conn.Write([]byte{socks5Version, socks5AuthNoMatch})
		return
	}
	if _, err := conn.Write([]byte{socks5Version, socks5AuthNone}); err != nil {
		return
	}

	// 2. Request: VER | CMD | RSV | ATYP | DST.ADDR | DST.PORT
	hdr := make([]byte, 4)
	if _, err := io.ReadFull(br, hdr); err != nil {
		return
	}
	if hdr[0] != socks5Version {
		return
	}
	if hdr[1] != socks5CmdConnect {
		_ = writeSOCKS5Reply(conn, socks5RepCmdNotSupported)
		return
	}

	targetHost, err := readSOCKS5Addr(br, hdr[3])
	if err != nil {
		_ = writeSOCKS5Reply(conn, socks5RepAddrNotSupported)
		return
	}

	var portBuf [2]byte
	if _, err := io.ReadFull(br, portBuf[:]); err != nil {
		return
	}
	targetPort := binary.BigEndian.Uint16(portBuf[:])
	targetAddr := net.JoinHostPort(targetHost, strconv.Itoa(int(targetPort)))

	if err := writeSOCKS5Reply(conn, socks5RepSuccess); err != nil {
		return
	}

	// Direct split-tunneling: bypass Apps Script for .ir and LAN/private targets (raw TCP, 0 MITM).
	if s.shouldBypass(targetHost) {
		_ = conn.SetDeadline(time.Time{})
		atomic.AddUint64(&s.directCount, 1)
		s.logf("DIR", "DIRECT %s", targetAddr)
		_ = tunnelDirect(&prefixConn{Conn: conn, r: br}, targetAddr)
		return
	}

	// Clear handshake deadline and peek at the first byte of application data.
	_ = conn.SetDeadline(time.Time{})
	_ = conn.SetReadDeadline(time.Now().Add(30 * time.Second))
	firstByte, err := br.Peek(1)
	if err != nil {
		return
	}
	_ = conn.SetReadDeadline(time.Time{})

	bufferedConn := &prefixConn{Conn: conn, r: br}

	// TLS ClientHello starts with record type 0x16 (Handshake).
	if firstByte[0] == 0x16 {
		if !s.mitmHTTPS || s.ca == nil {
			s.logf("ERR", "[SOCKS5] TLS to %s rejected (local CA disabled)", targetAddr)
			return
		}

		tlsConn := tls.Server(bufferedConn, &tls.Config{
			MinVersion: tls.VersionTLS12,
			NextProtos: []string{"http/1.1"},
			GetCertificate: func(hello *tls.ClientHelloInfo) (*tls.Certificate, error) {
				name := hello.ServerName
				if name == "" {
					name = targetHost
				}
				return s.ca.CertForHost(name)
			},
		})
		if err := tlsConn.Handshake(); err != nil {
			s.logf("ERR", "[SOCKS5] TLS handshake failed for %s: %v", targetAddr, err)
			return
		}
		defer tlsConn.Close()

		defaultHost := formatHostForURL(targetHost)
		if targetPort != 443 {
			defaultHost = targetAddr
		}
		s.serveHTTPStream(tlsConn, "https", defaultHost)
		return
	}

	// Plain HTTP over SOCKS5
	if looksLikeHTTP(firstByte[0]) {
		defaultHost := formatHostForURL(targetHost)
		if targetPort != 80 {
			defaultHost = targetAddr
		}
		s.serveHTTPStream(bufferedConn, "http", defaultHost)
		return
	}

	s.logf("INFO", "[SOCKS5] Non-HTTP protocol to %s (0x%02x)", targetAddr, firstByte[0])
}

func readSOCKS5Addr(r *bufio.Reader, atyp byte) (string, error) {
	switch atyp {
	case socks5AddrIPv4:
		var ip [4]byte
		if _, err := io.ReadFull(r, ip[:]); err != nil {
			return "", err
		}
		return net.IP(ip[:]).String(), nil
	case socks5AddrIPv6:
		var ip [16]byte
		if _, err := io.ReadFull(r, ip[:]); err != nil {
			return "", err
		}
		return net.IP(ip[:]).String(), nil
	case socks5AddrDomain:
		length, err := r.ReadByte()
		if err != nil {
			return "", err
		}
		buf := make([]byte, length)
		if _, err := io.ReadFull(r, buf); err != nil {
			return "", err
		}
		return string(buf), nil
	default:
		return "", fmt.Errorf("unsupported ATYP: 0x%02x", atyp)
	}
}

func writeSOCKS5Reply(w io.Writer, rep byte) error {
	// VER=5, REP, RSV=0, ATYP=IPv4, BND.ADDR=0.0.0.0, BND.PORT=0
	_, err := w.Write([]byte{socks5Version, rep, 0x00, socks5AddrIPv4, 0, 0, 0, 0, 0, 0})
	return err
}

func looksLikeHTTP(b byte) bool {
	// HTTP methods start with G(ET), P(OST/UT/ATCH), H(EAD), D(ELETE), O(PTIONS)
	switch b {
	case 'G', 'P', 'H', 'D', 'O':
		return true
	default:
		return false
	}
}

// prefixConn wraps a net.Conn so reads drain any bytes already buffered in bufio.Reader.
type prefixConn struct {
	net.Conn
	r *bufio.Reader
}

func (p *prefixConn) Read(b []byte) (int, error) {
	return p.r.Read(b)
}
