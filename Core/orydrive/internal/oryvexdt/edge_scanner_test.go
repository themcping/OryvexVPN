package oryvexdt

import (
	"bytes"
	"context"
	"net"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strconv"
	"testing"
	"time"
)

type recordingConn struct {
	net.Conn
	writes [][]byte
}

func (rc *recordingConn) Write(p []byte) (int, error) {
	cp := make([]byte, len(p))
	copy(cp, p)
	rc.writes = append(rc.writes, cp)
	return len(p), nil
}

func TestFragmentedConnSplitsTLSClientHello(t *testing.T) {
	rec := &recordingConn{}
	fc := newFragmentedConn(rec, 20, 0)

	// Simulated TLS ClientHello (0x16 record type)
	hello := make([]byte, 95)
	hello[0] = 0x16
	for i := 1; i < len(hello); i++ {
		hello[i] = byte(i)
	}
	n, err := fc.Write(hello)
	if err != nil {
		t.Fatalf("unexpected write error: %v", err)
	}
	if n != len(hello) {
		t.Fatalf("expected %d bytes written, got %d", len(hello), n)
	}
	if len(rec.writes) != 5 {
		t.Fatalf("expected 5 fragmented writes (20+20+20+20+15), got %d", len(rec.writes))
	}
	var joined bytes.Buffer
	for _, w := range rec.writes {
		joined.Write(w)
	}
	if !bytes.Equal(joined.Bytes(), hello) {
		t.Fatalf("reassembled fragmented bytes did not match original ClientHello")
	}

	// Second write must pass through unfragmented
	appData := make([]byte, 80)
	appData[0] = 0x17
	if _, err := fc.Write(appData); err != nil {
		t.Fatalf("unexpected second write error: %v", err)
	}
	if len(rec.writes) != 6 || len(rec.writes[5]) != 80 {
		t.Fatalf("expected second write to pass through unfragmented")
	}
}

func TestResolveFrontSNIRotation(t *testing.T) {
	r := RouteConfig{FrontSNI: "dl.google.com", SNIRotation: false}
	if got := ResolveFrontSNI(r, 0); got != "dl.google.com" {
		t.Fatalf("expected custom SNI dl.google.com, got %q", got)
	}
	if got := ResolveFrontSNI(r, 3); got != "dl.google.com" {
		t.Fatalf("expected fixed custom SNI when rotation disabled, got %q", got)
	}

	r.SNIRotation = true
	first := ResolveFrontSNI(r, 0)
	second := ResolveFrontSNI(r, 1)
	if first != "dl.google.com" || second == first {
		t.Fatalf("expected SNI rotation to start with custom SNI and advance, got %q then %q", first, second)
	}
}

func TestScanGoogleEdgeIPsLocalTLS(t *testing.T) {
	srv := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusNoContent)
	}))
	defer srv.Close()

	u, err := url.Parse(srv.URL)
	if err != nil {
		t.Fatalf("parse server url: %v", err)
	}
	host, portStr, err := net.SplitHostPort(u.Host)
	if err != nil {
		t.Fatalf("split host port: %v", err)
	}
	port, _ := strconv.Atoi(portStr)

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	results := ScanGoogleEdgeIPs(ctx, EdgeScanOptions{
		Candidates:  []string{host},
		SNI:         "www.google.com",
		Port:        port,
		Timeout:     2 * time.Second,
		TLSFragment: true,
		UTLSProfile: "chrome",
		SkipVerify:  true,
	})
	if len(results) != 1 || !results[0].Reachable {
		t.Fatalf("expected local TLS server to be reachable, got %+v", results)
	}
	if results[0].LatencyMS < 1 {
		t.Fatalf("expected latency >= 1ms, got %d", results[0].LatencyMS)
	}
}
