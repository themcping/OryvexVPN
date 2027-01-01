package proxy

import "testing"

func TestShouldBypass(t *testing.T) {
	cases := []struct {
		host string
		want bool
	}{
		{"messenger841.iranlms.ir:443", true},
		{"digikala.ir", true},
		{"sub.aparat.ir:443", true},
		{"localhost:3000", true},
		{"127.0.0.1:8080", true},
		{"192.168.1.1:80", true},
		{"10.0.0.5:443", true},
		{"www.youtube.com:443", false},
		{"gemini.google.com:443", false},
		{"149.154.167.92:80", false},
	}
	for _, tc := range cases {
		if got := ShouldBypass(tc.host, DefaultBypassPatterns); got != tc.want {
			t.Errorf("ShouldBypass(%q) = %v, want %v", tc.host, got, tc.want)
		}
	}
}
