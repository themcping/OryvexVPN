// bridge-lantern runs Lantern's own client core (github.com/getlantern/radiance, GPL-3.0) as a
// local SOCKS/HTTP proxy for Bridge. It is built inside a radiance checkout with the novpn tag
// (see scripts/fetch-core.mjs), so radiance opens no TUN device and changes nothing on the
// computer: its only entry point is the local proxy.
//
// Usage:
//
//	bridge-lantern --port 18090 --data <dir> [--country DE] [--through 127.0.0.1:1080]
//	bridge-lantern --list --data <dir>
//
// Prints "ORYVEX-LANTERN PLACES <json>" once Lantern's servers are known (the countries on offer),
// then "ORYVEX-LANTERN READY <port>" once the tunnel is up. --list stops after the places. Without
// --country, or when no server of Lantern's is in that country, Lantern picks the server itself.
// --through dials Lantern's servers through that SOCKS5 proxy (one of Bridge's relays). Such a run
// keeps its files in <dir>-relay, copied from <dir> at each start and never copied back, so nothing
// it saves can change how Lantern runs without a relay (test 0.9.13 broke that once).
// Stops when stdin closes (Bridge quitting) or on Ctrl+C.
package main

import (
	"bytes"
	"context"
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"log/slog"
	"os"
	"os/signal"
	"path/filepath"
	"runtime"
	"sort"
	"strings"
	"time"

	"github.com/getlantern/radiance/backend"
	"github.com/getlantern/radiance/common/deviceid"
	"github.com/getlantern/radiance/common/env"
	"github.com/getlantern/radiance/servers"
)

type place struct {
	Code    string `json:"code"`
	Country string `json:"country,omitempty"`
	Name    string `json:"name"`
}

type mirrorServer struct {
	Tag         string `json:"tag"`
	Type        string `json:"type"`
	CountryCode string `json:"countryCode"`
	Country     string `json:"country"`
	City        string `json:"city,omitempty"`
}

func mirrorServers(list []*servers.Server) []mirrorServer {
	out := make([]mirrorServer, 0, len(list))
	for _, s := range list {
		code := strings.ToUpper(strings.TrimSpace(s.Location.CountryCode))
		if code == "" {
			continue
		}
		out = append(out, mirrorServer{
			Tag:         s.Tag,
			Type:        "lantern",
			CountryCode: code,
			Country:     s.Location.Country,
			City:        s.Location.City,
		})
	}
	sort.Slice(out, func(i, j int) bool {
		if out[i].CountryCode != out[j].CountryCode {
			return out[i].CountryCode < out[j].CountryCode
		}
		return out[i].Tag < out[j].Tag
	})
	return out
}

// lanternServers waits for Lantern's own servers, from its last saved list or a fresh one.
func lanternServers(ctx context.Context, be *backend.LocalBackend) []*servers.Server {
	for {
		var own []*servers.Server
		for _, s := range be.AllServers() {
			if s.IsLantern && s.Location.CountryCode != "" {
				own = append(own, s)
			}
		}
		if len(own) > 0 {
			return own
		}
		select {
		case <-ctx.Done():
			return nil
		case <-time.After(500 * time.Millisecond):
		}
	}
}

func places(list []*servers.Server) []place {
	seen := map[string]bool{}
	var out []place
	for _, s := range list {
		code := strings.ToUpper(s.Location.CountryCode)
		if seen[code] {
			continue
		}
		seen[code] = true
		name := s.Location.Country
		if s.Location.City != "" {
			name = s.Location.City
		}
		out = append(out, place{Code: code, Country: code, Name: name})
	}
	sort.Slice(out, func(i, j int) bool { return out[i].Code < out[j].Code })
	return out
}

// relaySeeds are the files a relayed run of Lantern starts from: its settings, its last config
// and server lists, and (off Windows, where radiance keeps it in the registry) its device id.
var relaySeeds = []string{"settings.json", "config.json", "servers.json", "servers-detours.json", filepath.Join(".lanternsecrets", ".deviceid")}

// relayData makes <own>-relay ready for a run through a relay and returns it: each seed is copied
// fresh from own, the folder Lantern uses without a relay, which this never writes to. A file that
// names Bridge's relay hook ("bridge-upstream"), on either side, is never used: with that in its
// saved servers Lantern can't connect.
func relayData(own string) string {
	dir := strings.TrimRight(own, `/\`) + "-relay"
	_ = os.MkdirAll(filepath.Join(dir, ".lanternsecrets"), 0o755)
	_ = os.Remove(filepath.Join(dir, "debug-box-options.json"))
	for _, name := range relaySeeds {
		dst := filepath.Join(dir, name)
		if b, err := os.ReadFile(dst); err == nil && bytes.Contains(b, []byte("bridge-upstream")) {
			_ = os.Remove(dst)
		}
		b, err := os.ReadFile(filepath.Join(own, name))
		if err != nil || bytes.Contains(b, []byte("bridge-upstream")) {
			continue
		}
		_ = os.WriteFile(dst, b, 0o600)
	}
	return dir
}

func main() {
	port := flag.Int("port", 18090, "local SOCKS/HTTP port")
	data := flag.String("data", "", "data folder (Lantern's settings and its device id)")
	country := flag.String("country", "", "two-letter country to leave from; empty lets Lantern pick")
	list := flag.Bool("list", false, "print the countries on offer and stop")
	iface := flag.String("iface", "", "Android: the phone's real network interface (sing-box may not look it up itself)")
	ifaceIndex := flag.Int("iface-index", 0, "Android: that interface's index")
	ifaceType := flag.String("iface-type", "wifi", "Android: wifi, cellular or ethernet")
	connectFor := flag.Duration("timeout", 3*time.Minute, "how long to wait for a first connection")
	through := flag.String("through", "", "host:port of a SOCKS5 proxy (a relay of Bridge's) to reach Lantern's servers through")
	flag.Parse()
	if *data == "" {
		fmt.Fprintln(os.Stderr, "--data is required")
		os.Exit(2)
	}
	ownData := *data
	if *through != "" {
		// Read by bridge_upstream.go inside radiance whenever it builds or adds servers.
		_ = os.Setenv("BRIDGE_UPSTREAM_SOCKS", *through)
		*data = relayData(ownData)
	}
	logs := filepath.Join(*data, "logs")
	_ = os.MkdirAll(logs, 0o755)

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt)
	defer stop()
	// In tunnel mode, OryvexVPN keeps stdin open; when it exits, so does this.
	// In --list mode (e.g. CI/Mirror sync), stdin is often /dev/null (immediate EOF), so do not cancel ctx.
	if !*list {
		go func() {
			_, _ = io.Copy(io.Discard, os.Stdin)
			stop()
		}()
	}

	// On a computer radiance keeps a device id of its own in the data folder. On Android it expects the
	// app to give one, and without it Lantern refuses every request ("request missing Device ID"), so
	// Bridge gives the same kind: one random id, made once and kept in the data folder.
	id := ""
	if runtime.GOOS == "android" {
		id = deviceid.Get(ownData)
	}
	be, err := backend.NewLocalBackend(ctx, backend.Options{
		DeviceID:          id,
		PlatformInterface: newPlatform(*iface, *ifaceIndex, *ifaceType),
		DataDir:  *data,
		LogDir:   logs,
		LogLevel: "info",
		Locale:   "en-US",
		EnvOverrides: map[string]string{
			string(env.SocksAddress): fmt.Sprintf("127.0.0.1:%d", *port),
		},
	})
	if err != nil {
		fmt.Fprintln(os.Stderr, "lantern could not start:", err)
		os.Exit(1)
	}
	defer be.Close()
	be.Start()

	cctx, cancel := context.WithTimeout(ctx, *connectFor)
	defer cancel()
	own := lanternServers(cctx, be)
	if found, err := json.Marshal(places(own)); err == nil && len(own) > 0 {
		fmt.Printf("ORYVEX-LANTERN PLACES %s\n", found)
	}
	if srvJson, err := json.Marshal(mirrorServers(own)); err == nil && len(own) > 0 {
		fmt.Printf("ORYVEX-LANTERN SERVERS %s\n", srvJson)
	}
	if *list {
		if len(own) == 0 {
			fmt.Fprintln(os.Stderr, "lantern could not get its servers")
			os.Exit(1)
		}
		return
	}

	want := strings.ToUpper(strings.TrimSpace(*country))
	if want == "AUTO" || want == "FASTEST" || want == "ANY" {
		want = ""
	}
	countryNames := map[string]string{
		"US": "UNITED STATES", "GB": "UNITED KINGDOM", "UK": "UNITED KINGDOM",
		"DE": "GERMANY", "NL": "NETHERLANDS", "FR": "FRANCE", "IT": "ITALY",
		"ES": "SPAIN", "SE": "SWEDEN", "CH": "SWITZERLAND", "AT": "AUSTRIA",
		"PL": "POLAND", "FI": "FINLAND", "NO": "NORWAY", "DK": "DENMARK",
		"BE": "BELGIUM", "IE": "IRELAND", "PT": "PORTUGAL", "RO": "ROMANIA",
		"CZ": "CZECH", "HU": "HUNGARY", "BG": "BULGARIA", "GR": "GREECE",
		"CA": "CANADA", "JP": "JAPAN", "SG": "SINGAPORE", "AU": "AUSTRALIA",
		"IN": "INDIA", "BR": "BRAZIL", "KR": "SOUTH KOREA", "HK": "HONG KONG",
		"TW": "TAIWAN", "TR": "TURKEY", "AE": "UNITED ARAB EMIRATES",
	}
	wantName := countryNames[want]
	var candidates []string
	if want != "" {
		seenTag := map[string]bool{}
		for _, s := range own {
			cc := strings.ToUpper(strings.TrimSpace(s.Location.CountryCode))
			cn := strings.ToUpper(strings.TrimSpace(s.Location.Country))
			tagUpper := strings.ToUpper(strings.TrimSpace(s.Tag))
			match := cc == want || cn == want || (wantName != "" && strings.Contains(cn, wantName)) ||
				strings.HasPrefix(tagUpper, want+"-") || strings.Contains(tagUpper, "-"+want+"-")
			if match && s.Tag != "" && !seenTag[s.Tag] {
				seenTag[s.Tag] = true
				candidates = append(candidates, s.Tag)
			}
		}
		if len(candidates) == 0 {
			availSet := map[string]bool{}
			var avail []string
			for _, s := range own {
				cc := strings.ToUpper(strings.TrimSpace(s.Location.CountryCode))
				if cc != "" && !availSet[cc] {
					availSet[cc] = true
					avail = append(avail, cc)
				}
			}
			fmt.Fprintf(os.Stderr, "lantern has no server in %s right now (available: %s)\n", want, strings.Join(avail, ", "))
			os.Exit(1)
		}
	}
	if want == "" {
		err = be.ConnectVPN(cctx, "")
	} else {
		// Try every available server in the manually selected country instead of giving up on the first one.
		var lastErr error
		perTry := 25 * time.Second
		if len(candidates) == 1 {
			perTry = *connectFor
		}
		for i, cand := range candidates {
			if cctx.Err() != nil {
				lastErr = cctx.Err()
				break
			}
			slog.Info("trying country server", "country", want, "index", i+1, "total", len(candidates), "tag", cand)
			attemptCtx, attemptCancel := context.WithTimeout(cctx, perTry)
			lastErr = be.ConnectVPN(attemptCtx, cand)
			attemptCancel()
			if lastErr == nil {
				err = nil
				break
			}
			slog.Warn("country server failed; trying next candidate", "country", want, "tag", cand, "error", lastErr)
			_ = be.DisconnectVPN()
			err = lastErr
		}
	}
	cancel()
	if err != nil {
		slog.Error("connect failed", "country", want, "tried", len(candidates), "error", err)
		fmt.Fprintln(os.Stderr, "lantern could not connect:", err)
		os.Exit(1)
	}
	fmt.Printf("ORYVEX-LANTERN READY %d\n", *port)
	// Lantern may give a free device a monthly allowance; Bridge shows it when there is one.
	go func() {
		qctx, done := context.WithTimeout(ctx, 30*time.Second)
		defer done()
		if info, err := be.DataCapInfo(qctx); err == nil {
			if b, err := json.Marshal(info); err == nil {
				fmt.Printf("ORYVEX-LANTERN CAP %s\n", b)
			}
		} else {
			slog.Warn("data cap unknown", "error", err)
		}
	}()
	<-ctx.Done()
	_ = be.DisconnectVPN()
}
