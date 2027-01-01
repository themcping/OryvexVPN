package proxy

import (
	"net/http"
	"strings"
	"sync"
	"time"
)

const (
	cacheMaxBytes    = 64 * 1024 * 1024 // 64 MB total in-memory cache
	cacheMaxItemSize = 4 * 1024 * 1024  // 4 MB max per cached asset
	cacheDefaultTTL  = 5 * time.Minute
	cacheMaxTTL      = 30 * time.Minute
)

type cacheEntry struct {
	status    int
	headers   map[string][]string
	body      []byte
	expiresAt time.Time
	size      int64
}

type responseCache struct {
	mu       sync.Mutex
	items    map[string]*cacheEntry
	order    []string
	curBytes int64
}

func newResponseCache() *responseCache {
	return &responseCache{
		items: make(map[string]*cacheEntry),
	}
}

func (c *responseCache) Get(key string) (*cacheEntry, bool) {
	c.mu.Lock()
	defer c.mu.Unlock()
	ent, ok := c.items[key]
	if !ok {
		return nil, false
	}
	if time.Now().After(ent.expiresAt) {
		c.removeLocked(key)
		return nil, false
	}
	return ent, true
}

func (c *responseCache) Set(key string, status int, headers map[string][]string, body []byte, ttl time.Duration) {
	size := int64(len(body))
	if size == 0 || size > cacheMaxItemSize || ttl <= 0 {
		return
	}
	if ttl > cacheMaxTTL {
		ttl = cacheMaxTTL
	}

	hdrCopy := make(map[string][]string, len(headers))
	for k, vals := range headers {
		cp := make([]string, len(vals))
		copy(cp, vals)
		hdrCopy[k] = cp
	}
	bodyCopy := make([]byte, len(body))
	copy(bodyCopy, body)

	c.mu.Lock()
	defer c.mu.Unlock()

	if _, exists := c.items[key]; exists {
		c.removeLocked(key)
	}

	for c.curBytes+size > cacheMaxBytes && len(c.order) > 0 {
		oldest := c.order[0]
		c.order = c.order[1:]
		if ent, ok := c.items[oldest]; ok {
			c.curBytes -= ent.size
			delete(c.items, oldest)
		}
	}

	c.items[key] = &cacheEntry{
		status:    status,
		headers:   hdrCopy,
		body:      bodyCopy,
		expiresAt: time.Now().Add(ttl),
		size:      size,
	}
	c.order = append(c.order, key)
	c.curBytes += size
}

func (c *responseCache) Clear() {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.items = make(map[string]*cacheEntry)
	c.order = nil
	c.curBytes = 0
}

func (c *responseCache) removeLocked(key string) {
	if ent, ok := c.items[key]; ok {
		c.curBytes -= ent.size
		delete(c.items, key)
	}
}

// isCacheableRequest reports whether an outgoing HTTP request may be served from
// and stored in the local asset cache.
func isCacheableRequest(r *http.Request) bool {
	if r.Method != http.MethodGet {
		return false
	}
	if r.Header.Get("Authorization") != "" || r.Header.Get("Range") != "" {
		return false
	}
	cc := strings.ToLower(r.Header.Get("Cache-Control"))
	if strings.Contains(cc, "no-store") {
		return false
	}
	return true
}

// cacheTTLForResponse returns a positive TTL if the upstream response is safe
// to cache (static assets or explicit public max-age without Set-Cookie).
func cacheTTLForResponse(targetURL string, status int, headers map[string][]string) time.Duration {
	if status != http.StatusOK {
		return 0
	}
	var cc, contentType string
	for k, vals := range headers {
		switch strings.ToLower(k) {
		case "set-cookie":
			return 0
		case "cache-control":
			cc = strings.ToLower(strings.Join(vals, ", "))
		case "content-type":
			if len(vals) > 0 {
				contentType = strings.ToLower(vals[0])
			}
		}
	}
	if strings.Contains(cc, "no-store") {
		return 0
	}

	isStaticAsset := strings.HasPrefix(contentType, "image/") ||
		strings.HasPrefix(contentType, "font/") ||
		strings.Contains(contentType, "javascript") ||
		strings.Contains(contentType, "text/css") ||
		strings.Contains(contentType, "application/wasm")

	if !isStaticAsset {
		lowerURL := strings.ToLower(targetURL)
		if idx := strings.IndexByte(lowerURL, '?'); idx != -1 {
			lowerURL = lowerURL[:idx]
		}
		for _, ext := range []string{".js", ".css", ".woff", ".woff2", ".ttf", ".png", ".jpg", ".jpeg", ".webp", ".svg", ".ico"} {
			if strings.HasSuffix(lowerURL, ext) {
				isStaticAsset = true
				break
			}
		}
	}

	if isStaticAsset {
		return cacheDefaultTTL
	}
	if !strings.Contains(cc, "private") && !strings.Contains(cc, "no-cache") &&
		(strings.Contains(cc, "immutable") || strings.Contains(cc, "public")) {
		return cacheDefaultTTL
	}
	return 0
}
