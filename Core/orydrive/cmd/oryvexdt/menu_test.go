package main

import (
	"path/filepath"
	"strings"
	"testing"

	"github.com/Muvixo/OryvexDriveTunnel/internal/oryvexdt"
)

func TestProxyDisplayAddressStripsCredentialsAndPrivateOptions(t *testing.T) {
	for _, tc := range []struct{ input, want string }{
		{"", ""},
		{" socks5h://127.0.0.1:8080 ", "socks5h://127.0.0.1:8080"},
		{"https://user:password@[::1]:443/private?secret=value#secret", "https://[::1]:443"},
		{"socks5://user:%00@proxy.example:1080", "socks5://proxy.example:1080"},
		{"https://user:password@bad host:443", "invalid"},
	} {
		if got := proxyDisplayAddress(tc.input); got != tc.want {
			t.Errorf("proxy display address = %q, want %q", got, tc.want)
		}
	}
}

func TestUpdateExitProxyConfigSetsAndUnsetsProxy(t *testing.T) {
	path := filepath.Join(t.TempDir(), "exit.json")
	cfg := oryvexdt.Config{Secret: "test-secret"}
	cfg.ApplyDefaults()
	if err := writeJSONFile(path, cfg); err != nil {
		t.Fatal(err)
	}

	if err := updateExitProxyConfig(path, " socks5h://127.0.0.1:40000 "); err != nil {
		t.Fatalf("set proxy: %v", err)
	}
	loaded, err := oryvexdt.LoadConfig(path)
	if err != nil {
		t.Fatal(err)
	}
	if got, want := loaded.Tunnel.ExitProxy, "socks5h://127.0.0.1:40000"; got != want {
		t.Fatalf("exit proxy = %q, want %q", got, want)
	}

	if err := updateExitProxyConfig(path, ""); err != nil {
		t.Fatalf("unset proxy: %v", err)
	}
	loaded, err = oryvexdt.LoadConfig(path)
	if err != nil {
		t.Fatal(err)
	}
	if loaded.Tunnel.ExitProxy != "" {
		t.Fatalf("exit proxy = %q, want direct", loaded.Tunnel.ExitProxy)
	}
}

func TestUpdateExitProxyConfigRejectsInvalidProxy(t *testing.T) {
	path := filepath.Join(t.TempDir(), "exit.json")
	cfg := oryvexdt.Config{Secret: "test-secret", Tunnel: oryvexdt.TunnelConfig{ExitProxy: "socks5h://127.0.0.1:40000"}}
	cfg.ApplyDefaults()
	if err := writeJSONFile(path, cfg); err != nil {
		t.Fatal(err)
	}

	if err := updateExitProxyConfig(path, "ftp://127.0.0.1:21"); err == nil {
		t.Fatal("expected invalid proxy error")
	}
	loaded, err := oryvexdt.LoadConfig(path)
	if err != nil {
		t.Fatal(err)
	}
	if got, want := loaded.Tunnel.ExitProxy, "socks5h://127.0.0.1:40000"; got != want {
		t.Fatalf("exit proxy after failed update = %q, want %q", got, want)
	}
}

func TestValidateProxyListenAddr(t *testing.T) {
	for _, input := range []string{"127.0.0.1:40000"} {
		if err := validateProxyListenAddr(input); err != nil {
			t.Fatalf("validateProxyListenAddr(%q): %v", input, err)
		}
	}
	for _, input := range []string{"", "127.0.0.1", ":40000", "127.0.0.1:bad", "127.0.0.1:40000\n[HTTP]", "localhost:40000", "[::1]:40000", "0.0.0.0:40000", "192.168.1.10:40000"} {
		if err := validateProxyListenAddr(input); err == nil {
			t.Fatalf("validateProxyListenAddr(%q) = nil, want error", input)
		}
	}
}

func TestUpdateInstallerEnvPinsCurrentBinaryDirAndStripsSetupEnv(t *testing.T) {
	got := updateInstallerEnv([]string{
		"PATH=/usr/bin",
		"ORYVEXDT_SERVER_SETUP=1",
		"ORYVEXDT_UNINSTALL=1",
		"ORYVEXDT_REPO=attacker/repo",
		"ORYVEXDT_ASSET_BASE=file:///tmp/bad",
		"ORYVEXDT_VERSION=v9.9.9",
		"ORYVEXDT_DEV_INSTALL=1",
		"ORYVEXDT_INSTALL_WIREPROXY=1",
		"ORYVEXDT_WIREPROXY_BIND=0.0.0.0:40000",
		"ORYVEXDT_ACCEPT_WARP_TOS=1",
		"ORYVEXDT_EXIT_PROXY=socks5h://127.0.0.1:40000",
		"ORYVEXDT_INSTALL_DIR=/old/path",
	})
	joined := "\n" + strings.Join(got, "\n") + "\n"
	for _, forbidden := range []string{
		"ORYVEXDT_SERVER_SETUP=",
		"ORYVEXDT_UNINSTALL=",
		"ORYVEXDT_REPO=",
		"ORYVEXDT_ASSET_BASE=",
		"ORYVEXDT_VERSION=",
		"ORYVEXDT_DEV_INSTALL=",
		"ORYVEXDT_INSTALL_WIREPROXY=",
		"ORYVEXDT_WIREPROXY_BIND=",
		"ORYVEXDT_ACCEPT_WARP_TOS=",
		"ORYVEXDT_EXIT_PROXY=",
		"ORYVEXDT_INSTALL_DIR=/old/path",
	} {
		if strings.Contains(joined, "\n"+forbidden) {
			t.Fatalf("update env kept forbidden entry %q in:\n%s", forbidden, joined)
		}
	}
	for _, want := range []string{"PATH=/usr/bin", "ORYVEXDT_INSTALL_DIR=", "ORYVEXDT_REQUIRE_RELEASE_ASSET=1"} {
		if !strings.Contains(joined, "\n"+want) {
			t.Fatalf("update env missing %q in:\n%s", want, joined)
		}
	}
}

func TestValidMenuUpdateVersion(t *testing.T) {
	for _, input := range []string{"latest", "v0.1.49", "v10.20.30"} {
		if !validMenuUpdateVersion(input) {
			t.Fatalf("validMenuUpdateVersion(%q) = false", input)
		}
	}
	for _, input := range []string{"main", "dev", "v1", "v1.2", "v1.2.3-rc1", "v1.2.3/bad", "v1.2.x"} {
		if validMenuUpdateVersion(input) {
			t.Fatalf("validMenuUpdateVersion(%q) = true", input)
		}
	}
}

func TestInstallerScriptURLPinsReleaseTagsOnly(t *testing.T) {
	oldVersion := version
	defer func() { version = oldVersion }()

	version = "v1.2.3"
	if got := installerScriptURL(); !strings.Contains(got, "/v1.2.3/install.sh") {
		t.Fatalf("installerScriptURL for release = %q", got)
	}

	version = "dev"
	if got := installerScriptURL(); !strings.Contains(got, "/main/install.sh") {
		t.Fatalf("installerScriptURL for dev = %q", got)
	}

	version = "v1.2.3/bad"
	if got := installerScriptURL(); !strings.Contains(got, "/main/install.sh") {
		t.Fatalf("installerScriptURL for unsafe version = %q", got)
	}

	version = "v1.2.3;bad"
	if got := installerScriptURL(); !strings.Contains(got, "/main/install.sh") {
		t.Fatalf("installerScriptURL for unsafe shell-like version = %q", got)
	}
}
