package proxy

import (
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/sha1"
	"crypto/tls"
	"crypto/x509"
	"crypto/x509/pkix"
	"encoding/pem"
	"fmt"
	"math/big"
	"net"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"sync"
	"time"
)

// LocalCA manages a local Root CA and dynamically signs leaf certificates for
// HTTPS CONNECT and SOCKS5 TLS proxying (required because Apps Script
// UrlFetchApp operates at the HTTP/HTTPS layer rather than raw TCP passthrough).
type LocalCA struct {
	CertPath string
	KeyPath  string

	caCert *x509.Certificate
	caKey  *ecdsa.PrivateKey

	mu    sync.RWMutex
	cache map[string]*tls.Certificate
}

// LoadOrCreateCA loads an existing Root CA from dir or generates a new one.
func LoadOrCreateCA(dir string) (*LocalCA, error) {
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return nil, fmt.Errorf("create CA dir: %w", err)
	}
	certPath := filepath.Join(dir, "ca.pem")
	keyPath := filepath.Join(dir, "ca-key.pem")

	if fileExists(certPath) && fileExists(keyPath) {
		return loadCA(certPath, keyPath)
	}
	return generateCA(certPath, keyPath)
}

func fileExists(path string) bool {
	info, err := os.Stat(path)
	return err == nil && !info.IsDir()
}

func loadCA(certPath, keyPath string) (*LocalCA, error) {
	certPEM, err := os.ReadFile(certPath)
	if err != nil {
		return nil, err
	}
	keyPEM, err := os.ReadFile(keyPath)
	if err != nil {
		return nil, err
	}

	certBlock, _ := pem.Decode(certPEM)
	if certBlock == nil {
		return nil, fmt.Errorf("invalid CA certificate PEM in %s", certPath)
	}
	caCert, err := x509.ParseCertificate(certBlock.Bytes)
	if err != nil {
		return nil, err
	}

	keyBlock, _ := pem.Decode(keyPEM)
	if keyBlock == nil {
		return nil, fmt.Errorf("invalid CA key PEM in %s", keyPath)
	}
	caKey, err := x509.ParseECPrivateKey(keyBlock.Bytes)
	if err != nil {
		return nil, err
	}

	return &LocalCA{
		CertPath: certPath,
		KeyPath:  keyPath,
		caCert:   caCert,
		caKey:    caKey,
		cache:    make(map[string]*tls.Certificate),
	}, nil
}

func generateCA(certPath, keyPath string) (*LocalCA, error) {
	priv, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	if err != nil {
		return nil, err
	}

	serial, err := randomSerial()
	if err != nil {
		return nil, err
	}

	ski := subjectKeyID(&priv.PublicKey)
	now := time.Now()
	tmpl := &x509.Certificate{
		SerialNumber: serial,
		Subject: pkix.Name{
			CommonName:   "Nimbex Local Proxy Root CA",
			Organization: []string{"Nimbex Serverless Tunnel"},
		},
		NotBefore:             now.Add(-1 * time.Hour),
		NotAfter:              now.AddDate(5, 0, 0),
		KeyUsage:              x509.KeyUsageCertSign | x509.KeyUsageCRLSign | x509.KeyUsageDigitalSignature,
		BasicConstraintsValid: true,
		IsCA:                  true,
		MaxPathLenZero:        true,
		SubjectKeyId:          ski,
	}

	derBytes, err := x509.CreateCertificate(rand.Reader, tmpl, tmpl, &priv.PublicKey, priv)
	if err != nil {
		return nil, err
	}
	caCert, err := x509.ParseCertificate(derBytes)
	if err != nil {
		return nil, err
	}

	certPEM := pem.EncodeToMemory(&pem.Block{Type: "CERTIFICATE", Bytes: derBytes})
	keyDER, err := x509.MarshalECPrivateKey(priv)
	if err != nil {
		return nil, err
	}
	keyPEM := pem.EncodeToMemory(&pem.Block{Type: "EC PRIVATE KEY", Bytes: keyDER})

	if err := os.WriteFile(certPath, certPEM, 0o644); err != nil {
		return nil, err
	}
	if err := os.WriteFile(keyPath, keyPEM, 0o600); err != nil {
		return nil, err
	}

	return &LocalCA{
		CertPath: certPath,
		KeyPath:  keyPath,
		caCert:   caCert,
		caKey:    priv,
		cache:    make(map[string]*tls.Certificate),
	}, nil
}

// CertForHost returns a cached or freshly signed leaf TLS certificate for host.
func (ca *LocalCA) CertForHost(host string) (*tls.Certificate, error) {
	if h, _, err := net.SplitHostPort(host); err == nil {
		host = h
	}

	ca.mu.RLock()
	if cert, ok := ca.cache[host]; ok {
		ca.mu.RUnlock()
		return cert, nil
	}
	ca.mu.RUnlock()

	priv, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	if err != nil {
		return nil, err
	}
	serial, err := randomSerial()
	if err != nil {
		return nil, err
	}

	now := time.Now()
	tmpl := &x509.Certificate{
		SerialNumber: serial,
		Subject: pkix.Name{
			CommonName: host,
		},
		NotBefore:      now.Add(-10 * time.Minute),
		NotAfter:       now.AddDate(0, 0, 360), // <= 397 days for Chrome/Safari compliance
		KeyUsage:       x509.KeyUsageDigitalSignature | x509.KeyUsageKeyEncipherment,
		ExtKeyUsage:    []x509.ExtKeyUsage{x509.ExtKeyUsageServerAuth},
		SubjectKeyId:   subjectKeyID(&priv.PublicKey),
		AuthorityKeyId: ca.caCert.SubjectKeyId,
	}

	if ip := net.ParseIP(host); ip != nil {
		tmpl.IPAddresses = []net.IP{ip}
	} else {
		tmpl.DNSNames = []string{host}
	}

	derBytes, err := x509.CreateCertificate(rand.Reader, tmpl, ca.caCert, &priv.PublicKey, ca.caKey)
	if err != nil {
		return nil, err
	}

	tlsCert := &tls.Certificate{
		Certificate: [][]byte{derBytes, ca.caCert.Raw},
		PrivateKey:  priv,
	}

	ca.mu.Lock()
	ca.cache[host] = tlsCert
	ca.mu.Unlock()
	return tlsCert, nil
}

func isTermuxEnv() bool {
	if os.Getenv("TERMUX_VERSION") != "" {
		return true
	}
	if strings.Contains(os.Getenv("PREFIX"), "com.termux") {
		return true
	}
	return false
}

// InstallCA installs certPath into the OS trust store so browsers, curl, and
// proxy clients (like v2rayN) trust Nimbex's local HTTPS certificates.
// On Android/Termux, it exports nimbex-ca.crt to Downloads for Android Settings import.
func InstallCA(certPath string) (string, error) {
	switch runtime.GOOS {
	case "windows":
		// -user installs into CurrentUser\Root without requiring Administrator/UAC.
		cmd := exec.Command("certutil", "-user", "-addstore", "-f", "Root", certPath)
		out, err := cmd.CombinedOutput()
		if err != nil {
			return string(out), fmt.Errorf("certutil install failed: %w (%s)", err, string(out))
		}
		return string(out), nil
	case "darwin":
		cmd := exec.Command("security", "add-trusted-cert", "-d", "-r", "trustRoot", "-k", filepath.Join(os.Getenv("HOME"), "Library/Keychains/login.keychain-db"), certPath)
		out, err := cmd.CombinedOutput()
		if err != nil {
			return string(out), fmt.Errorf("macOS keychain install failed: %w (%s)", err, string(out))
		}
		return string(out), nil
	default:
		if isTermuxEnv() {
			data, err := os.ReadFile(certPath)
			if err != nil {
				return "", fmt.Errorf("read CA cert: %w", err)
			}
			candidates := []string{
				"/sdcard/Download/nimbex-ca.crt",
				filepath.Join(os.Getenv("HOME"), "storage", "downloads", "nimbex-ca.crt"),
			}
			for _, dest := range candidates {
				if err := os.WriteFile(dest, data, 0o644); err == nil {
					return fmt.Sprintf("Exported CA to %s — install via Android Settings -> Security -> Encryption & credentials -> Install a certificate -> CA certificate", dest), nil
				}
			}
			fallback := filepath.Join(os.Getenv("HOME"), "nimbex-ca.crt")
			if err := os.WriteFile(fallback, data, 0o644); err == nil {
				return fmt.Sprintf("Exported CA to %s (run 'termux-setup-storage' once to export directly to /sdcard/Download/nimbex-ca.crt)", fallback), nil
			}
			return "", fmt.Errorf("could not export CA on Termux; run 'termux-setup-storage' and copy %s to /sdcard/Download/nimbex-ca.crt", certPath)
		}
		return "", fmt.Errorf("automatic CA install on %s requires root; run:\n  sudo cp %q /usr/local/share/ca-certificates/nimbex-ca.crt && sudo update-ca-certificates", runtime.GOOS, certPath)
	}
}

// UninstallCA removes the Nimbex Local Proxy Root CA from the OS trust store.
func UninstallCA() (string, error) {
	switch runtime.GOOS {
	case "windows":
		cmd := exec.Command("certutil", "-user", "-delstore", "Root", "Nimbex Local Proxy Root CA")
		out, err := cmd.CombinedOutput()
		if err != nil {
			return string(out), fmt.Errorf("certutil uninstall failed: %w (%s)", err, string(out))
		}
		return string(out), nil
	default:
		return "", fmt.Errorf("remove the Nimbex Local Proxy Root CA manually from your OS certificate store on %s", runtime.GOOS)
	}
}

func subjectKeyID(pub *ecdsa.PublicKey) []byte {
	der, err := x509.MarshalPKIXPublicKey(pub)
	if err != nil {
		return nil
	}
	sum := sha1.Sum(der)
	return sum[:]
}

func randomSerial() (*big.Int, error) {
	limit := new(big.Int).Lsh(big.NewInt(1), 128)
	return rand.Int(rand.Reader, limit)
}
