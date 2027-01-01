package transport

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"sync"
	"sync/atomic"
	"time"
)

// TuneResult reports the winning transport mode selected by AutoTune.
type TuneResult struct {
	Options DialOptions
	Mode    string
	Latency time.Duration
	Runtime string
}

// AutoTune automatically finds the fastest working path to Google Apps Script
// WITHOUT disrupting active traffic while probing candidates:
//  1. Active/Direct path
//  2. Direct + TLS ClientHello Fragmentation
//  3. Scan built-in Google Edge IPs using clean SNI (www.google.com) so DPI on
//     script.google.com never zeroes out the scan
//  4. Race top reachable Edge IPs with Fronting SNIs (www.google.com,
//     fonts.googleapis.com, script.google.com, etc.) in parallel — first pong wins!
func (c *Client) AutoTune(ctx context.Context, logFn func(string)) (TuneResult, error) {
	if !atomic.CompareAndSwapInt32(&c.tuning, 0, 1) {
		return TuneResult{}, errors.New("auto-tune already in progress")
	}
	defer atomic.StoreInt32(&c.tuning, 0)
	atomic.StoreInt64(&c.lastTuneUnix, time.Now().Unix())
	return c.runAutoTuneLocked(ctx, logFn)
}

func (c *Client) runAutoTuneLocked(ctx context.Context, logFn func(string)) (TuneResult, error) {
	emit := func(msg string) {
		if logFn != nil {
			logFn(msg)
		}
	}

	baseOpts := c.GetDialOptions()
	if baseOpts.FragmentBytes <= 0 {
		baseOpts.FragmentBytes = 40
	}
	if baseOpts.FragmentDelayMs <= 0 {
		baseOpts.FragmentDelayMs = 15
	}

	var lastErr error

	// Stage 0: If user already pinned an EdgeIP or SNI, test that first.
	if baseOpts.EdgeIP != "" || baseOpts.SNI != "" {
		emit("Testing configured " + baseOpts.ModeLabel() + "...")
		res, err := c.probeOne(ctx, baseOpts, 12*time.Second)
		if err == nil {
			c.commitWinner(res)
			return res, nil
		}
		if isConfigError(err) {
			return TuneResult{}, err
		}
		lastErr = err
	}

	// Stage 1: Test Direct (fastest when ISP allows script.google.com)
	directOpts := baseOpts
	directOpts.EdgeIP = ""
	directOpts.SNI = ""
	directOpts.TLSFragment = false
	emit("Stage 1/4: Testing Direct...")
	if res, err := c.probeOne(ctx, directOpts, 10*time.Second); err == nil {
		c.commitWinner(res)
		return res, nil
	} else {
		if isConfigError(err) {
			return TuneResult{}, err
		}
		lastErr = err
	}

	// Stage 2: Test Direct + TLS ClientHello Fragmentation
	fragOpts := directOpts
	fragOpts.TLSFragment = true
	emit("Stage 2/4: Testing Direct + TLS Fragment...")
	if res, err := c.probeOne(ctx, fragOpts, 10*time.Second); err == nil {
		c.commitWinner(res)
		return res, nil
	} else {
		if isConfigError(err) {
			return TuneResult{}, err
		}
		lastErr = err
	}

	edges := EmbeddedEdges()
	probeIPs := edges.EdgeIPs
	if len(probeIPs) > 24 {
		probeIPs = probeIPs[:24]
	}

	// Stage 3: Scan built-in Google Edge IPs using www.google.com SNI + Fragment
	// (avoids DPI false-negatives when script.google.com SNI is blocked).
	emit(fmt.Sprintf("Stage 3/4: Scanning %d Google Edge IPs...", len(probeIPs)))
	scanResults := ScanEdgeIPs(ctx, probeIPs, "www.google.com", 3*time.Second, true)

	topIPs := make([]string, 0, 4)
	for _, sr := range scanResults {
		if sr.Reachable {
			topIPs = append(topIPs, sr.IP)
			if len(topIPs) >= 4 {
				break
			}
		}
	}
	if len(topIPs) == 0 && len(edges.EdgeIPs) > 0 {
		limit := 4
		if len(edges.EdgeIPs) < limit {
			limit = len(edges.EdgeIPs)
		}
		topIPs = edges.EdgeIPs[:limit]
	} else if len(topIPs) > 0 {
		emit(fmt.Sprintf("  Found %d clean Edge IPs (fastest: %s)", len(topIPs), topIPs[0]))
	}

	// Stage 4: Race top clean Edge IPs with Fronting SNIs + script.google.com (12s per probe for cold start)
	prioritySNIs := []string{"www.google.com", "fonts.googleapis.com", "", "dl.google.com", "csi.gstatic.com"}
	candidates := make([]DialOptions, 0, len(topIPs)*len(prioritySNIs))
	for _, sni := range prioritySNIs {
		for _, ip := range topIPs {
			cand := baseOpts
			cand.EdgeIP = ip
			cand.SNI = sni
			cand.TLSFragment = true
			candidates = append(candidates, cand)
		}
	}

	emit(fmt.Sprintf("Stage 4/4: Racing %d Edge+SNI paths...", len(candidates)))
	if res, raceErr := c.raceCandidates(ctx, candidates, 12*time.Second); raceErr == nil {
		c.commitWinner(res)
		return res, nil
	} else if raceErr != nil {
		lastErr = raceErr
	}

	if lastErr != nil {
		return TuneResult{}, fmt.Errorf("auto-tune failed (%v)", lastErr)
	}
	return TuneResult{}, errors.New("no working Edge IP / SNI path responded")
}

func (c *Client) commitWinner(res TuneResult) {
	c.SetDialOptions(res.Options)
	atomic.StoreInt64(&c.lastPingMs, res.Latency.Milliseconds())
	atomic.StoreInt32(&c.consecutiveFails, 0)
}

func (c *Client) probeOne(ctx context.Context, opts DialOptions, timeout time.Duration) (TuneResult, error) {
	lat, rt, err := c.probeWithOpts(ctx, opts, timeout)
	if err != nil {
		return TuneResult{}, err
	}
	return TuneResult{
		Options: opts,
		Mode:    opts.ModeLabel(),
		Latency: lat,
		Runtime: rt,
	}, nil
}

// isConfigError reports errors returned by Apps Script itself (meaning network
// connectivity succeeded, so scanning more Edge IPs won't help).
func isConfigError(err error) bool {
	if err == nil {
		return false
	}
	msg := strings.ToLower(err.Error())
	return strings.Contains(msg, "unauthorized") ||
		strings.Contains(msg, "server misconfigured") ||
		strings.Contains(msg, "clock_skew") ||
		strings.Contains(msg, "returned html")
}

// raceCandidates tests multiple DialOptions concurrently (up to 4 at once so
// Apps Script isn't flooded) and returns immediately on the first pong.
func (c *Client) raceCandidates(ctx context.Context, candidates []DialOptions, perAttemptTimeout time.Duration) (TuneResult, error) {
	raceCtx, cancelRace := context.WithCancel(ctx)
	defer cancelRace()

	winCh := make(chan TuneResult, 1)
	cfgErrCh := make(chan error, 1)
	sem := make(chan struct{}, 4)

	var errMu sync.Mutex
	var lastErr error
	var wg sync.WaitGroup

	for _, cand := range candidates {
		wg.Add(1)
		go func(opts DialOptions) {
			defer wg.Done()
			select {
			case sem <- struct{}{}:
				defer func() { <-sem }()
			case <-raceCtx.Done():
				return
			}
			res, err := c.probeOne(raceCtx, opts, perAttemptTimeout)
			if err == nil {
				select {
				case winCh <- res:
					cancelRace()
				default:
				}
				return
			}
			if isConfigError(err) {
				select {
				case cfgErrCh <- err:
					cancelRace()
				default:
				}
				return
			}
			errMu.Lock()
			lastErr = err
			errMu.Unlock()
		}(cand)
	}

	doneCh := make(chan struct{})
	go func() {
		wg.Wait()
		close(doneCh)
	}()

	select {
	case winner := <-winCh:
		return winner, nil
	case cfgErr := <-cfgErrCh:
		return TuneResult{}, cfgErr
	case <-doneCh:
		select {
		case winner := <-winCh:
			return winner, nil
		default:
			errMu.Lock()
			err := lastErr
			errMu.Unlock()
			return TuneResult{}, err
		}
	case <-ctx.Done():
		return TuneResult{}, ctx.Err()
	}
}
