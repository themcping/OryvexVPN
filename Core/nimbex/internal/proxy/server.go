package proxy

import (
	"bufio"
	"bytes"
	"context"
	"crypto/tls"
	"encoding/base64"
	"fmt"
	"io"
	"log"
	"net"
	"net/http"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/nimbex/nimbex/internal/protocol"
	"github.com/nimbex/nimbex/internal/transport"
)

// Server exposes a local HTTP/HTTPS proxy, SOCKS5 proxy, and a zero-CA
// /proxy?url= gateway backed by the encrypted Google Apps Script transport.
type Server struct {
	client    *transport.Client
	ca        *LocalCA
	cache     *responseCache
	mitmHTTPS bool
	maxBody   int64
	verbose   bool

	reqCount   uint64
	cacheHits  uint64
	errCount   uint64
	bytesIn    uint64
	bytesOut     uint64
	directCount  uint64
	bypassOn     int32
	bypassMu     sync.RWMutex
	bypassPatterns []string

	logMu sync.RWMutex
	logFn func(level, msg string)
}

// NewServer creates a local Nimbex proxy server.
func NewServer(client *transport.Client, ca *LocalCA, mitmHTTPS bool, maxBodyMB int, verbose bool) *Server {
	if maxBodyMB <= 0 {
		maxBodyMB = 45
	}
	return &Server{
		client:    client,
		ca:        ca,
		cache:     newResponseCache(),
		mitmHTTPS: mitmHTTPS,
		maxBody:   int64(maxBodyMB) * 1024 * 1024,
		verbose:        verbose,
		bypassOn:       1,
		bypassPatterns: append([]string(nil), DefaultBypassPatterns...),
	}
}


// StatsSnapshot captures live proxy traffic counters for the TUI and /healthz.
type StatsSnapshot struct {
	Requests  uint64
	CacheHits uint64
	Errors    uint64
	BytesIn   uint64
	BytesOut    uint64
	DirectCount uint64
	BatchSaved  uint64
}

// Stats returns a point-in-time snapshot of traffic counters.
func (s *Server) Stats() StatsSnapshot {
	return StatsSnapshot{
		Requests:  atomic.LoadUint64(&s.reqCount),
		CacheHits: atomic.LoadUint64(&s.cacheHits),
		Errors:    atomic.LoadUint64(&s.errCount),
		BytesIn:   atomic.LoadUint64(&s.bytesIn),
		BytesOut:    atomic.LoadUint64(&s.bytesOut),
		DirectCount: atomic.LoadUint64(&s.directCount),
		BatchSaved:  s.client.BatchSaved(),
	}
}


// SetBypassPatterns configures domains that bypass Apps Script directly.
func (s *Server) SetBypassPatterns(patterns []string) {
	s.bypassMu.Lock()
	s.bypassPatterns = append([]string(nil), patterns...)
	s.bypassMu.Unlock()
}

// ToggleBypass toggles direct split-tunneling on or off and returns the new state.
func (s *Server) ToggleBypass() bool {
	if atomic.LoadInt32(&s.bypassOn) == 1 {
		atomic.StoreInt32(&s.bypassOn, 0)
		return false
	}
	atomic.StoreInt32(&s.bypassOn, 1)
	return true
}


// SetBypassEnabled explicitly enables or disables direct split-tunneling.
func (s *Server) SetBypassEnabled(on bool) {
	if on {
		atomic.StoreInt32(&s.bypassOn, 1)
	} else {
		atomic.StoreInt32(&s.bypassOn, 0)
	}
}

// BypassPatterns returns a copy of the active direct bypass domain patterns.
func (s *Server) BypassPatterns() []string {
	s.bypassMu.RLock()
	defer s.bypassMu.RUnlock()
	return append([]string(nil), s.bypassPatterns...)
}

// BypassEnabled reports whether direct split-tunneling is enabled.
func (s *Server) BypassEnabled() bool {
	return atomic.LoadInt32(&s.bypassOn) == 1
}

func (s *Server) shouldBypass(host string) bool {
	if atomic.LoadInt32(&s.bypassOn) == 0 {
		return false
	}
	s.bypassMu.RLock()
	pats := s.bypassPatterns
	s.bypassMu.RUnlock()
	return ShouldBypass(host, pats)
}

// ClearCache purges all entries from the local in-memory asset cache.
func (s *Server) ClearCache() {
	if s.cache != nil {
		s.cache.Clear()
	}
}

// SetLogFunc redirects proxy traffic logs to a custom handler (such as the TUI).
func (s *Server) SetLogFunc(fn func(level, msg string)) {
	s.logMu.Lock()
	s.logFn = fn
	s.logMu.Unlock()
}

func (s *Server) logf(level, format string, args ...any) {
	msg := fmt.Sprintf(format, args...)
	s.logMu.RLock()
	fn := s.logFn
	s.logMu.RUnlock()
	if fn != nil {
		fn(level, msg)
		return
	}
	if s.verbose || level == "ERR" {
		log.Print(msg)
	}
}

// ServeHTTP dispatches CONNECT tunnels, standard HTTP proxy requests, and
// local /proxy?url=... + /healthz gateway requests.
func (s *Server) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if r.Method == http.MethodConnect {
		s.handleConnect(w, r)
		return
	}

	// Local zero-CA gateway endpoints (when called directly, not as a proxy)
	if !r.URL.IsAbs() {
		switch r.URL.Path {
		case "/healthz":
			w.Header().Set("Content-Type", "application/json")
			fmt.Fprintf(w, `{"ok":true,"requests":%d,"cache_hits":%d,"errors":%d,"bytes_in":%d,"bytes_out":%d}`,
				atomic.LoadUint64(&s.reqCount),
				atomic.LoadUint64(&s.cacheHits),
				atomic.LoadUint64(&s.errCount),
				atomic.LoadUint64(&s.bytesIn),
				atomic.LoadUint64(&s.bytesOut),
			)
			return
		case "/proxy":
			target := strings.TrimSpace(r.URL.Query().Get("url"))
			if target == "" {
				http.Error(w, "usage: /proxy?url=https://example.com", http.StatusBadRequest)
				return
			}
			s.forwardRequest(w, r, target)
			return
		default:
			w.Header().Set("Content-Type", "text/plain; charset=utf-8")
			fmt.Fprintln(w, "Nimbex Serverless Apps Script Proxy")
			fmt.Fprintln(w, "Usage:")
			fmt.Fprintln(w, "  - Configure HTTP/HTTPS proxy to this address")
			fmt.Fprintln(w, "  - Or use the SOCKS5 listener (default 127.0.0.1:1080)")
			fmt.Fprintln(w, "  - Or fetch directly: /proxy?url=https://api.ipify.org")
			fmt.Fprintln(w, "  - Health & stats:    /healthz")
			return
		}
	}

	// Google Apps Script UrlFetchApp does not support OPTIONS; answer CORS
	// preflight locally in 0 ms to avoid errors and save daily quota.
	if r.Method == http.MethodOptions {
		writeCORSHeaders(w.Header(), r.Header)
		w.WriteHeader(http.StatusNoContent)
		return
	}

	// Reject WebSocket upgrades immediately so web apps fall back to HTTP polling right away.
	if isWebSocketUpgrade(r) {
		http.Error(w, "WebSockets are not supported over Apps Script relay", http.StatusUpgradeRequired)
		return
	}

	if isInfiniteStream(r, r.URL.String()) {
		w.WriteHeader(http.StatusNoContent)
		return
	}
	s.forwardRequest(w, r, r.URL.String())
}

func (s *Server) forwardRequest(w http.ResponseWriter, r *http.Request, targetURL string) {
	start := time.Now()
	atomic.AddUint64(&s.reqCount, 1)

	cacheable := s.cache != nil && isCacheableRequest(r)
	if cacheable {
		if ent, ok := s.cache.Get(targetURL); ok {
			atomic.AddUint64(&s.cacheHits, 1)
			protocol.CopyResponseHeaders(w.Header(), ent.headers)
			w.WriteHeader(ent.status)
			_, _ = w.Write(ent.body)
			s.logf("CACHE", "[%d] GET %s (%d B, 0ms)", ent.status, targetURL, len(ent.body))
			return
		}
	}

	var bodyB64 string
	if r.Body != nil {
		bodyBytes, err := io.ReadAll(io.LimitReader(r.Body, s.maxBody))
		if err != nil {
			atomic.AddUint64(&s.errCount, 1)
			http.Error(w, "failed to read request body", http.StatusBadRequest)
			return
		}
		atomic.AddUint64(&s.bytesOut, uint64(len(bodyBytes)))
		if len(bodyBytes) > 0 {
			bodyB64 = base64.StdEncoding.EncodeToString(bodyBytes)
		}
	}

	relayReq := &protocol.RelayRequest{
		Action:  "fetch",
		Method:  r.Method,
		URL:     targetURL,
		Headers: protocol.FilterHeaders(r.Header),
		BodyB64: bodyB64,
		TS:      time.Now().Unix(),
	}

	relayResp, err := s.client.DoBatched(r.Context(), relayReq)
	if err != nil {
		atomic.AddUint64(&s.errCount, 1)
		s.logf("ERR", "%s %s -> %v", r.Method, targetURL, err)
		http.Error(w, "nimbex relay error: "+err.Error(), http.StatusBadGateway)
		return
	}

	respBody, err := relayResp.DecodeBody()
	if err != nil {
		atomic.AddUint64(&s.errCount, 1)
		http.Error(w, "invalid relay body encoding", http.StatusBadGateway)
		return
	}
	atomic.AddUint64(&s.bytesIn, uint64(len(respBody)))

	status := relayResp.Status
	if status <= 0 {
		status = http.StatusOK
	}

	if cacheable {
		if ttl := cacheTTLForResponse(targetURL, status, relayResp.Headers); ttl > 0 {
			s.cache.Set(targetURL, status, relayResp.Headers, respBody, ttl)
		}
	}

	protocol.CopyResponseHeaders(w.Header(), relayResp.Headers)
	w.WriteHeader(status)
	if status != http.StatusNoContent && status != http.StatusNotModified && r.Method != http.MethodHead {
		_, _ = w.Write(respBody)
	}

	s.logf("OK", "[%d] %s %s (%d B, %s)", status, r.Method, targetURL, len(respBody), time.Since(start).Round(time.Millisecond))
}

func (s *Server) handleConnect(w http.ResponseWriter, r *http.Request) {
	if !s.mitmHTTPS || s.ca == nil {
		http.Error(w, "HTTPS CONNECT requires --mitm (Apps Script UrlFetchApp cannot tunnel raw TLS sockets); use `nimbex fetch` or `/proxy?url=...` without CA", http.StatusNotImplemented)
		return
	}

	hj, ok := w.(http.Hijacker)
	if !ok {
		http.Error(w, "hijacking not supported", http.StatusInternalServerError)
		return
	}
	clientConn, _, err := hj.Hijack()
	if err != nil {
		http.Error(w, err.Error(), http.StatusServiceUnavailable)
		return
	}

	if _, err := clientConn.Write([]byte("HTTP/1.1 200 Connection Established\r\n\r\n")); err != nil {
		clientConn.Close()
		return
	}

	connectHost := r.Host
	if s.shouldBypass(connectHost) {
		atomic.AddUint64(&s.directCount, 1)
		s.logf("DIR", "DIRECT %s", connectHost)
		go func() {
			defer clientConn.Close()
			_ = tunnelDirect(clientConn, connectHost)
		}()
		return
	}
	tlsConn := tls.Server(clientConn, &tls.Config{
		MinVersion: tls.VersionTLS12,
		NextProtos: []string{"http/1.1"},
		GetCertificate: func(hello *tls.ClientHelloInfo) (*tls.Certificate, error) {
			name := hello.ServerName
			if name == "" {
				name = connectHost
			}
			return s.ca.CertForHost(name)
		},
	})
	if err := tlsConn.Handshake(); err != nil {
		s.logf("ERR", "[TLS] handshake failed for %s: %v", connectHost, err)
		tlsConn.Close()
		return
	}

	go func() {
		defer tlsConn.Close()
		s.serveHTTPStream(tlsConn, "https", connectHost)
	}()
}

// serveHTTPStream reads HTTP/1.x requests from a hijacked TLS or SOCKS5 stream
// and forwards each request through the encrypted Apps Script relay.
func (s *Server) serveHTTPStream(conn net.Conn, scheme, defaultHost string) {
	reader := bufio.NewReader(conn)

	for {
		_ = conn.SetReadDeadline(time.Now().Add(75 * time.Second))
		req, err := http.ReadRequest(reader)
		if err != nil {
			return
		}

		var targetURL string
		if req.URL.IsAbs() {
			targetURL = req.URL.String()
		} else {
			reqHost := formatHostForURL(req.Host)
			if reqHost == "" {
				reqHost = formatHostForURL(defaultHost)
			}
			targetURL = fmt.Sprintf("%s://%s%s", scheme, reqHost, req.URL.RequestURI())
		}

		// Handle CORS preflight OPTIONS locally (UrlFetchApp does not support OPTIONS).
		if req.Method == http.MethodOptions {
			hdr := make(http.Header)
			writeCORSHeaders(hdr, req.Header)
			resp := &http.Response{
				StatusCode:    http.StatusNoContent,
				ProtoMajor:    1,
				ProtoMinor:    1,
				Request:       req,
				Header:        hdr,
				Body:          http.NoBody,
				ContentLength: 0,
			}
			_ = resp.Write(conn)
			_ = req.Body.Close()
			if req.Close {
				return
			}
			continue
		}

		// Fail WebSocket upgrades immediately so web apps switch to HTTP polling right away.
		if isWebSocketUpgrade(req) {
			msg := "WebSockets are not supported over Apps Script relay"
			resp := &http.Response{
				StatusCode:    http.StatusUpgradeRequired,
				ProtoMajor:    1,
				ProtoMinor:    1,
				Request:       req,
				Header:        make(http.Header),
				Body:          io.NopCloser(strings.NewReader(msg)),
				ContentLength: int64(len(msg)),
			}
			resp.Header.Set("Content-Type", "text/plain; charset=utf-8")
			_ = resp.Write(conn)
			_ = req.Body.Close()
			return
		}

		if isInfiniteStream(req, targetURL) {
			resp := &http.Response{
				StatusCode:    http.StatusNoContent,
				ProtoMajor:    1,
				ProtoMinor:    1,
				Request:       req,
				Header:        make(http.Header),
				Body:          http.NoBody,
				ContentLength: 0,
			}
			_ = resp.Write(conn)
			_ = req.Body.Close()
			if req.Close {
				return
			}
			continue
		}

		s.writeStreamResponse(conn, req, targetURL)
		_ = req.Body.Close()

		if req.Close {
			return
		}
	}
}

func (s *Server) writeStreamResponse(conn net.Conn, req *http.Request, targetURL string) {
	start := time.Now()
	atomic.AddUint64(&s.reqCount, 1)

	cacheable := s.cache != nil && isCacheableRequest(req)
	if cacheable {
		if ent, ok := s.cache.Get(targetURL); ok {
			atomic.AddUint64(&s.cacheHits, 1)
			hdr := make(http.Header)
			protocol.CopyResponseHeaders(hdr, ent.headers)
			resp := &http.Response{
				StatusCode:    ent.status,
				ProtoMajor:    1,
				ProtoMinor:    1,
				Request:       req,
				Header:        hdr,
				Body:          io.NopCloser(bytes.NewReader(ent.body)),
				ContentLength: int64(len(ent.body)),
			}
			_ = resp.Write(conn)
			s.logf("CACHE", "[%d] GET %s (%d B, 0ms)", ent.status, targetURL, len(ent.body))
			return
		}
	}

	var bodyB64 string
	if req.Body != nil {
		bodyBytes, err := io.ReadAll(io.LimitReader(req.Body, s.maxBody))
		if err == nil && len(bodyBytes) > 0 {
			atomic.AddUint64(&s.bytesOut, uint64(len(bodyBytes)))
			bodyB64 = base64.StdEncoding.EncodeToString(bodyBytes)
		}
	}

	ctx, cancel := context.WithTimeout(context.Background(), 75*time.Second)
	defer cancel()

	relayResp, err := s.client.DoBatched(ctx, &protocol.RelayRequest{
		Action:  "fetch",
		Method:  req.Method,
		URL:     targetURL,
		Headers: protocol.FilterHeaders(req.Header),
		BodyB64: bodyB64,
		TS:      time.Now().Unix(),
	})
	if err != nil {
		atomic.AddUint64(&s.errCount, 1)
		s.logf("ERR", "%s %s -> %v", req.Method, targetURL, err)
		errBody := "nimbex relay error: " + err.Error()
		resp := &http.Response{
			StatusCode:    http.StatusBadGateway,
			ProtoMajor:    1,
			ProtoMinor:    1,
			Request:       req,
			Header:        make(http.Header),
			Body:          io.NopCloser(strings.NewReader(errBody)),
			ContentLength: int64(len(errBody)),
		}
		resp.Header.Set("Content-Type", "text/plain; charset=utf-8")
		_ = resp.Write(conn)
		return
	}

	respBody, err := relayResp.DecodeBody()
	if err != nil {
		atomic.AddUint64(&s.errCount, 1)
		return
	}
	atomic.AddUint64(&s.bytesIn, uint64(len(respBody)))

	status := relayResp.Status
	if status <= 0 {
		status = http.StatusOK
	}

	if cacheable {
		if ttl := cacheTTLForResponse(targetURL, status, relayResp.Headers); ttl > 0 {
			s.cache.Set(targetURL, status, relayResp.Headers, respBody, ttl)
		}
	}

	hdr := make(http.Header)
	protocol.CopyResponseHeaders(hdr, relayResp.Headers)

	var bodyReader io.ReadCloser
	var contentLen int64
	if status == http.StatusNoContent || status == http.StatusNotModified || req.Method == http.MethodHead {
		bodyReader = http.NoBody
		contentLen = 0
	} else {
		bodyReader = io.NopCloser(bytes.NewReader(respBody))
		contentLen = int64(len(respBody))
	}

	resp := &http.Response{
		StatusCode:    status,
		ProtoMajor:    1,
		ProtoMinor:    1,
		Request:       req,
		Header:        hdr,
		Body:          bodyReader,
		ContentLength: contentLen,
	}
	_ = resp.Write(conn)

	s.logf("OK", "[%d] %s %s (%d B, %s)", status, req.Method, targetURL, len(respBody), time.Since(start).Round(time.Millisecond))
}


func isInfiniteStream(r *http.Request, targetURL string) bool {
	if strings.Contains(strings.ToLower(r.Header.Get("Accept")), "text/event-stream") {
		return true
	}
	lower := strings.ToLower(targetURL)
	return strings.Contains(lower, "signaler-pa.clients6.google.com/punctual/multi-watch") ||
		strings.Contains(lower, "client-channel.google.com/client-channel/channel/bind")
}

func isWebSocketUpgrade(r *http.Request) bool {
	return strings.EqualFold(r.Header.Get("Upgrade"), "websocket")
}

func formatHostForURL(host string) string {
	host = strings.TrimSpace(host)
	if host == "" {
		return ""
	}
	// Bare IPv6 address without brackets needs [addr] in URLs.
	if strings.Count(host, ":") >= 2 && !strings.HasPrefix(host, "[") {
		if ip := net.ParseIP(host); ip != nil {
			return "[" + host + "]"
		}
	}
	return host
}

func writeCORSHeaders(dst, reqHdr http.Header) {
	origin := reqHdr.Get("Origin")
	if origin != "" {
		dst.Set("Access-Control-Allow-Origin", origin)
		dst.Set("Access-Control-Allow-Credentials", "true")
		dst.Set("Vary", "Origin")
	} else {
		dst.Set("Access-Control-Allow-Origin", "*")
	}
	reqMethod := reqHdr.Get("Access-Control-Request-Method")
	if reqMethod != "" {
		dst.Set("Access-Control-Allow-Methods", reqMethod+", GET, POST, PUT, PATCH, DELETE, HEAD, OPTIONS")
	} else {
		dst.Set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, HEAD, OPTIONS")
	}
	reqHeaders := reqHdr.Get("Access-Control-Request-Headers")
	if reqHeaders != "" {
		dst.Set("Access-Control-Allow-Headers", reqHeaders)
	} else {
		dst.Set("Access-Control-Allow-Headers", "*")
	}
	dst.Set("Access-Control-Max-Age", "86400")
}
