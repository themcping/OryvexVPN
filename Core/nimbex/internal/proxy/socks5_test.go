package proxy

import (
	"bufio"
	"bytes"
	"testing"
)

func TestReadSOCKS5Addr(t *testing.T) {
	// IPv4: 93.184.216.34
	ipv4, err := readSOCKS5Addr(bufio.NewReader(bytes.NewReader([]byte{93, 184, 216, 34})), socks5AddrIPv4)
	if err != nil || ipv4 != "93.184.216.34" {
		t.Fatalf("ipv4 parse failed: got %q, err=%v", ipv4, err)
	}

	// Domain: example.com
	domInput := append([]byte{byte(len("example.com"))}, []byte("example.com")...)
	dom, err := readSOCKS5Addr(bufio.NewReader(bytes.NewReader(domInput)), socks5AddrDomain)
	if err != nil || dom != "example.com" {
		t.Fatalf("domain parse failed: got %q, err=%v", dom, err)
	}
}
