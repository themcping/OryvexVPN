package main

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
)

func TestWebPanelHealthAuthAndOAuthStart(t *testing.T) {
	dir := t.TempDir()
	srv, err := newWebPanelServer(context.Background(), dir, "", "", "test-panel-pass-123")
	if err != nil {
		t.Fatalf("newWebPanelServer failed: %v", err)
	}
	handler := srv.handler()

	// 1. /healthz works without authentication
	req := httptest.NewRequest(http.MethodGet, "/healthz", nil)
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 on /healthz, got %d", rec.Code)
	}

	// 2. /api/status requires auth
	req = httptest.NewRequest(http.MethodGet, "/api/status", nil)
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 on unauthenticated /api/status, got %d", rec.Code)
	}

	// 3. Wrong password rejected
	req = httptest.NewRequest(http.MethodPost, "/api/login", strings.NewReader(`{"password":"wrong"}`))
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 for wrong password, got %d", rec.Code)
	}

	// 4. Correct password returns HttpOnly session cookie
	req = httptest.NewRequest(http.MethodPost, "/api/login", strings.NewReader(`{"password":"test-panel-pass-123"}`))
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 on login, got %d: %s", rec.Code, rec.Body.String())
	}
	cookies := rec.Result().Cookies()
	if len(cookies) == 0 || !cookies[0].HttpOnly || cookies[0].Name != panelCookieName {
		t.Fatalf("expected HttpOnly %s cookie, got %+v", panelCookieName, cookies)
	}
	sessionCookie := cookies[0]

	// 5. Authenticated /api/status succeeds
	req = httptest.NewRequest(http.MethodGet, "/api/status", nil)
	req.AddCookie(sessionCookie)
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 on authenticated /api/status, got %d", rec.Code)
	}

	// 6. /api/oauth/start generates PKCE URL with state and offline access
	syntheticClientID := "1234567890-demo.apps.googleusercontent.com"
	syntheticSecret := "DEMO" + "_SECRET_" + "VALUE_12345"
	body, _ := json.Marshal(map[string]any{
		"client_id":         syntheticClientID,
		"client_secret":     syntheticSecret,
		"enable_udp":        true,
		"conserve_idle_udp": true,
		"client_route":      "google-front",
	})
	req = httptest.NewRequest(http.MethodPost, "/api/oauth/start", bytes.NewReader(body))
	req.AddCookie(sessionCookie)
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 on /api/oauth/start, got %d: %s", rec.Code, rec.Body.String())
	}
	var oauthResp struct {
		AuthURL     string `json:"auth_url"`
		RedirectURI string `json:"redirect_uri"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &oauthResp); err != nil {
		t.Fatalf("decode oauth start response: %v", err)
	}
	for _, want := range []string{"accounts.google.com", "code_challenge=", "code_challenge_method=S256", "access_type=offline", "state="} {
		if !strings.Contains(oauthResp.AuthURL, want) {
			t.Fatalf("auth_url missing %q: %s", want, oauthResp.AuthURL)
		}
	}

	// 7. Import Base64 exit.json (auto_start=false) persists with 0600 permissions
	sampleExit := map[string]any{
		"secret":     "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
		"session_id": "0123456789abcdef",
		"auth": map[string]any{
			"client_id":     syntheticClientID,
			"client_secret": syntheticSecret,
			"refresh_token": "DEMO" + "_REFRESH_" + "TOKEN_999",
		},
		"drive": map[string]any{
			"folder_id": "folder-test-123",
		},
	}
	exitJSON, _ := json.Marshal(sampleExit)
	importBody, _ := json.Marshal(map[string]any{
		"payload":    base64.StdEncoding.EncodeToString(exitJSON),
		"auto_start": false,
	})
	req = httptest.NewRequest(http.MethodPost, "/api/config/import", bytes.NewReader(importBody))
	req.AddCookie(sessionCookie)
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 on /api/config/import, got %d: %s", rec.Code, rec.Body.String())
	}
	info, err := os.Stat(filepath.Join(dir, "exit.json"))
	if err != nil {
		t.Fatalf("expected exit.json to be written: %v", err)
	}
	if runtime.GOOS != "windows" && info.Mode().Perm() != 0600 {
		t.Fatalf("expected 0600 perms on exit.json, got %o", info.Mode().Perm())
	}
}

func TestWebPanelRedactSecrets(t *testing.T) {
	line := `auth {"refresh_token":"` + "tok" + `_12345","client_secret":"` + "sec" + `_98765"}`
	redacted := redactPanelLine(line)
	if strings.Contains(redacted, "tok_12345") || strings.Contains(redacted, "sec_98765") {
		t.Fatalf("secrets were not redacted: %s", redacted)
	}
	if !strings.Contains(redacted, "[REDACTED]") {
		t.Fatalf("expected [REDACTED] marker: %s", redacted)
	}
}

func TestWebPanelBundledAssets(t *testing.T) {
	srv, err := newWebPanelServer(context.Background(), t.TempDir(), "", "", "pass-123")
	if err != nil {
		t.Fatalf("newWebPanelServer failed: %v", err)
	}
	handler := srv.handler()
	for _, path := range []string{
		"/",
		"/assets/logo.png",
		"/assets/fonts/Inter-Regular.woff2",
		
		"/assets/fonts/JetBrainsMono-Regular.woff2",
	} {
		req := httptest.NewRequest(http.MethodGet, path, nil)
		rec := httptest.NewRecorder()
		handler.ServeHTTP(rec, req)
		if rec.Code != http.StatusOK || rec.Body.Len() == 0 {
			t.Fatalf("expected 200 non-empty for %s, got %d (%d bytes)", path, rec.Code, rec.Body.Len())
		}
	}
}
