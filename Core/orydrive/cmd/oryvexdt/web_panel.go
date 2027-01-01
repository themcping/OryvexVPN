package main

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"embed"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"io/fs"
	"log"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
	"time"

	"github.com/Muvixo/OryvexDriveTunnel/internal/oryvexdt"
)

//go:embed panel_assets
var panelAssetsFS embed.FS

const (
	panelCookieName        = "oryvexdt_panel_session"
	panelRedirectURI       = "http://127.0.0.1:1/"
	panelMaxLogs           = 250
	panelMaxBodyBytes      = 1 << 20 // 1 MiB
	panelSessionTTL        = 24 * time.Hour
	panelPendingOAuthLimit = 15 * time.Minute
)

var panelSecretRedactRe = regexp.MustCompile(`(?i)("?(?:refresh_token|client_secret|access_token|secret|password)"?\s*[:=]\s*"?)([^"\s,}]+)`)

type panelPendingOAuth struct {
	Client          oauthClientCredentials
	State           string
	Verifier        string
	RedirectURI     string
	EnableUDP       bool
	ConserveIdleUDP bool
	ClientRoute     string
	ExitProxy       string
	CreatedAt       time.Time
}

type panelLogBuffer struct {
	mu    sync.Mutex
	lines []string
}

func (b *panelLogBuffer) Add(line string) {
	clean := redactPanelLine(strings.TrimSpace(line))
	if clean == "" {
		return
	}
	b.mu.Lock()
	defer b.mu.Unlock()
	b.lines = append(b.lines, clean)
	if len(b.lines) > panelMaxLogs {
		b.lines = b.lines[len(b.lines)-panelMaxLogs:]
	}
}

func (b *panelLogBuffer) Lines() []string {
	b.mu.Lock()
	defer b.mu.Unlock()
	out := make([]string, len(b.lines))
	copy(out, b.lines)
	return out
}

func redactPanelLine(line string) string {
	return panelSecretRedactRe.ReplaceAllString(line, "${1}[REDACTED]")
}

type panelLogWriter struct {
	buf *panelLogBuffer
	dst io.Writer
}

func (w *panelLogWriter) Write(p []byte) (int, error) {
	for _, line := range strings.Split(string(p), "\n") {
		if trimmed := strings.TrimSpace(line); trimmed != "" {
			w.buf.Add(trimmed)
		}
	}
	if w.dst != nil {
		return w.dst.Write(p)
	}
	return len(p), nil
}

type webPanelServer struct {
	parentCtx  context.Context
	dataDir    string
	configPath string
	exitProxy  string
	password   string
	cookieKey  []byte
	logs       *panelLogBuffer

	mu           sync.Mutex
	exitRunning  bool
	exitStarted  time.Time
	exitCancel   context.CancelFunc
	exitDone     chan struct{}
	lastExitErr  string
	activeCfg    *oryvexdt.Config
	pendingOAuth *panelPendingOAuth
}

func newWebPanelServer(ctx context.Context, dataDir, configPath, exitProxy, password string) (*webPanelServer, error) {
	if err := os.MkdirAll(dataDir, 0700); err != nil {
		return nil, fmt.Errorf("create panel data dir: %w", err)
	}
	pass, generated, err := resolvePanelPassword(dataDir, password)
	if err != nil {
		return nil, err
	}
	key := make([]byte, 32)
	if _, err := rand.Read(key); err != nil {
		return nil, fmt.Errorf("generate session key: %w", err)
	}
	logs := &panelLogBuffer{}
	if generated {
		msg := fmt.Sprintf("Generated panel password (also saved to %s): %s", filepath.Join(dataDir, ".panel-password"), pass)
		fmt.Println("==================================================================")
		fmt.Println("  ORYVEX DRIVETUNNEL WEB PANEL PASSWORD")
		fmt.Println("  " + msg)
		fmt.Println("  Set ORYVEXDT_PANEL_PASSWORD env var to choose your own password.")
		fmt.Println("==================================================================")
		logs.Add("Panel initialized with auto-generated password (check container startup logs).")
	}
	if strings.TrimSpace(configPath) == "" {
		configPath = filepath.Join(dataDir, "exit.json")
	}
	s := &webPanelServer{
		parentCtx:  ctx,
		dataDir:    dataDir,
		configPath: configPath,
		exitProxy:  strings.TrimSpace(exitProxy),
		password:   pass,
		cookieKey:  key,
		logs:       logs,
	}
	if _, err := os.Stat(s.configPath); err == nil {
		if cfg, err := loadPanelExitConfig(s.configPath); err == nil {
			s.activeCfg = cfg
		}
	}
	return s, nil
}

func resolvePanelPassword(dataDir, explicit string) (string, bool, error) {
	if p := strings.TrimSpace(explicit); p != "" {
		return p, false, nil
	}
	if p := strings.TrimSpace(os.Getenv("ORYVEXDT_PANEL_PASSWORD")); p != "" {
		return p, false, nil
	}
	passFile := filepath.Join(dataDir, ".panel-password")
	if raw, err := os.ReadFile(passFile); err == nil {
		if saved := strings.TrimSpace(string(raw)); saved != "" {
			return saved, false, nil
		}
	}
	buf := make([]byte, 18)
	if _, err := rand.Read(buf); err != nil {
		return "", false, err
	}
	generated := base64.RawURLEncoding.EncodeToString(buf)
	_ = os.WriteFile(passFile, []byte(generated+"\n"), 0600)
	return generated, true, nil
}

func loadPanelExitConfig(path string) (*oryvexdt.Config, error) {
	cfg, err := oryvexdt.LoadConfig(path)
	if err != nil {
		return nil, err
	}
	return cfg, nil
}

func isDirWritable(dir string) bool {
	info, err := os.Stat(dir)
	if err != nil || !info.IsDir() {
		return false
	}
	probe := filepath.Join(dir, ".write-probe")
	f, err := os.OpenFile(probe, os.O_WRONLY|os.O_CREATE|os.O_TRUNC, 0600)
	if err != nil {
		return false
	}
	_ = f.Close()
	_ = os.Remove(probe)
	return true
}

func webPanelCommand(ctx context.Context, args []string) error {
	defaultListen := "0.0.0.0:8080"
	if port := strings.TrimSpace(os.Getenv("PORT")); port != "" {
		defaultListen = "0.0.0.0:" + port
	}
	defaultDataDir := strings.TrimSpace(os.Getenv("ORYVEXDT_DATA_DIR"))
	if defaultDataDir == "" {
		if isDirWritable("/data") {
			defaultDataDir = "/data"
		} else {
			defaultDataDir = filepath.Join(os.TempDir(), "oryvexdt-panel-data")
		}
	}
	fs := flag.NewFlagSet("web-panel", flag.ContinueOnError)
	listen := fs.String("listen", defaultListen, "HTTP listen address (default 0.0.0.0:$PORT or 0.0.0.0:8080)")
	dataDir := fs.String("data-dir", defaultDataDir, "directory for persisted exit.json and client profiles")
	configPath := fs.String("config", strings.TrimSpace(os.Getenv("ORYVEXDT_CONFIG")), "optional initial exit.json path")
	exitProxy := fs.String("exit-proxy", strings.TrimSpace(os.Getenv("ORYVEXDT_EXIT_PROXY")), "optional outbound proxy for exit traffic")
	password := fs.String("password", "", "panel login password (or ORYVEXDT_PANEL_PASSWORD env var)")
	if err := fs.Parse(args); err != nil {
		return err
	}

	srv, err := newWebPanelServer(ctx, *dataDir, *configPath, *exitProxy, *password)
	if err != nil {
		return err
	}

	log.SetOutput(&panelLogWriter{buf: srv.logs, dst: os.Stderr})

	// Auto-start exit if a valid exit config already exists
	if srv.hasConfig() {
		if err := srv.startExit(); err != nil {
			srv.logs.Add("Auto-start exit failed: " + err.Error())
		}
	} else {
		srv.logs.Add("No exit config found yet. Open the Web Panel to complete setup.")
	}

	httpServer := &http.Server{
		Addr:              *listen,
		Handler:           srv.handler(),
		ReadHeaderTimeout: 10 * time.Second,
	}

	ln, err := net.Listen("tcp", *listen)
	if err != nil {
		return fmt.Errorf("listen %s: %w", *listen, err)
	}
	srv.logs.Add(fmt.Sprintf("Oryvex DriveTunnel Web Panel listening on http://%s (data=%s)", ln.Addr().String(), srv.dataDir))
	fmt.Printf("Oryvex DriveTunnel Web Panel listening on http://%s\n", ln.Addr().String())

	errCh := make(chan error, 1)
	go func() {
		if err := httpServer.Serve(ln); err != nil && !errors.Is(err, http.ErrServerClosed) {
			errCh <- err
		}
		close(errCh)
	}()

	select {
	case <-ctx.Done():
		srv.stopExit()
		shutCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		_ = httpServer.Shutdown(shutCtx)
		return nil
	case err := <-errCh:
		srv.stopExit()
		return err
	}
}

func (s *webPanelServer) hasConfig() bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.activeCfg != nil {
		return true
	}
	info, err := os.Stat(s.configPath)
	return err == nil && info.Size() > 0
}

func (s *webPanelServer) startExit() error {
	s.mu.Lock()
	if s.exitRunning {
		s.mu.Unlock()
		return nil
	}
	cfgPath := s.configPath
	overrideProxy := s.exitProxy
	s.mu.Unlock()

	cfg, drive, err := load(cfgPath)
	if err != nil {
		s.mu.Lock()
		s.lastExitErr = err.Error()
		s.mu.Unlock()
		return err
	}
	if overrideProxy != "" {
		cfg.Tunnel.ExitProxy = overrideProxy
	}
	tunnel, err := oryvexdt.NewTunnel(drive, cfg)
	if err != nil {
		s.mu.Lock()
		s.lastExitErr = err.Error()
		s.mu.Unlock()
		return err
	}

	exitCtx, cancel := context.WithCancel(s.parentCtx)
	done := make(chan struct{})

	s.mu.Lock()
	s.activeCfg = cfg
	s.exitRunning = true
	s.exitStarted = time.Now()
	s.exitCancel = cancel
	s.exitDone = done
	s.lastExitErr = ""
	s.mu.Unlock()

	s.logs.Add(fmt.Sprintf("Starting exit session=%s transport=%s udp=%v", oryvexdt.SessionString(tunnel.SessionID), cfg.Tunnel.Transport, tunnel.UDPPreviewSnapshot() != nil))

	go func() {
		defer close(done)
		startMailboxJanitor(exitCtx, drive, tunnel.UDPPreviewSnapshot() != nil)
		err := tunnel.ServeExit(exitCtx)
		s.mu.Lock()
		s.exitRunning = false
		s.exitCancel = nil
		if err != nil && !errors.Is(err, context.Canceled) {
			s.lastExitErr = err.Error()
			s.logs.Add("Exit stopped with error: " + err.Error())
		} else {
			s.logs.Add("Exit stopped cleanly.")
		}
		s.mu.Unlock()
	}()
	return nil
}

func (s *webPanelServer) stopExit() {
	s.mu.Lock()
	cancel := s.exitCancel
	done := s.exitDone
	s.mu.Unlock()
	if cancel != nil {
		cancel()
	}
	if done != nil {
		select {
		case <-done:
		case <-time.After(5 * time.Second):
		}
	}
}

func (s *webPanelServer) signSession(exp time.Time) string {
	payload := fmt.Sprintf("%d", exp.Unix())
	mac := hmac.New(sha256.New, s.cookieKey)
	mac.Write([]byte(payload))
	sig := hex.EncodeToString(mac.Sum(nil))
	return payload + "." + sig
}

func (s *webPanelServer) verifySession(token string) bool {
	parts := strings.Split(token, ".")
	if len(parts) != 2 {
		return false
	}
	var expUnix int64
	if _, err := fmt.Sscanf(parts[0], "%d", &expUnix); err != nil {
		return false
	}
	if time.Now().Unix() > expUnix {
		return false
	}
	mac := hmac.New(sha256.New, s.cookieKey)
	mac.Write([]byte(parts[0]))
	expected := hex.EncodeToString(mac.Sum(nil))
	return subtle.ConstantTimeCompare([]byte(parts[1]), []byte(expected)) == 1
}

func (s *webPanelServer) isAuthenticated(r *http.Request) bool {
	c, err := r.Cookie(panelCookieName)
	if err != nil {
		return false
	}
	return s.verifySession(c.Value)
}

func (s *webPanelServer) requireAuth(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if !s.isAuthenticated(r) {
			writePanelJSON(w, http.StatusUnauthorized, map[string]any{"error": "authentication required"})
			return
		}
		next(w, r)
	}
}

func (s *webPanelServer) handler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("/", s.handleIndex)
	mux.HandleFunc("/assets/", s.handleAssets)
	mux.HandleFunc("/healthz", s.handleHealth)
	mux.HandleFunc("/api/login", s.handleLogin)
	mux.HandleFunc("/api/logout", s.handleLogout)
	mux.HandleFunc("/api/status", s.requireAuth(s.handleStatus))
	mux.HandleFunc("/api/logs", s.requireAuth(s.handleLogs))
	mux.HandleFunc("/api/oauth/start", s.requireAuth(s.handleOAuthStart))
	mux.HandleFunc("/api/oauth/complete", s.requireAuth(s.handleOAuthComplete))
	mux.HandleFunc("/api/config/import", s.requireAuth(s.handleConfigImport))
	mux.HandleFunc("/api/exit/start", s.requireAuth(s.handleExitStart))
	mux.HandleFunc("/api/exit/stop", s.requireAuth(s.handleExitStop))
	mux.HandleFunc("/api/exit/restart", s.requireAuth(s.handleExitRestart))
	mux.HandleFunc("/api/download/client.oryvexdt", s.requireAuth(s.handleDownloadClientText))
	mux.HandleFunc("/api/download/client.json", s.requireAuth(s.handleDownloadClientJSON))
	return mux
}

func writePanelJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}

func (s *webPanelServer) handleHealth(w http.ResponseWriter, r *http.Request) {
	s.mu.Lock()
	running := s.exitRunning
	configured := s.activeCfg != nil
	s.mu.Unlock()
	writePanelJSON(w, http.StatusOK, map[string]any{
		"status":       "ok",
		"version":      version,
		"configured":   configured,
		"exit_running": running,
	})
}

func (s *webPanelServer) handleLogin(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writePanelJSON(w, http.StatusMethodNotAllowed, map[string]any{"error": "POST required"})
		return
	}
	var req struct {
		Password string `json:"password"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, panelMaxBodyBytes)).Decode(&req); err != nil {
		writePanelJSON(w, http.StatusBadRequest, map[string]any{"error": "invalid request body"})
		return
	}
	if subtle.ConstantTimeCompare([]byte(req.Password), []byte(s.password)) != 1 {
		writePanelJSON(w, http.StatusUnauthorized, map[string]any{"error": "invalid password"})
		return
	}
	exp := time.Now().Add(panelSessionTTL)
	http.SetCookie(w, &http.Cookie{
		Name:     panelCookieName,
		Value:    s.signSession(exp),
		Path:     "/",
		Expires:  exp,
		HttpOnly: true,
		SameSite: http.SameSiteStrictMode,
		Secure:   r.TLS != nil || strings.EqualFold(r.Header.Get("X-Forwarded-Proto"), "https"),
	})
	writePanelJSON(w, http.StatusOK, map[string]any{"ok": true})
}

func (s *webPanelServer) handleLogout(w http.ResponseWriter, r *http.Request) {
	http.SetCookie(w, &http.Cookie{
		Name:     panelCookieName,
		Value:    "",
		Path:     "/",
		MaxAge:   -1,
		HttpOnly: true,
		SameSite: http.SameSiteStrictMode,
	})
	writePanelJSON(w, http.StatusOK, map[string]any{"ok": true})
}

func (s *webPanelServer) ensureClientProfile(dataDir string, cfg *oryvexdt.Config) (string, []byte) {
	txtPath := filepath.Join(dataDir, "client.oryvexdt")
	jsonPath := filepath.Join(dataDir, "client.json")
	if rawTxt, err := os.ReadFile(txtPath); err == nil && len(bytes.TrimSpace(rawTxt)) > 0 {
		rawJSON, _ := os.ReadFile(jsonPath)
		return strings.TrimSpace(string(rawTxt)), rawJSON
	}
	if cfg == nil {
		return "", nil
	}
	clientCfg := *cfg
	clientCfg.Route = oryvexdt.RouteConfig{Mode: "google_front_pinned", TimeoutSeconds: 240}
	clientCfg.Tunnel.ExitProxy = ""
	if strings.TrimSpace(clientCfg.Tunnel.Listen) == "" {
		clientCfg.Tunnel.Listen = "127.0.0.1:18080"
	}
	rawJSON, err := json.MarshalIndent(clientCfg, "", "  ")
	if err != nil {
		return "", nil
	}
	rawJSON = append(rawJSON, '\n')
	txt, err := oryvexdt.EncodeConfigText(&clientCfg)
	if err != nil {
		return "", rawJSON
	}
	_ = os.WriteFile(jsonPath, rawJSON, 0600)
	_ = os.WriteFile(txtPath, []byte(txt+"\n"), 0600)
	return strings.TrimSpace(txt), rawJSON
}

func (s *webPanelServer) handleStatus(w http.ResponseWriter, r *http.Request) {
	s.mu.Lock()
	running := s.exitRunning
	started := s.exitStarted
	lastErr := s.lastExitErr
	cfg := s.activeCfg
	cfgPath := s.configPath
	dataDir := s.dataDir
	s.mu.Unlock()

	uptime := ""
	if running && !started.IsZero() {
		uptime = time.Since(started).Round(time.Second).String()
	}

	var sessionID, folderID, transport, exitProxy string
	var udpEnabled, ipv6Enabled bool
	if cfg != nil {
		sessionID = cfg.SessionID
		folderID = cfg.Drive.FolderID
		transport = cfg.Tunnel.Transport
		exitProxy = oryvexdt.OutboundProxyMode(cfg.Tunnel.ExitProxy)
		udpEnabled = cfg.Tunnel.UDPPreviewSharedUDP
		ipv6Enabled = cfg.Tunnel.UDPPreviewIPv6
	}

	clientText, _ := s.ensureClientProfile(dataDir, cfg)
	exitB64 := ""
	if raw, err := os.ReadFile(cfgPath); err == nil && len(raw) > 0 {
		exitB64 = base64.StdEncoding.EncodeToString(raw)
	}

	writePanelJSON(w, http.StatusOK, map[string]any{
		"version":         version,
		"configured":      cfg != nil,
		"exit_running":    running,
		"uptime":          uptime,
		"last_error":      lastErr,
		"session_id":      sessionID,
		"drive_folder_id": folderID,
		"transport":       transport,
		"udp_enabled":     udpEnabled,
		"ipv6_enabled":    ipv6Enabled,
		"exit_proxy":      exitProxy,
		"has_client_text": clientText != "",
		"client_oryvexdt": clientText,
		"exit_b64":        exitB64,
	})
}

func (s *webPanelServer) handleLogs(w http.ResponseWriter, r *http.Request) {
	writePanelJSON(w, http.StatusOK, map[string]any{"lines": s.logs.Lines()})
}

func (s *webPanelServer) handleOAuthStart(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writePanelJSON(w, http.StatusMethodNotAllowed, map[string]any{"error": "POST required"})
		return
	}
	var req struct {
		ClientID        string `json:"client_id"`
		ClientSecret    string `json:"client_secret"`
		OAuthJSON       string `json:"oauth_json"`
		EnableUDP       bool   `json:"enable_udp"`
		ConserveIdleUDP bool   `json:"conserve_idle_udp"`
		ClientRoute     string `json:"client_route"`
		ExitProxy       string `json:"exit_proxy"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, panelMaxBodyBytes)).Decode(&req); err != nil {
		writePanelJSON(w, http.StatusBadRequest, map[string]any{"error": "invalid JSON request"})
		return
	}

	clientID := strings.TrimSpace(req.ClientID)
	clientSecret := strings.TrimSpace(req.ClientSecret)
	if rawJSON := strings.TrimSpace(req.OAuthJSON); rawJSON != "" && (clientID == "" || clientSecret == "") {
		extractedID, extractedSecret, err := extractOAuthClientFromJSON([]byte(rawJSON))
		if err != nil {
			writePanelJSON(w, http.StatusBadRequest, map[string]any{"error": err.Error()})
			return
		}
		if clientID == "" {
			clientID = extractedID
		}
		if clientSecret == "" {
			clientSecret = extractedSecret
		}
	}
	if clientID == "" || clientSecret == "" {
		writePanelJSON(w, http.StatusBadRequest, map[string]any{"error": "Google OAuth Client ID and Client Secret are required"})
		return
	}

	clientRoute := strings.TrimSpace(req.ClientRoute)
	switch clientRoute {
	case "direct", "real_pinned", "google_front", "google_front_pinned", "google_front_h1", "google_front_h1_pinned", "google_front_h3_pinned":
	case "google-front", "":
		clientRoute = "google_front_pinned"
	default:
		clientRoute = "google_front_pinned"
	}

	state, err := randomOAuthToken(24)
	if err != nil {
		writePanelJSON(w, http.StatusInternalServerError, map[string]any{"error": err.Error()})
		return
	}
	verifier, err := randomOAuthToken(64)
	if err != nil {
		writePanelJSON(w, http.StatusInternalServerError, map[string]any{"error": err.Error()})
		return
	}

	scopes := normalizeOAuthScopes("")
	authURL := desktopOAuthURL(clientID, scopes, panelRedirectURI, state, verifier)

	s.mu.Lock()
	s.pendingOAuth = &panelPendingOAuth{
		Client: oauthClientCredentials{
			ClientID:     clientID,
			ClientSecret: clientSecret,
			Flow:         "desktop",
		},
		State:           state,
		Verifier:        verifier,
		RedirectURI:     panelRedirectURI,
		EnableUDP:       req.EnableUDP,
		ConserveIdleUDP: req.ConserveIdleUDP,
		ClientRoute:     clientRoute,
		ExitProxy:       strings.TrimSpace(req.ExitProxy),
		CreatedAt:       time.Now(),
	}
	s.mu.Unlock()

	writePanelJSON(w, http.StatusOK, map[string]any{
		"auth_url":     authURL,
		"redirect_uri": panelRedirectURI,
	})
}

func extractOAuthClientFromJSON(data []byte) (string, string, error) {
	var doc struct {
		Installed *struct {
			ClientID     string `json:"client_id"`
			ClientSecret string `json:"client_secret"`
		} `json:"installed"`
		Web *struct {
			ClientID     string `json:"client_id"`
			ClientSecret string `json:"client_secret"`
		} `json:"web"`
		ClientID     string `json:"client_id"`
		ClientSecret string `json:"client_secret"`
	}
	if err := json.Unmarshal(data, &doc); err != nil {
		return "", "", fmt.Errorf("invalid oauth-client.json: %w", err)
	}
	if doc.Installed != nil && doc.Installed.ClientID != "" {
		return strings.TrimSpace(doc.Installed.ClientID), strings.TrimSpace(doc.Installed.ClientSecret), nil
	}
	if doc.Web != nil && doc.Web.ClientID != "" {
		return strings.TrimSpace(doc.Web.ClientID), strings.TrimSpace(doc.Web.ClientSecret), nil
	}
	if doc.ClientID != "" {
		return strings.TrimSpace(doc.ClientID), strings.TrimSpace(doc.ClientSecret), nil
	}
	return "", "", errors.New("oauth-client.json does not contain client_id / client_secret")
}

func (s *webPanelServer) handleOAuthComplete(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writePanelJSON(w, http.StatusMethodNotAllowed, map[string]any{"error": "POST required"})
		return
	}
	var req struct {
		RedirectInput string `json:"redirect_input"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, panelMaxBodyBytes)).Decode(&req); err != nil {
		writePanelJSON(w, http.StatusBadRequest, map[string]any{"error": "invalid request body"})
		return
	}

	s.mu.Lock()
	pending := s.pendingOAuth
	s.mu.Unlock()
	if pending == nil || time.Since(pending.CreatedAt) > panelPendingOAuthLimit {
		writePanelJSON(w, http.StatusBadRequest, map[string]any{"error": "OAuth session expired; click Generate Google Login Link again"})
		return
	}

	code, err := parseOAuthRedirectInput(req.RedirectInput, pending.State)
	if err != nil {
		writePanelJSON(w, http.StatusBadRequest, map[string]any{"error": err.Error()})
		return
	}

	setupCtx, cancel := context.WithTimeout(r.Context(), 90*time.Second)
	defer cancel()

	creds, err := exchangeDesktopOAuthCode(setupCtx, pending.Client, code, pending.Verifier, pending.RedirectURI)
	if err != nil {
		writePanelJSON(w, http.StatusBadRequest, map[string]any{"error": "Google token exchange failed: " + err.Error()})
		return
	}
	auth := creds.AuthConfig()

	secret, err := oryvexdt.RandomSecret()
	if err != nil {
		writePanelJSON(w, http.StatusInternalServerError, map[string]any{"error": err.Error()})
		return
	}
	session, err := oryvexdt.NewSessionID()
	if err != nil {
		writePanelJSON(w, http.StatusInternalServerError, map[string]any{"error": err.Error()})
		return
	}
	sessionID := oryvexdt.SessionString(session)

	exitGoogleRoute := oryvexdt.RouteConfig{Mode: "direct", TimeoutSeconds: 240}
	clientTunnel := setupTunnelConfig("127.0.0.1:18080", 0, 0, 0, 0)
	exitTunnel := setupTunnelConfig("127.0.0.1:18080", 0, 0, 0, 0)
	if pending.ExitProxy != "" {
		exitTunnel.ExitProxy = pending.ExitProxy
	} else if s.exitProxy != "" {
		exitTunnel.ExitProxy = s.exitProxy
	}

	clientCfg := oryvexdt.Config{
		Secret:    secret,
		SessionID: sessionID,
		Auth:      auth,
		Route:     oryvexdt.RouteConfig{Mode: pending.ClientRoute, TimeoutSeconds: 240},
		Tunnel:    clientTunnel,
	}
	exitCfg := oryvexdt.Config{
		Secret:    secret,
		SessionID: sessionID,
		Auth:      auth,
		Route:     exitGoogleRoute,
		Tunnel:    exitTunnel,
	}

	enableUDP := pending.EnableUDP
	if enableUDP {
		if err := oryvexdt.ProbeExitDNS(setupCtx, exitTunnel.ExitProxy); err != nil {
			s.logs.Add("UDP exit DNS probe unavailable in this environment; falling back to TCP-only kit.")
			enableUDP = false
		}
	}
	if enableUDP {
		ipv6 := oryvexdt.ProbeExitIPv6(setupCtx, exitTunnel.ExitProxy)
		configureSetupUDP(&clientCfg.Tunnel, ipv6)
		configureSetupUDP(&exitCfg.Tunnel, ipv6)
	}

	var baseDrive oryvexdt.DriveConfig
	var folderID string
	if enableUDP {
		baseDrive, folderID, err = createVisibleDriveMailbox(setupCtx, auth, exitGoogleRoute, "oryvexdt-mailbox-"+sessionID, sessionID, "")
	} else {
		baseDrive, folderID, err = setupDriveMailbox(setupCtx, auth, exitGoogleRoute, sessionID, "")
	}
	if err != nil {
		writePanelJSON(w, http.StatusBadRequest, map[string]any{"error": "Drive mailbox creation failed: " + err.Error()})
		return
	}

	discovery := kitDiscoveryOptions{
		groupDrivePolls: true,
		conserveIdleUDP: pending.ConserveIdleUDP,
	}
	configureKitDiscovery(baseDrive, &clientCfg, &exitCfg, discovery)

	s.stopExit()

	clientPath := filepath.Join(s.dataDir, "client.json")
	clientTextPath := filepath.Join(s.dataDir, "client.oryvexdt")
	if err := writeJSONFile(clientPath, clientCfg); err != nil {
		writePanelJSON(w, http.StatusInternalServerError, map[string]any{"error": err.Error()})
		return
	}
	if err := writeJSONFile(s.configPath, exitCfg); err != nil {
		writePanelJSON(w, http.StatusInternalServerError, map[string]any{"error": err.Error()})
		return
	}
	clientText, err := oryvexdt.EncodeConfigText(&clientCfg)
	if err != nil {
		writePanelJSON(w, http.StatusInternalServerError, map[string]any{"error": err.Error()})
		return
	}
	if err := writeTextFile(clientTextPath, clientText+"\n"); err != nil {
		writePanelJSON(w, http.StatusInternalServerError, map[string]any{"error": err.Error()})
		return
	}

	s.mu.Lock()
	s.pendingOAuth = nil
	s.mu.Unlock()

	if err := s.startExit(); err != nil {
		writePanelJSON(w, http.StatusInternalServerError, map[string]any{"error": "Kit created, but starting exit failed: " + err.Error()})
		return
	}

	exitRaw, _ := os.ReadFile(s.configPath)
	writePanelJSON(w, http.StatusOK, map[string]any{
		"ok":              true,
		"session_id":      sessionID,
		"drive_folder_id": folderID,
		"udp_enabled":     enableUDP,
		"client_oryvexdt": clientText,
		"exit_b64":        base64.StdEncoding.EncodeToString(exitRaw),
	})
}

func (s *webPanelServer) handleConfigImport(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writePanelJSON(w, http.StatusMethodNotAllowed, map[string]any{"error": "POST required"})
		return
	}
	var req struct {
		Payload   string `json:"payload"`
		ExitProxy string `json:"exit_proxy"`
		AutoStart bool   `json:"auto_start"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, panelMaxBodyBytes)).Decode(&req); err != nil {
		writePanelJSON(w, http.StatusBadRequest, map[string]any{"error": "invalid request body"})
		return
	}
	raw, err := decodeExitConfigPayload(req.Payload)
	if err != nil {
		writePanelJSON(w, http.StatusBadRequest, map[string]any{"error": err.Error()})
		return
	}
	var cfg oryvexdt.Config
	if err := json.Unmarshal(raw, &cfg); err != nil {
		writePanelJSON(w, http.StatusBadRequest, map[string]any{"error": "invalid exit.json format: " + err.Error()})
		return
	}
	if proxy := strings.TrimSpace(req.ExitProxy); proxy != "" {
		cfg.Tunnel.ExitProxy = proxy
	}
	cfg.ApplyDefaults()
	if err := cfg.Validate(); err != nil {
		writePanelJSON(w, http.StatusBadRequest, map[string]any{"error": "config validation failed: " + err.Error()})
		return
	}

	s.stopExit()
	if err := writeJSONFile(s.configPath, cfg); err != nil {
		writePanelJSON(w, http.StatusInternalServerError, map[string]any{"error": err.Error()})
		return
	}
	s.mu.Lock()
	s.activeCfg = &cfg
	s.mu.Unlock()
	s.logs.Add("Imported exit.json successfully (session=" + cfg.SessionID + ").")

	if req.AutoStart {
		if err := s.startExit(); err != nil {
			writePanelJSON(w, http.StatusInternalServerError, map[string]any{"error": "Config saved, but start failed: " + err.Error()})
			return
		}
	}

	savedRaw, _ := os.ReadFile(s.configPath)
	writePanelJSON(w, http.StatusOK, map[string]any{
		"ok":         true,
		"session_id": cfg.SessionID,
		"exit_b64":   base64.StdEncoding.EncodeToString(savedRaw),
	})
}

func decodeExitConfigPayload(input string) ([]byte, error) {
	trimmed := strings.TrimSpace(input)
	if trimmed == "" {
		return nil, errors.New("empty exit config payload")
	}
	if strings.HasPrefix(trimmed, "{") {
		return []byte(trimmed), nil
	}
	cleaned := strings.NewReplacer("\r", "", "\n", "", " ", "", "\t", "").Replace(trimmed)
	decoded, err := base64.StdEncoding.DecodeString(cleaned)
	if err != nil {
		decoded, err = base64.RawStdEncoding.DecodeString(cleaned)
		if err != nil {
			return nil, errors.New("payload must be valid exit.json or Base64-encoded exit.json")
		}
	}
	if !bytes.HasPrefix(bytes.TrimSpace(decoded), []byte("{")) {
		return nil, errors.New("decoded Base64 payload is not a JSON object")
	}
	return decoded, nil
}

func (s *webPanelServer) handleExitStart(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writePanelJSON(w, http.StatusMethodNotAllowed, map[string]any{"error": "POST required"})
		return
	}
	if err := s.startExit(); err != nil {
		writePanelJSON(w, http.StatusBadRequest, map[string]any{"error": err.Error()})
		return
	}
	writePanelJSON(w, http.StatusOK, map[string]any{"ok": true})
}

func (s *webPanelServer) handleExitStop(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writePanelJSON(w, http.StatusMethodNotAllowed, map[string]any{"error": "POST required"})
		return
	}
	s.stopExit()
	writePanelJSON(w, http.StatusOK, map[string]any{"ok": true})
}

func (s *webPanelServer) handleExitRestart(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writePanelJSON(w, http.StatusMethodNotAllowed, map[string]any{"error": "POST required"})
		return
	}
	s.stopExit()
	if err := s.startExit(); err != nil {
		writePanelJSON(w, http.StatusBadRequest, map[string]any{"error": err.Error()})
		return
	}
	writePanelJSON(w, http.StatusOK, map[string]any{"ok": true})
}

func (s *webPanelServer) handleDownloadClientText(w http.ResponseWriter, r *http.Request) {
	s.mu.Lock()
	cfg := s.activeCfg
	dataDir := s.dataDir
	s.mu.Unlock()
	txt, _ := s.ensureClientProfile(dataDir, cfg)
	if txt == "" {
		writePanelJSON(w, http.StatusNotFound, map[string]any{"error": "client.oryvexdt not generated on this panel"})
		return
	}
	data := []byte(txt + "\n")
	w.Header().Set("Content-Type", "text/plain; charset=utf-8")
	w.Header().Set("Content-Disposition", `attachment; filename="client.oryvexdt"`)
	w.Header().Set("Cache-Control", "no-store")
	_, _ = w.Write(data)
}

func (s *webPanelServer) handleDownloadClientJSON(w http.ResponseWriter, r *http.Request) {
	s.mu.Lock()
	cfg := s.activeCfg
	dataDir := s.dataDir
	s.mu.Unlock()
	_, data := s.ensureClientProfile(dataDir, cfg)
	if len(data) == 0 {
		writePanelJSON(w, http.StatusNotFound, map[string]any{"error": "client.json not generated on this panel"})
		return
	}
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Content-Disposition", `attachment; filename="client.json"`)
	w.Header().Set("Cache-Control", "no-store")
	_, _ = w.Write(data)
}

func (s *webPanelServer) handleAssets(w http.ResponseWriter, r *http.Request) {
	sub, err := fs.Sub(panelAssetsFS, "panel_assets")
	if err != nil {
		http.NotFound(w, r)
		return
	}
	switch strings.ToLower(filepath.Ext(r.URL.Path)) {
	case ".woff2":
		w.Header().Set("Content-Type", "font/woff2")
		w.Header().Set("Access-Control-Allow-Origin", "*")
	case ".woff":
		w.Header().Set("Content-Type", "font/woff")
		w.Header().Set("Access-Control-Allow-Origin", "*")
	case ".ttf":
		w.Header().Set("Content-Type", "font/ttf")
		w.Header().Set("Access-Control-Allow-Origin", "*")
	case ".png":
		w.Header().Set("Content-Type", "image/png")
	case ".svg":
		w.Header().Set("Content-Type", "image/svg+xml")
	}
	w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
	http.StripPrefix("/assets/", http.FileServer(http.FS(sub))).ServeHTTP(w, r)
}

func (s *webPanelServer) handleIndex(w http.ResponseWriter, r *http.Request) {
	if r.URL.Path != "/" {
		http.NotFound(w, r)
		return
	}
	data, err := panelAssetsFS.ReadFile("panel_assets/index.html")
	if err != nil {
		http.Error(w, "panel UI missing", http.StatusInternalServerError)
		return
	}
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	_, _ = w.Write(data)
}
