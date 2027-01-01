package transport

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/nimbex/nimbex/internal/crypto"
	"github.com/nimbex/nimbex/internal/protocol"
)

const (
	cooldownDuration         = 45 * time.Second
	maxConcurrentPerEndpoint = 12 // stays safely below Apps Script's ~30 concurrent execution cap
)

type endpointState struct {
	url           string
	sem           chan struct{}
	cooldownUntil time.Time
	lastErr       string
}

// Client manages encrypted communication with one or more Google Apps Script deployments.
type Client struct {
	cipher  *crypto.Cipher
	maxBody int64
	timeout time.Duration

	transportMu sync.RWMutex
	httpClient  *http.Client
	dialOpts    DialOptions

	mu        sync.Mutex
	endpoints []*endpointState
	rr        uint64

	autoMode         bool
	tuning           int32
	consecutiveFails int32
	lastTuneUnix     int64
	lastPingMs       int64
	onLog            func(string)
	batcher          *requestBatcher
	batchDisabled    int32
	batchSaved       uint64
}

// NewClient constructs a pooled Apps Script transport client.
func NewClient(secretHex string, endpoints []string, timeout time.Duration, maxBodyMB int, dialOpts DialOptions) (*Client, error) {
	cipher, err := crypto.NewCipher(secretHex)
	if err != nil {
		return nil, err
	}
	if len(endpoints) == 0 {
		return nil, errors.New("at least one endpoint is required")
	}
	if timeout <= 0 {
		timeout = 60 * time.Second
	}
	if maxBodyMB <= 0 {
		maxBodyMB = 45
	}

	eps := make([]*endpointState, len(endpoints))
	for i, ep := range endpoints {
		eps[i] = &endpointState{
			url: ep,
			sem: make(chan struct{}, maxConcurrentPerEndpoint),
		}
	}

	c := &Client{
		cipher:  cipher,
		maxBody: int64(maxBodyMB) * 1024 * 1024,
		timeout: timeout,
		httpClient: &http.Client{
			Transport: NewHTTPTransport(dialOpts, timeout),
			Timeout:   timeout,
		},
		dialOpts:  dialOpts,
		endpoints: eps,
		autoMode:  true,
	}
	c.batcher = newRequestBatcher(c)
	return c, nil
}

// SetAutoMode enables or disables background self-healing AutoTune on repeated failures.
func (c *Client) SetAutoMode(enabled bool) {
	c.mu.Lock()
	c.autoMode = enabled
	c.mu.Unlock()
}

// SetLogFunc sets an optional callback for auto-transport status logs.
func (c *Client) SetLogFunc(fn func(string)) {
	c.mu.Lock()
	c.onLog = fn
	c.mu.Unlock()
}

func (c *Client) emitLog(msg string) {
	c.mu.Lock()
	fn := c.onLog
	c.mu.Unlock()
	if fn != nil {
		fn(msg)
	}
}

// SetDialOptions hot-swaps the underlying HTTP transport with new Edge IP / SNI / Fragment settings.
func (c *Client) SetDialOptions(opts DialOptions) {
	newClient := &http.Client{
		Transport: NewHTTPTransport(opts, c.timeout),
		Timeout:   c.timeout,
	}
	c.transportMu.Lock()
	old := c.httpClient
	c.httpClient = newClient
	c.dialOpts = opts
	c.transportMu.Unlock()
	if old != nil {
		old.CloseIdleConnections()
	}
}

// GetDialOptions returns the active DialOptions.
func (c *Client) GetDialOptions() DialOptions {
	c.transportMu.RLock()
	defer c.transportMu.RUnlock()
	return c.dialOpts
}

// ActiveMode returns a concise label of the currently active transport configuration.
func (c *Client) ActiveMode() string {
	return c.GetDialOptions().ModeLabel()
}

// IsTuning reports whether an AutoTune scan is currently in progress.
func (c *Client) IsTuning() bool {
	return atomic.LoadInt32(&c.tuning) == 1
}

// LastPingLatency returns the last measured Apps Script round-trip ping latency.
func (c *Client) LastPingLatency() time.Duration {
	ms := atomic.LoadInt64(&c.lastPingMs)
	if ms <= 0 {
		return 0
	}
	return time.Duration(ms) * time.Millisecond
}


// SetEndpoints replaces the active Apps Script endpoint pool live.
func (c *Client) SetEndpoints(urls []string) {
	if len(urls) == 0 {
		return
	}
	eps := make([]*endpointState, len(urls))
	for i, u := range urls {
		eps[i] = &endpointState{
			url: u,
			sem: make(chan struct{}, maxConcurrentPerEndpoint),
		}
	}
	c.mu.Lock()
	c.endpoints = eps
	c.mu.Unlock()
}

// SetTimeout updates the HTTP timeout and rebuilds the active transport live.
func (c *Client) SetTimeout(d time.Duration) {
	if d < 5*time.Second {
		return
	}
	c.transportMu.Lock()
	c.timeout = d
	opts := c.dialOpts
	c.transportMu.Unlock()
	c.SetDialOptions(opts)
}

// EndpointCount returns the number of configured Apps Script deployments.
func (c *Client) EndpointCount() int {
	return len(c.endpoints)
}

func (c *Client) currentHTTPClient() *http.Client {
	c.transportMu.RLock()
	defer c.transportMu.RUnlock()
	return c.httpClient
}

// PingResult reports latency and status for a single Apps Script endpoint.
type PingResult struct {
	Endpoint string
	Latency  time.Duration
	Runtime  string
	Err      error
}

// PingAll tests every configured Apps Script deployment concurrently.
func (c *Client) PingAll(ctx context.Context) []PingResult {
	results := make([]PingResult, len(c.endpoints))
	var wg sync.WaitGroup
	for i, ep := range c.endpoints {
		wg.Add(1)
		go func(idx int, epState *endpointState) {
			defer wg.Done()
			start := time.Now()
			resp, err := c.sendToEndpoint(ctx, c.currentHTTPClient(), epState, &protocol.RelayRequest{
				Action: "ping",
				TS:     time.Now().Unix(),
			})
			lat := time.Since(start)
			res := PingResult{
				Endpoint: epState.url,
				Latency:  lat,
				Err:      err,
			}
			if err == nil && resp != nil {
				res.Runtime = resp.Runtime
				atomic.StoreInt64(&c.lastPingMs, lat.Milliseconds())
			}
			results[idx] = res
		}(i, ep)
	}
	wg.Wait()
	return results
}

// probeWithOpts tests a candidate DialOptions using an isolated temporary HTTP client
// so live proxy traffic is never disrupted while AutoTune probes candidates.
func (c *Client) probeWithOpts(ctx context.Context, opts DialOptions, timeout time.Duration) (time.Duration, string, error) {
	if len(c.endpoints) == 0 {
		return 0, "", errors.New("no endpoints configured")
	}
	probeCtx, cancel := context.WithTimeout(ctx, timeout)
	defer cancel()

	tr := NewHTTPTransport(opts, timeout)
	defer tr.CloseIdleConnections()

	tempClient := &http.Client{
		Transport: tr,
		Timeout:   timeout,
	}
	start := time.Now()
	resp, err := c.sendToEndpoint(probeCtx, tempClient, c.endpoints[0], &protocol.RelayRequest{
		Action: "ping",
		TS:     time.Now().Unix(),
	})
	lat := time.Since(start)
	if err != nil {
		return lat, "", err
	}
	runtimeName := ""
	if resp != nil {
		runtimeName = resp.Runtime
	}
	return lat, runtimeName, nil
}

// Do sends an encrypted RelayRequest across the endpoint pool with automatic
// concurrency pacing, failover, and retry on transient Apps Script hiccups.
func (c *Client) Do(ctx context.Context, req *protocol.RelayRequest) (*protocol.RelayResponse, error) {
	if req.TS == 0 {
		req.TS = time.Now().Unix()
	}
	req.AcceptGzip = true

	n := len(c.endpoints)
	startIdx := int(atomic.AddUint64(&c.rr, 1)-1) % n
	maxAttempts := n
	if maxAttempts == 1 {
		maxAttempts = 2 // allow one retry on transient errors for single-endpoint configs
	}

	var lastErr error
	for attempt := 0; attempt < maxAttempts; attempt++ {
		ep := c.pickEndpoint(startIdx, attempt%n)
		resp, err := c.sendToEndpoint(ctx, c.currentHTTPClient(), ep, req)
		if err == nil {
			atomic.StoreInt32(&c.consecutiveFails, 0)
			return resp, nil
		}
		lastErr = err
		if shouldCooldown(err) {
			c.markCooldown(ep, err)
		}
		if n == 1 && !isTransient(err) {
			break
		}
		if ctx.Err() != nil {
			break
		}
		if n == 1 && attempt+1 < maxAttempts {
			select {
			case <-time.After(250 * time.Millisecond):
			case <-ctx.Done():
				return nil, fmt.Errorf("all %d Apps Script endpoint(s) failed; last error: %w", n, lastErr)
			}
		}
	}

	// Only count genuine network-level transport errors to Apps Script toward self-healing.
	if isNetworkLevelFailure(lastErr) {
		fails := atomic.AddInt32(&c.consecutiveFails, 1)
		if fails >= 4 {
			c.maybeBackgroundHeal()
		}
	}

	return nil, fmt.Errorf("all %d Apps Script endpoint(s) failed; last error: %w", n, lastErr)
}

func (c *Client) maybeBackgroundHeal() {
	c.mu.Lock()
	enabled := c.autoMode
	c.mu.Unlock()
	if !enabled {
		return
	}
	now := time.Now().Unix()
	last := atomic.LoadInt64(&c.lastTuneUnix)
	if now-last < 45 {
		return
	}
	if !atomic.CompareAndSwapInt32(&c.tuning, 0, 1) {
		return
	}
	go func() {
		defer atomic.StoreInt32(&c.tuning, 0)
		atomic.StoreInt64(&c.lastTuneUnix, time.Now().Unix())
		c.emitLog("Connection degraded; auto-scanning clean Edge IPs & SNIs...")
		ctx, cancel := context.WithTimeout(context.Background(), 45*time.Second)
		defer cancel()
		res, err := c.runAutoTuneLocked(ctx, func(m string) { c.emitLog(m) })
		if err == nil {
			atomic.StoreInt32(&c.consecutiveFails, 0)
			c.emitLog(fmt.Sprintf("Auto-healed -> %s (%s)", res.Mode, res.Latency.Round(time.Millisecond)))
		}
	}()
}

func (c *Client) pickEndpoint(startIdx, attempt int) *endpointState {
	c.mu.Lock()
	defer c.mu.Unlock()

	now := time.Now()
	n := len(c.endpoints)
	for i := attempt; i < n; i++ {
		cand := c.endpoints[(startIdx+i)%n]
		if now.After(cand.cooldownUntil) {
			return cand
		}
	}
	return c.endpoints[(startIdx+attempt)%n]
}

func (c *Client) markCooldown(ep *endpointState, err error) {
	c.mu.Lock()
	defer c.mu.Unlock()
	ep.cooldownUntil = time.Now().Add(cooldownDuration)
	ep.lastErr = err.Error()
}

func shouldCooldown(err error) bool {
	if err == nil {
		return false
	}
	msg := strings.ToLower(err.Error())
	return strings.Contains(msg, "429") ||
		strings.Contains(msg, "quota") ||
		strings.Contains(msg, "service invoked too many times") ||
		strings.Contains(msg, "http 5")
}

func isTransient(err error) bool {
	if err == nil {
		return false
	}
	msg := strings.ToLower(err.Error())
	return strings.Contains(msg, "address unavailable") ||
		strings.Contains(msg, "آدرس موجود نیست") ||
		strings.Contains(msg, "eof") ||
		strings.Contains(msg, "reset by peer") ||
		strings.Contains(msg, "http 5") ||
		strings.Contains(msg, "429") ||
		strings.Contains(msg, "temporary")
}

func isNetworkLevelFailure(err error) bool {
	if err == nil {
		return false
	}
	msg := strings.ToLower(err.Error())
	// Ignore upstream target errors returned cleanly by the Apps Script relay itself.
	if strings.Contains(msg, "relay error:") || strings.Contains(msg, "context canceled") || strings.Contains(msg, "context deadline exceeded") {
		return false
	}
	return strings.Contains(msg, "post to apps script") ||
		strings.Contains(msg, "tls:") ||
		strings.Contains(msg, "reset by peer") ||
		strings.Contains(msg, "connection refused")
}

func (c *Client) sendToEndpoint(ctx context.Context, httpClient *http.Client, ep *endpointState, req *protocol.RelayRequest) (*protocol.RelayResponse, error) {
	select {
	case ep.sem <- struct{}{}:
		defer func() { <-ep.sem }()
	case <-ctx.Done():
		return nil, ctx.Err()
	}

	plain, err := json.Marshal(req)
	if err != nil {
		return nil, fmt.Errorf("marshal request: %w", err)
	}
	sealed, err := c.cipher.Seal(plain)
	if err != nil {
		return nil, fmt.Errorf("encrypt request: %w", err)
	}

	httpReq, err := http.NewRequestWithContext(ctx, http.MethodPost, ep.url, bytes.NewBufferString(sealed))
	if err != nil {
		return nil, fmt.Errorf("build request: %w", err)
	}
	httpReq.Header.Set("Content-Type", "text/plain; charset=utf-8")
	httpReq.Header.Set("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")

	httpResp, err := httpClient.Do(httpReq)
	if err != nil {
		return nil, fmt.Errorf("post to apps script: %w", err)
	}
	defer httpResp.Body.Close()

	bodyBytes, err := io.ReadAll(io.LimitReader(httpResp.Body, c.maxBody))
	if err != nil {
		return nil, fmt.Errorf("read response: %w", err)
	}

	if httpResp.StatusCode != http.StatusOK {
		snippet := strings.TrimSpace(string(bodyBytes))
		if len(snippet) > 160 {
			snippet = snippet[:160] + "..."
		}
		return nil, fmt.Errorf("apps script HTTP %d: %s", httpResp.StatusCode, snippet)
	}

	raw := strings.TrimSpace(string(bodyBytes))
	if strings.HasPrefix(raw, "<!DOCTYPE") || strings.HasPrefix(raw, "<html") {
		return nil, errors.New("apps script returned HTML (check deployment access is set to 'Anyone' or daily quota exceeded)")
	}

	decrypted, err := c.cipher.Open(raw)
	if err != nil {
		if len(raw) < 120 {
			return nil, fmt.Errorf("relay rejected request (%q): %w", raw, err)
		}
		return nil, fmt.Errorf("decrypt relay response: %w", err)
	}

	var relayResp protocol.RelayResponse
	if err := json.Unmarshal(decrypted, &relayResp); err != nil {
		return nil, fmt.Errorf("unmarshal relay response: %w", err)
	}
	if relayResp.Error != "" {
		return &relayResp, fmt.Errorf("relay error: %s", relayResp.Error)
	}
	return &relayResp, nil
}
