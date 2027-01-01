package main

import (
	"context"
	"encoding/base64"
	"flag"
	"fmt"
	"log"
	"net"
	"net/http"
	"os"
	"os/exec"
	"os/signal"
	"strings"
	"sync/atomic"
	"syscall"
	"time"

	"github.com/nimbex/nimbex/internal/config"
	"github.com/nimbex/nimbex/internal/crypto"
	"github.com/nimbex/nimbex/internal/protocol"
	"github.com/nimbex/nimbex/internal/proxy"
	"github.com/nimbex/nimbex/internal/transport"
	"github.com/nimbex/nimbex/internal/tui"
)

var (
	version = "dev"
	commit  = "none"
	date    = "unknown"
)

func main() {
	transport.InitPlatformDNS()
	log.SetFlags(log.Ltime)

	// If launched with no arguments and nimbex.json exists, open the interactive TUI directly.
	if len(os.Args) < 2 {
		if _, err := os.Stat("nimbex.json"); err == nil {
			if err := cmdUp(nil); err != nil {
				fmt.Fprintf(os.Stderr, "error: %v\n", err)
				os.Exit(1)
			}
			return
		}
		printUsage()
		os.Exit(1)
	}

	cmd := os.Args[1]
	args := os.Args[2:]

	var err error
	switch cmd {
	case "init":
		err = cmdInit(args)
	case "up", "tui":
		err = cmdUp(args)
	case "fetch":
		err = cmdFetch(args)
	case "ping":
		err = cmdPing(args)
	case "scan":
		err = cmdScan(args)
	case "ca":
		err = cmdCA(args)
	case "version", "-v", "--version":
		edges := transport.EmbeddedEdges()
		fmt.Printf("nimbex %s (commit=%s, built=%s, embedded_snis=%d, embedded_ips=%d)\n",
			version, commit, date, len(edges.SNIs), len(edges.EdgeIPs))
	case "help", "-h", "--help":
		printUsage()
	default:
		fmt.Fprintf(os.Stderr, "unknown command: %s\n\n", cmd)
		printUsage()
		os.Exit(1)
	}

	if err != nil {
		fmt.Fprintf(os.Stderr, "error: %v\n", err)
		os.Exit(1)
	}
}

func printUsage() {
	fmt.Println(`Nimbex — Serverless Google Apps Script Tunnel (CLI + TUI)

Usage:
  nimbex <command> [flags]

Commands:
  init      Generate a new nimbex.json config with a random 256-bit secret
  up / tui  Start SOCKS5 (127.0.0.1:1080) + HTTP (127.0.0.1:8080) with Auto-SNI & TUI
  fetch     Fetch a single URL directly through Apps Script (zero CA required)
  ping      Test connectivity, latency, and auth against all configured endpoints
  scan      Scan built-in Google Edge IPs & SNIs for lowest TLS latency
  ca        Manage local Root CA ('ca', 'ca install', 'ca uninstall') for HTTPS/SOCKS5
  version   Print version, build metadata, and embedded Edge/SNI database info

Run 'nimbex <command> -h' for command-specific flags.`)
}

func cmdInit(args []string) error {
	fs := flag.NewFlagSet("init", flag.ExitOnError)
	outPath := fs.String("out", "nimbex.json", "Path to write the generated config file")
	endpoint := fs.String("endpoint", "", "Optional Apps Script Web App /exec URL")
	force := fs.Bool("force", false, "Overwrite existing config file")
	_ = fs.Parse(args)

	if !*force {
		if _, err := os.Stat(*outPath); err == nil {
			return fmt.Errorf("%s already exists (use --force to overwrite)", *outPath)
		}
	}

	secret, err := crypto.GenerateSecret()
	if err != nil {
		return err
	}
	cfg := config.Default(secret)
	if strings.TrimSpace(*endpoint) != "" {
		cfg.Endpoints = []string{strings.TrimSpace(*endpoint)}
	}
	if err := cfg.Save(*outPath); err != nil {
		return err
	}

	fmt.Printf("Created %s\n\n", *outPath)
	fmt.Println("Your 256-bit shared secret (paste into Apps Script -> Project Settings -> Script Properties -> NIMBEX_SECRET):")
	fmt.Printf("  %s\n\n", secret)
	fmt.Println("Next steps:")
	fmt.Println("  1. Deploy server/Code.gs as a Google Apps Script Web App (Execute as: Me, Access: Anyone).")
	fmt.Printf("  2. Put the deployed https://script.google.com/macros/s/.../exec URL into %s.\n", *outPath)
	fmt.Println("  3. Run once to trust HTTPS/SOCKS5 cert: nimbex ca install")
	fmt.Printf("  4. Run: nimbex up -c %s   (opens interactive TUI with Auto-SNI/Edge)\n", *outPath)
	return nil
}

func acquireTermuxWakeLock() func() {
	if os.Getenv("TERMUX_VERSION") == "" && !strings.Contains(os.Getenv("PREFIX"), "com.termux") {
		return func() {}
	}
	if _, err := exec.LookPath("termux-wake-lock"); err != nil {
		return func() {}
	}
	_ = exec.Command("termux-wake-lock").Run()
	return func() {
		if _, err := exec.LookPath("termux-wake-unlock"); err == nil {
			_ = exec.Command("termux-wake-unlock").Run()
		}
	}
}

func cmdUp(args []string) error {
	defer acquireTermuxWakeLock()()
	fs := flag.NewFlagSet("up", flag.ExitOnError)
	cfgPath := fs.String("c", "nimbex.json", "Path to config file")
	listen := fs.String("listen", "", "Override HTTP proxy listen address (e.g. 127.0.0.1:8080)")
	socks := fs.String("socks", "", "Override SOCKS5 proxy listen address (e.g. 127.0.0.1:1080, 'off' to disable)")
	edgeIP := fs.String("edge-ip", "", "Pin Google Edge IP for script.google.com")
	sni := fs.String("sni", "", "Override TLS SNI (e.g. www.google.com, fonts.googleapis.com)")
	tlsFrag := fs.Bool("tls-fragment", false, "Enable TLS ClientHello fragmentation")
	noAuto := fs.Bool("no-auto", false, "Disable automatic Edge IP / SNI / Fragment fallback")
	noMITM := fs.Bool("no-mitm", false, "Disable local CA HTTPS proxying")
	installCA := fs.Bool("install-ca", false, "Install local Root CA into OS trust store on startup")
	skipPing := fs.Bool("skip-ping", false, "Skip startup endpoint health check")
	noTUI := fs.Bool("no-tui", false, "Disable interactive TUI and print plain scrolling logs")
	verbose := fs.Bool("v", true, "Log proxied requests")
	_ = fs.Parse(args)

	cfg, err := config.Load(*cfgPath)
	if err != nil {
		return err
	}
	if *listen != "" {
		cfg.Listen = *listen
	}
	if *socks != "" {
		if strings.EqualFold(*socks, "off") || strings.EqualFold(*socks, "none") {
			cfg.SocksListen = ""
		} else {
			cfg.SocksListen = *socks
		}
	}
	if *edgeIP != "" {
		cfg.EdgeIP = *edgeIP
	}
	if *sni != "" {
		cfg.SNI = *sni
	}
	if *tlsFrag {
		cfg.TLSFragment = true
	}
	if *noAuto {
		cfg.AutoMode = false
	}
	if *noMITM {
		cfg.MITMHTTPS = false
	}

	client, err := buildClient(cfg)
	if err != nil {
		return err
	}
	client.SetAutoMode(cfg.AutoMode)

	var localCA *proxy.LocalCA
	caStatus := "Disabled (--no-mitm)"
	if cfg.MITMHTTPS {
		caDir, err := cfg.ResolveCADir()
		if err != nil {
			return err
		}
		localCA, err = proxy.LoadOrCreateCA(caDir)
		if err != nil {
			return fmt.Errorf("init local CA: %w", err)
		}
		caStatus = "Ready (" + localCA.CertPath + ")"
		if *installCA {
			if msg, err := proxy.InstallCA(localCA.CertPath); err != nil {
				caStatus = "Ready (install failed: " + err.Error() + ")"
			} else if strings.Contains(msg, "Exported CA") {
				caStatus = "Exported (nimbex-ca.crt)"
			} else {
				caStatus = "Installed in OS trust store"
			}
		}
	}

	srv := proxy.NewServer(client, localCA, cfg.MITMHTTPS, cfg.MaxBodyMB, *verbose)
	if len(cfg.BypassDirect) > 0 {
		srv.SetBypassPatterns(cfg.BypassDirect)
	}
	httpServer := &http.Server{
		Addr:              cfg.Listen,
		Handler:           srv,
		ReadHeaderTimeout: 15 * time.Second,
	}

	var socksLn net.Listener
	if cfg.SocksListen != "" {
		socksLn, err = net.Listen("tcp", cfg.SocksListen)
		if err != nil {
			return fmt.Errorf("listen socks5 %s: %w", cfg.SocksListen, err)
		}
	}

	useTUI := !*noTUI && tui.IsTerminal()
	runCtx, cancelRun := context.WithCancel(context.Background())
	defer cancelRun()

	var onlineFlag int32
	if *skipPing {
		atomic.StoreInt32(&onlineFlag, 1)
	}

	errCh := make(chan error, 2)
	if socksLn != nil {
		go func() {
			if err := srv.ServeSOCKS5(socksLn); err != nil {
				errCh <- err
			}
		}()
	}
	go func() {
		if err := httpServer.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			errCh <- err
		}
	}()

	sigCh := make(chan os.Signal, 1)
	signal.Notify(sigCh, syscall.SIGINT, syscall.SIGTERM)

	if useTUI {
		edges := transport.EmbeddedEdges()
		var dash *tui.Dashboard
		caStatusRef := caStatus
		caPath := ""
		if localCA != nil {
			caPath = localCA.CertPath
		}

		runAutoTune := func() {
			dash.AddLog("AUTO", "Running automatic Edge IP / SNI / Fragment tune...")
			ctx, cancel := context.WithTimeout(runCtx, 60*time.Second)
			defer cancel()
			res, err := client.AutoTune(ctx, func(m string) {
				dash.AddLog("AUTO", m)
			})
			if err != nil {
				atomic.StoreInt32(&onlineFlag, 0)
				dash.AddLog("ERR", "Auto-tune failed: "+err.Error())
				return
			}
			atomic.StoreInt32(&onlineFlag, 1)
			dash.AddLog("OK", fmt.Sprintf("Connected via %s (%s, %s)", res.Mode, res.Latency.Round(time.Millisecond), res.Runtime))
		}

		dash = tui.NewDashboard(tui.Actions{
			GetSnapshot: func() tui.Snapshot {
				st := srv.Stats()
				opts := client.GetDialOptions()
				return tui.Snapshot{
					Version:      version,
					Online:       atomic.LoadInt32(&onlineFlag) == 1,
					Tuning:       client.IsTuning(),
					Mode:         client.ActiveMode(),
					EdgeIP:       opts.EdgeIP,
					SNI:          opts.SNI,
					Fragment:     opts.TLSFragment,
					Endpoints:    client.EndpointCount(),
					PingLatency:  client.LastPingLatency(),
					SocksAddr:    cfg.SocksListen,
					HTTPAddr:     cfg.Listen,
					CAStatus:     caStatusRef,
					CAPath:       caPath,
					Requests:     st.Requests,
					CacheHits:    st.CacheHits,
					Errors:       st.Errors,
					BytesIn:      st.BytesIn,
					BytesOut:     st.BytesOut,
					DirectCount:  st.DirectCount,
					BatchSaved:   st.BatchSaved,
					BypassOn:     srv.BypassEnabled(),
					EmbeddedSNIs: edges.SNIs,
					EmbeddedIPs:  edges.EdgeIPs,
					Settings: tui.EditableSettings{
						Theme:           cfg.Theme,
						AutoMode:        cfg.AutoMode,
						TLSFragment:     opts.TLSFragment,
						FragmentBytes:   opts.FragmentBytes,
						FragmentDelayMs: opts.FragmentDelayMs,
						EdgeIP:          opts.EdgeIP,
						SNI:             opts.SNI,
						BypassOn:        srv.BypassEnabled(),
						BypassDomains:   srv.BypassPatterns(),
						TimeoutSec:      cfg.TimeoutSec,
						MaxBodyMB:       cfg.MaxBodyMB,
						SocksListen:     cfg.SocksListen,
						HTTPListen:      cfg.Listen,
						Endpoints:       append([]string(nil), cfg.Endpoints...),
					},
				}
			},
			ApplySettings: func(es tui.EditableSettings, saveToDisk bool) error {
				cfg.Theme = es.Theme
				cfg.AutoMode = es.AutoMode
				cfg.TLSFragment = es.TLSFragment
				cfg.FragmentBytes = es.FragmentBytes
				cfg.FragmentDelayMs = es.FragmentDelayMs
				cfg.EdgeIP = es.EdgeIP
				cfg.SNI = es.SNI
				cfg.BypassDirect = append([]string(nil), es.BypassDomains...)
				cfg.TimeoutSec = es.TimeoutSec
				cfg.MaxBodyMB = es.MaxBodyMB
				cfg.SocksListen = es.SocksListen
				cfg.Listen = es.HTTPListen
				if len(es.Endpoints) > 0 {
					cfg.Endpoints = append([]string(nil), es.Endpoints...)
					client.SetEndpoints(cfg.Endpoints)
				}
				client.SetAutoMode(cfg.AutoMode)
				client.SetTimeout(time.Duration(cfg.TimeoutSec) * time.Second)
				client.SetDialOptions(transport.DialOptions{
					EdgeIP:          cfg.EdgeIP,
					SNI:             cfg.SNI,
					TLSFragment:     cfg.TLSFragment,
					FragmentBytes:   cfg.FragmentBytes,
					FragmentDelayMs: cfg.FragmentDelayMs,
					DialTimeout:     12 * time.Second,
				})
				srv.SetBypassPatterns(cfg.BypassDirect)
				srv.SetBypassEnabled(es.BypassOn)
				if saveToDisk {
					return cfg.Save(*cfgPath)
				}
				return nil
			},
			OnAutoScan: runAutoTune,
			OnToggleFrag: func() {
				opts := client.GetDialOptions()
				opts.TLSFragment = !opts.TLSFragment
				client.SetDialOptions(opts)
				state := "OFF"
				if opts.TLSFragment {
					state = "ON"
				}
				dash.AddLog("INFO", "TLS ClientHello Fragmentation -> "+state)
			},
			OnPing: func() {
				dash.AddLog("INFO", "Pinging Apps Script endpoint(s)...")
				results := client.PingAll(runCtx)
				okCount := 0
				for _, r := range results {
					if r.Err != nil {
						dash.AddLog("ERR", fmt.Sprintf("Ping FAIL %s: %v", shortEndpoint(r.Endpoint), r.Err))
					} else {
						okCount++
						dash.AddLog("OK", fmt.Sprintf("Ping OK (%s, %s)", r.Latency.Round(time.Millisecond), r.Runtime))
					}
				}
				if okCount > 0 {
					atomic.StoreInt32(&onlineFlag, 1)
				} else {
					atomic.StoreInt32(&onlineFlag, 0)
				}
			},
			OnInstallCA: func() {
				if localCA == nil {
					dash.AddLog("INFO", "Local CA is disabled (--no-mitm)")
					return
				}
				if msg, err := proxy.InstallCA(localCA.CertPath); err != nil {
					dash.AddLog("ERR", "CA install failed: "+err.Error())
				} else if strings.Contains(msg, "Exported CA") {
					caStatusRef = "Exported (nimbex-ca.crt)"
					dash.AddLog("OK", msg)
				} else {
					caStatusRef = "Installed in OS trust store"
					dash.AddLog("OK", "Local Root CA installed! Restart browser/v2rayN if open.")
				}
			},
			OnToggleBypass: func() {
				on := srv.ToggleBypass()
				if on {
					dash.AddLog("INFO", "Direct bypass (.ir & LAN) -> ON")
				} else {
					dash.AddLog("INFO", "Direct bypass (.ir & LAN) -> OFF")
				}
			},
			OnClearCache: func() {
				srv.ClearCache()
				dash.AddLog("INFO", "Local static asset cache cleared.")
			},
			OnQuit: func() {
				cancelRun()
			},
		})

		srv.SetLogFunc(func(level, msg string) {
			dash.AddLog(level, msg)
		})
		client.SetLogFunc(func(msg string) {
			dash.AddLog("AUTO", msg)
		})

		go func() {
			select {
			case err := <-errCh:
				dash.AddLog("ERR", "Listener error: "+err.Error())
				cancelRun()
			case <-sigCh:
				cancelRun()
			case <-runCtx.Done():
			}
		}()

		if !*skipPing {
			go func() {
				if cfg.AutoMode {
					runAutoTune()
				} else {
					results := client.PingAll(runCtx)
					for _, r := range results {
						if r.Err == nil {
							atomic.StoreInt32(&onlineFlag, 1)
							dash.AddLog("OK", fmt.Sprintf("Endpoint OK (%s, %s)", r.Latency.Round(time.Millisecond), r.Runtime))
						} else {
							dash.AddLog("ERR", fmt.Sprintf("Endpoint FAIL: %v", r.Err))
						}
					}
				}
			}()
		}

		dash.Run(runCtx)
		if socksLn != nil {
			_ = socksLn.Close()
		}
		shutCtx, shutCancel := context.WithTimeout(context.Background(), 3*time.Second)
		defer shutCancel()
		return httpServer.Shutdown(shutCtx)
	}

	// Plain CLI mode (--no-tui or non-interactive stdout)
	if !*skipPing {
		if cfg.AutoMode {
			log.Println("Auto-tuning connection to Google Apps Script...")
			res, err := client.AutoTune(context.Background(), func(m string) { log.Printf("  [AUTO] %s", m) })
			if err != nil {
				log.Printf("WARNING: Auto-tune failed: %v", err)
			} else {
				log.Printf("  [OK]   Connected via %s (%s, %s)", res.Mode, res.Latency.Round(time.Millisecond), res.Runtime)
			}
		} else {
			log.Printf("Checking %d Apps Script endpoint(s)...", len(cfg.Endpoints))
			for _, r := range client.PingAll(context.Background()) {
				if r.Err != nil {
					log.Printf("  [FAIL] %s -> %v", shortEndpoint(r.Endpoint), r.Err)
				} else {
					log.Printf("  [OK]   %s (%s, %s)", shortEndpoint(r.Endpoint), r.Latency.Round(time.Millisecond), r.Runtime)
				}
			}
		}
	}

	log.Printf("Local CA: %s", caStatus)
	if cfg.SocksListen != "" {
		log.Printf("SOCKS5 proxy listening on socks5h://%s (HTTP & HTTPS)", cfg.SocksListen)
	}
	log.Printf("HTTP proxy listening on   http://%s (mode=%q)", cfg.Listen, client.ActiveMode())
	log.Printf("Zero-CA gateway:          http://%s/proxy?url=https://api.ipify.org", cfg.Listen)

	select {
	case err := <-errCh:
		if socksLn != nil {
			_ = socksLn.Close()
		}
		return err
	case sig := <-sigCh:
		log.Printf("Received %s, shutting down...", sig)
		if socksLn != nil {
			_ = socksLn.Close()
		}
		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		return httpServer.Shutdown(ctx)
	}
}

type headerList []string

func (h *headerList) String() string { return strings.Join(*h, ", ") }
func (h *headerList) Set(v string) error {
	*h = append(*h, v)
	return nil
}

func cmdFetch(args []string) error {
	fs := flag.NewFlagSet("fetch", flag.ExitOnError)
	cfgPath := fs.String("c", "nimbex.json", "Path to config file")
	method := fs.String("X", http.MethodGet, "HTTP method")
	body := fs.String("d", "", "Request body string")
	showHeaders := fs.Bool("i", false, "Print HTTP status and response headers")
	edgeIP := fs.String("edge-ip", "", "Override Google Edge IP")
	sni := fs.String("sni", "", "Override TLS SNI")
	tlsFrag := fs.Bool("tls-fragment", false, "Enable TLS ClientHello fragmentation")
	var hdrs headerList
	fs.Var(&hdrs, "H", "Extra request header (repeatable, e.g. 'Accept: application/json')")
	_ = fs.Parse(args)

	if fs.NArg() < 1 {
		return fmt.Errorf("usage: nimbex fetch [flags] <url>")
	}
	targetURL := fs.Arg(0)

	cfg, err := config.Load(*cfgPath)
	if err != nil {
		return err
	}
	if *edgeIP != "" {
		cfg.EdgeIP = *edgeIP
	}
	if *sni != "" {
		cfg.SNI = *sni
	}
	if *tlsFrag {
		cfg.TLSFragment = true
	}

	client, err := buildClient(cfg)
	if err != nil {
		return err
	}

	reqHeaders := make(map[string][]string)
	for _, raw := range hdrs {
		parts := strings.SplitN(raw, ":", 2)
		if len(parts) == 2 {
			k := strings.TrimSpace(parts[0])
			v := strings.TrimSpace(parts[1])
			reqHeaders[k] = append(reqHeaders[k], v)
		}
	}

	var bodyB64 string
	if *body != "" {
		bodyB64 = base64.StdEncoding.EncodeToString([]byte(*body))
	}

	resp, err := client.Do(context.Background(), &protocol.RelayRequest{
		Action:  "fetch",
		Method:  strings.ToUpper(*method),
		URL:     targetURL,
		Headers: reqHeaders,
		BodyB64: bodyB64,
		TS:      time.Now().Unix(),
	})
	if err != nil {
		return err
	}

	if *showHeaders {
		fmt.Printf("HTTP %d\n", resp.Status)
		for k, vals := range resp.Headers {
			for _, v := range vals {
				fmt.Printf("%s: %s\n", k, v)
			}
		}
		fmt.Println()
	}

	decoded, err := resp.DecodeBody()
	if err != nil {
		return fmt.Errorf("decode response body: %w", err)
	}
	_, err = os.Stdout.Write(decoded)
	return err
}

func cmdPing(args []string) error {
	fs := flag.NewFlagSet("ping", flag.ExitOnError)
	cfgPath := fs.String("c", "nimbex.json", "Path to config file")
	edgeIP := fs.String("edge-ip", "", "Override Google Edge IP")
	sni := fs.String("sni", "", "Override TLS SNI")
	tlsFrag := fs.Bool("tls-fragment", false, "Enable TLS ClientHello fragmentation")
	_ = fs.Parse(args)

	cfg, err := config.Load(*cfgPath)
	if err != nil {
		return err
	}
	if *edgeIP != "" {
		cfg.EdgeIP = *edgeIP
	}
	if *sni != "" {
		cfg.SNI = *sni
	}
	if *tlsFrag {
		cfg.TLSFragment = true
	}

	client, err := buildClient(cfg)
	if err != nil {
		return err
	}

	results := client.PingAll(context.Background())
	failed := 0
	for _, r := range results {
		if r.Err != nil {
			failed++
			fmt.Printf("FAIL  %-45s  %v\n", shortEndpoint(r.Endpoint), r.Err)
		} else {
			fmt.Printf("OK    %-45s  %6s  (%s)\n", shortEndpoint(r.Endpoint), r.Latency.Round(time.Millisecond), r.Runtime)
		}
	}
	if failed == len(results) {
		return fmt.Errorf("all endpoints failed")
	}
	return nil
}

func cmdScan(args []string) error {
	fs := flag.NewFlagSet("scan", flag.ExitOnError)
	sni := fs.String("sni", "script.google.com", "TLS SNI to probe (e.g. script.google.com, fonts.googleapis.com)")
	timeoutSec := fs.Int("timeout", 4, "Per-IP probe timeout in seconds")
	fragment := fs.Bool("fragment", false, "Test with TLS ClientHello fragmentation enabled")
	customIPs := fs.String("ips", "", "Comma-separated custom IPs to probe (optional)")
	listSNIs := fs.Bool("list-snis", false, "Print all built-in Google SNIs and exit")
	_ = fs.Parse(args)

	edges := transport.EmbeddedEdges()
	if *listSNIs {
		fmt.Printf("Built-in Google SNIs (%d, updated %s):\n", len(edges.SNIs), edges.UpdatedAt)
		for _, s := range edges.SNIs {
			fmt.Println(" ", s)
		}
		return nil
	}

	var ips []string
	if strings.TrimSpace(*customIPs) != "" {
		for _, part := range strings.Split(*customIPs, ",") {
			if ip := strings.TrimSpace(part); ip != "" {
				ips = append(ips, ip)
			}
		}
	}

	count := len(ips)
	if count == 0 {
		count = len(edges.EdgeIPs)
	}
	fmt.Printf("Scanning %d Google Edge IPs (sni=%s, fragment=%v, db=%s)...\n\n", count, *sni, *fragment, edges.UpdatedAt)
	results := transport.ScanEdgeIPs(context.Background(), ips, *sni, time.Duration(*timeoutSec)*time.Second, *fragment)

	fmt.Printf("%-18s %-8s %-10s %s\n", "IP", "STATUS", "LATENCY", "INFO")
	fmt.Println(strings.Repeat("-", 56))
	var bestIP string
	for _, r := range results {
		if r.Reachable {
			if bestIP == "" {
				bestIP = r.IP
			}
			fmt.Printf("%-18s %-8s %-10s %s\n", r.IP, "OK", r.Latency.Round(time.Millisecond), r.TLSVersion)
		} else {
			fmt.Printf("%-18s %-8s %-10s %s\n", r.IP, "FAIL", "-", r.Err)
		}
	}
	if bestIP != "" {
		fmt.Printf("\nFastest clean IP: %s\n", bestIP)
		fmt.Printf("Use with: nimbex up --edge-ip %s\n", bestIP)
	}
	return nil
}

func cmdCA(args []string) error {
	sub := ""
	if len(args) > 0 && !strings.HasPrefix(args[0], "-") {
		sub = strings.ToLower(args[0])
		args = args[1:]
	}

	fs := flag.NewFlagSet("ca", flag.ExitOnError)
	dir := fs.String("dir", "", "Directory to store/load Root CA (defaults to user config dir)")
	_ = fs.Parse(args)

	cfg := config.Default("")
	cfg.CADir = *dir
	caDir, err := cfg.ResolveCADir()
	if err != nil {
		return err
	}

	ca, err := proxy.LoadOrCreateCA(caDir)
	if err != nil {
		return err
	}

	switch sub {
	case "install":
		out, err := proxy.InstallCA(ca.CertPath)
		if err != nil {
			return err
		}
		fmt.Println("Installed Nimbex Local Proxy Root CA into your OS trust store.")
		if strings.TrimSpace(out) != "" {
			fmt.Println(strings.TrimSpace(out))
		}
		fmt.Println("\nRestart your browser / v2rayN, then test:")
		fmt.Println("  curl --socks5-hostname 127.0.0.1:1080 https://api.ipify.org")
		return nil
	case "uninstall":
		out, err := proxy.UninstallCA()
		if err != nil {
			return err
		}
		fmt.Println("Removed Nimbex Local Proxy Root CA from your OS trust store.")
		if strings.TrimSpace(out) != "" {
			fmt.Println(strings.TrimSpace(out))
		}
		return nil
	default:
		fmt.Printf("Root CA certificate: %s\n", ca.CertPath)
		fmt.Printf("Root CA private key: %s\n", ca.KeyPath)
		fmt.Println("\nInstall into OS trust store (fixes 'unknown certificate' in browsers & v2rayN):")
		fmt.Println("  nimbex ca install")
		return nil
	}
}

func buildClient(cfg *config.Config) (*transport.Client, error) {
	return transport.NewClient(
		cfg.Secret,
		cfg.Endpoints,
		time.Duration(cfg.TimeoutSec)*time.Second,
		cfg.MaxBodyMB,
		transport.DialOptions{
			EdgeIP:          cfg.EdgeIP,
			SNI:             cfg.SNI,
			TLSFragment:     cfg.TLSFragment,
			FragmentBytes:   cfg.FragmentBytes,
			FragmentDelayMs: cfg.FragmentDelayMs,
			DialTimeout:     12 * time.Second,
		},
	)
}

func shortEndpoint(u string) string {
	if len(u) <= 45 {
		return u
	}
	return u[:26] + "..." + u[len(u)-16:]
}
