package transport

import "testing"

func TestEmbeddedEdgesLoaded(t *testing.T) {
	edges := EmbeddedEdges()
	if len(edges.SNIs) < 10 {
		t.Fatalf("expected at least 10 embedded SNIs, got %d", len(edges.SNIs))
	}
	if len(edges.EdgeIPs) < 10 {
		t.Fatalf("expected at least 10 embedded Edge IPs, got %d", len(edges.EdgeIPs))
	}
	if edges.SNIs[0] != "script.google.com" {
		t.Fatalf("expected first SNI to be script.google.com, got %q", edges.SNIs[0])
	}
}

func TestDialOptionsModeLabel(t *testing.T) {
	cases := []struct {
		opts DialOptions
		want string
	}{
		{DialOptions{}, "Direct"},
		{DialOptions{TLSFragment: true}, "Direct + Fragment"},
		{DialOptions{EdgeIP: "142.250.185.46", TLSFragment: true}, "Edge 142.250.185.46 + Fragment"},
		{DialOptions{EdgeIP: "216.239.38.120", SNI: "www.google.com", TLSFragment: true}, "Edge 216.239.38.120 + SNI www.google.com + Fragment"},
	}
	for _, tc := range cases {
		if got := tc.opts.ModeLabel(); got != tc.want {
			t.Errorf("ModeLabel(%+v) = %q, want %q", tc.opts, got, tc.want)
		}
	}
}
