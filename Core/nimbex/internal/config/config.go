package config

import (
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
)

// Config holds the Nimbex CLI client configuration.
type Config struct {
	Listen          string   `json:"listen"`
	SocksListen     string   `json:"socks_listen"`
	Secret          string   `json:"secret"`
	Endpoints       []string `json:"endpoints"`
	TimeoutSec      int      `json:"timeout_sec"`
	MITMHTTPS       bool     `json:"mitm_https"`
	CADir           string   `json:"ca_dir"`
	AutoMode        bool     `json:"auto_mode"`
	EdgeIP          string   `json:"edge_ip"`
	SNI             string   `json:"sni"`
	TLSFragment     bool     `json:"tls_fragment"`
	FragmentBytes   int      `json:"fragment_bytes"`
	FragmentDelayMs int      `json:"fragment_delay_ms"`
	MaxBodyMB       int      `json:"max_body_mb"`
	BypassDirect    []string `json:"bypass_direct"`
	Theme           string   `json:"theme,omitempty"`
}

// Default returns sensible defaults for a new Nimbex configuration.
func Default(secret string) *Config {
	return &Config{
		Listen:          "127.0.0.1:8080",
		SocksListen:     "127.0.0.1:1080",
		Secret:          secret,
		Endpoints:       []string{"https://script.google.com/macros/s/REPLACE_WITH_DEPLOYMENT_ID/exec"},
		TimeoutSec:      60,
		MITMHTTPS:       true,
		CADir:           "",
		AutoMode:        true,
		EdgeIP:          "",
		SNI:             "",
		TLSFragment:     false,
		FragmentBytes:   40,
		FragmentDelayMs: 15,
		MaxBodyMB:       45,
		BypassDirect:    []string{"*.ir", "*.local", "*.lan", "localhost"},
		Theme:           "opencode",
	}
}

// Load reads and validates a JSON config file.
func Load(path string) (*Config, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return nil, fmt.Errorf("read config %s: %w", path, err)
	}
	cfg := Default("")
	if err := json.Unmarshal(data, cfg); err != nil {
		return nil, fmt.Errorf("parse config %s: %w", path, err)
	}
	cfg.normalize()
	if err := cfg.Validate(); err != nil {
		return nil, err
	}
	return cfg, nil
}

// Save writes the config as indented JSON with owner-only permissions.
func (c *Config) Save(path string) error {
	if dir := filepath.Dir(path); dir != "" && dir != "." {
		if err := os.MkdirAll(dir, 0o700); err != nil {
			return err
		}
	}
	data, err := json.MarshalIndent(c, "", "  ")
	if err != nil {
		return err
	}
	data = append(data, '\n')
	return os.WriteFile(path, data, 0o600)
}

func (c *Config) normalize() {
	c.Secret = strings.TrimSpace(c.Secret)
	c.Listen = strings.TrimSpace(c.Listen)
	c.SocksListen = strings.TrimSpace(c.SocksListen)
	c.EdgeIP = strings.TrimSpace(c.EdgeIP)
	c.SNI = strings.TrimSpace(c.SNI)
	if c.Listen == "" {
		c.Listen = "127.0.0.1:8080"
	}
	if c.TimeoutSec <= 0 {
		c.TimeoutSec = 60
	}
	if c.FragmentBytes <= 0 {
		c.FragmentBytes = 40
	}
	if c.FragmentDelayMs < 0 {
		c.FragmentDelayMs = 0
	}
	if c.MaxBodyMB <= 0 {
		c.MaxBodyMB = 45
	}
	cleaned := make([]string, 0, len(c.Endpoints))
	for _, ep := range c.Endpoints {
		ep = strings.TrimSpace(ep)
		if ep != "" {
			cleaned = append(cleaned, ep)
		}
	}
	c.Endpoints = cleaned
}

// Validate checks required fields.
func (c *Config) Validate() error {
	if len(c.Secret) != 64 {
		return errors.New("config.secret must be a 64-character hex string (run `nimbex init`)")
	}
	if len(c.Endpoints) == 0 {
		return errors.New("config.endpoints must contain at least one Apps Script /exec URL")
	}
	for _, ep := range c.Endpoints {
		if !strings.HasPrefix(ep, "https://") {
			return fmt.Errorf("endpoint must use https://: %s", ep)
		}
	}
	return nil
}

// ResolveCADir returns the directory where the local Root CA is stored.
func (c *Config) ResolveCADir() (string, error) {
	if strings.TrimSpace(c.CADir) != "" {
		return c.CADir, nil
	}
	base, err := os.UserConfigDir()
	if err != nil {
		home, herr := os.UserHomeDir()
		if herr != nil {
			return ".", nil
		}
		return filepath.Join(home, ".nimbex"), nil
	}
	return filepath.Join(base, "nimbex"), nil
}
