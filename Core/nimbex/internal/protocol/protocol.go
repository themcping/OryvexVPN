package protocol

import (
	"bytes"
	"compress/gzip"
	"encoding/base64"
	"io"
	"net/http"
	"strings"
)

// RelayRequest is the encrypted JSON payload sent from the CLI client to Apps Script.
type RelayRequest struct {
	Action     string              `json:"action"` // "ping", "fetch", or "batch"
	Method     string              `json:"method,omitempty"`
	URL        string              `json:"url,omitempty"`
	Headers    map[string][]string `json:"headers,omitempty"`
	BodyB64    string              `json:"body_b64,omitempty"`
	AcceptGzip bool                `json:"accept_gzip,omitempty"`
	Batch      []RelayRequest      `json:"batch,omitempty"`
	TS         int64               `json:"ts"`
}

// RelayResponse is the encrypted JSON payload returned by Apps Script.
type RelayResponse struct {
	OK       bool                `json:"ok"`
	Action   string              `json:"action,omitempty"`
	Runtime  string              `json:"runtime,omitempty"`
	Status   int                 `json:"status,omitempty"`
	Headers  map[string][]string `json:"headers,omitempty"`
	BodyB64  string              `json:"body_b64,omitempty"`
	BodyGzip bool                `json:"body_gzip,omitempty"`
	Batch    []RelayResponse     `json:"batch,omitempty"`
	Error    string              `json:"error,omitempty"`
	TS       int64               `json:"ts,omitempty"`
}

// DecodeBody decodes BodyB64 and transparently gunzips it when BodyGzip is set.
func (r *RelayResponse) DecodeBody() ([]byte, error) {
	if r == nil || r.BodyB64 == "" {
		return nil, nil
	}
	raw, err := base64.StdEncoding.DecodeString(r.BodyB64)
	if err != nil {
		return nil, err
	}
	if !r.BodyGzip || len(raw) == 0 {
		return raw, nil
	}
	gr, err := gzip.NewReader(bytes.NewReader(raw))
	if err != nil {
		return nil, err
	}
	defer gr.Close()
	return io.ReadAll(gr)
}

var hopByHopHeaders = map[string]bool{
	"connection":          true,
	"keep-alive":          true,
	"proxy-authenticate":  true,
	"proxy-authorization": true,
	"proxy-connection":    true,
	"te":                  true,
	"trailers":            true,
	"transfer-encoding":   true,
	"upgrade":             true,
}

var stripRequestHeaders = map[string]bool{
	"host":            true,
	"accept-encoding": true,
	"content-length":  true,
}

var stripResponseHeaders = map[string]bool{
	"content-length":              true,
	"content-encoding":            true,
	"alt-svc":                     true, // prevent browsers from upgrading to HTTP/3 (QUIC/UDP)
	"public-key-pins":             true, // avoid pinning conflicts with local proxy CA
	"public-key-pins-report-only": true,
}

// FilterHeaders strips hop-by-hop and relay-managed headers before forwarding.
func FilterHeaders(src http.Header) map[string][]string {
	out := make(map[string][]string, len(src))
	for k, vals := range src {
		lower := strings.ToLower(k)
		if hopByHopHeaders[lower] || stripRequestHeaders[lower] {
			continue
		}
		cp := make([]string, len(vals))
		copy(cp, vals)
		out[k] = cp
	}
	return out
}

// CopyResponseHeaders writes filtered relay headers onto an http.Header map.
func CopyResponseHeaders(dst http.Header, src map[string][]string) {
	for k, vals := range src {
		lower := strings.ToLower(k)
		if hopByHopHeaders[lower] || stripResponseHeaders[lower] {
			continue
		}
		for _, v := range vals {
			dst.Add(k, v)
		}
	}
}
