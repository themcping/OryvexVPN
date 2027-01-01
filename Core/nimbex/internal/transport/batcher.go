package transport

import (
	"context"
	"fmt"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/nimbex/nimbex/internal/protocol"
)

const (
	batchWindow     = 25 * time.Millisecond
	batchMaxItems   = 6
	batchMaxBodyB64 = 128 * 1024 // large uploads bypass batching and fire immediately
)

type batchItem struct {
	req   *protocol.RelayRequest
	resCh chan batchResult
}

type batchResult struct {
	resp *protocol.RelayResponse
	err  error
}

type requestBatcher struct {
	client *Client

	mu      sync.Mutex
	pending []*batchItem
	timer   *time.Timer
}

func newRequestBatcher(c *Client) *requestBatcher {
	return &requestBatcher{client: c}
}

// DoBatched coalesces concurrent small HTTP fetch requests over a 25ms window
// and executes up to 6 requests in parallel inside a single Apps Script
// UrlFetchApp.fetchAll() invocation. Automatically falls back to single fetch
// if the deployed Code.gs does not support "batch" yet.
func (c *Client) DoBatched(ctx context.Context, req *protocol.RelayRequest) (*protocol.RelayResponse, error) {
	if req == nil || req.Action != "fetch" || len(req.BodyB64) > batchMaxBodyB64 || atomic.LoadInt32(&c.batchDisabled) == 1 || c.batcher == nil {
		return c.Do(ctx, req)
	}

	item := &batchItem{
		req:   req,
		resCh: make(chan batchResult, 1),
	}
	c.batcher.enqueue(item)

	select {
	case res := <-item.resCh:
		return res.resp, res.err
	case <-ctx.Done():
		return nil, ctx.Err()
	}
}

// BatchSaved returns how many Apps Script invocations were saved by batching.
func (c *Client) BatchSaved() uint64 {
	return atomic.LoadUint64(&c.batchSaved)
}

func (b *requestBatcher) enqueue(item *batchItem) {
	b.mu.Lock()
	b.pending = append(b.pending, item)
	if len(b.pending) >= batchMaxItems {
		items := b.pending
		b.pending = nil
		if b.timer != nil {
			b.timer.Stop()
			b.timer = nil
		}
		b.mu.Unlock()
		go b.flush(items)
		return
	}
	if b.timer == nil {
		b.timer = time.AfterFunc(batchWindow, func() {
			b.mu.Lock()
			items := b.pending
			b.pending = nil
			b.timer = nil
			b.mu.Unlock()
			if len(items) > 0 {
				b.flush(items)
			}
		})
	}
	b.mu.Unlock()
}

func (b *requestBatcher) flush(items []*batchItem) {
	if len(items) == 1 {
		ctx, cancel := context.WithTimeout(context.Background(), 70*time.Second)
		defer cancel()
		resp, err := b.client.Do(ctx, items[0].req)
		items[0].resCh <- batchResult{resp: resp, err: err}
		return
	}

	batchReqs := make([]protocol.RelayRequest, len(items))
	for i, it := range items {
		cp := *it.req
		cp.AcceptGzip = true
		batchReqs[i] = cp
	}

	ctx, cancel := context.WithTimeout(context.Background(), 75*time.Second)
	defer cancel()

	resp, err := b.client.Do(ctx, &protocol.RelayRequest{
		Action:     "batch",
		AcceptGzip: true,
		Batch:      batchReqs,
		TS:         time.Now().Unix(),
	})
	if err != nil {
		// Backwards compatibility: if older Code.gs doesn't support "batch", disable and replay individually.
		if strings.Contains(strings.ToLower(err.Error()), "invalid_action") {
			atomic.StoreInt32(&b.client.batchDisabled, 1)
			b.client.emitLog("Older Code.gs detected (no batch support); falling back to single fetch. Update Code.gs for 3x-5x speed!")
			for _, it := range items {
				go func(item *batchItem) {
					sCtx, sCancel := context.WithTimeout(context.Background(), 70*time.Second)
					defer sCancel()
					r, e := b.client.Do(sCtx, item.req)
					item.resCh <- batchResult{resp: r, err: e}
				}(it)
			}
			return
		}
		for _, it := range items {
			it.resCh <- batchResult{err: err}
		}
		return
	}

	if len(resp.Batch) != len(items) {
		mErr := fmt.Errorf("batch response size mismatch: got %d, want %d", len(resp.Batch), len(items))
		for _, it := range items {
			it.resCh <- batchResult{err: mErr}
		}
		return
	}

	atomic.AddUint64(&b.client.batchSaved, uint64(len(items)-1))
	for i, it := range items {
		sub := resp.Batch[i]
		if sub.Error != "" {
			it.resCh <- batchResult{err: fmt.Errorf("relay error: %s", sub.Error)}
		} else {
			subCopy := sub
			it.resCh <- batchResult{resp: &subCopy}
		}
	}
}
