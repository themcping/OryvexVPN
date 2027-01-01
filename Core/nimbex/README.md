<div align="center">

<img src="assets/banner.jpg" alt="Nimbex Banner" width="100%" />

<br />
<br />

<img src="assets/icon.jpg" alt="Nimbex Icon" width="92" height="92" />

<h1>NIMBEX</h1>

<p>
  <strong>Serverless End-to-End Encrypted SOCKS5 &amp; HTTP/HTTPS Tunnel over Google Apps Script</strong><br />
  100% Free · Zero VPS · Zero Credit Card · Zero-Dependency Go CLI · Built Exclusively via GitHub Actions
</p>

<p>
  <img src="https://img.shields.io/badge/Core-Go_1.22_(Stdlib_Only)-00ADD8?style=for-the-badge&logo=go&logoColor=white" alt="Go Stdlib" />
  <img src="https://img.shields.io/badge/Backend-Google_Apps_Script_V8-10B981?style=for-the-badge&logo=google&logoColor=white" alt="Apps Script" />
  <img src="https://img.shields.io/badge/Proxy-SOCKS5_%2B_HTTP%2FHTTPS-06B6D4?style=for-the-badge" alt="SOCKS5 + HTTP/HTTPS" />
  <img src="https://img.shields.io/badge/Interface-CLI_Only-0F172A?style=for-the-badge" alt="CLI Only" />
  <img src="https://img.shields.io/badge/Build-GitHub_Actions-2088FF?style=for-the-badge&logo=githubactions&logoColor=white" alt="GitHub Actions" />
</p>

</div>

---

## How It Works

**Nimbex** turns a free **Google Apps Script Web App** into a serverless, end-to-end encrypted relay — no VPS, no Docker host, no billing card, and no Google Drive polling files.

```text
┌──────────────────────────────────────────────────────────┐
│  Local Machine (Browser / curl / CLI / Apps)             │
│  SOCKS5 (127.0.0.1:1080) · HTTP/HTTPS (127.0.0.1:8080)   │
└───────────────────────────┬──────────────────────────────┘
                            │  ChaCha20 + HMAC-SHA256 (Encrypt-then-MAC)
                            │  Optional Google Edge IP + TLS Fragment
                            ▼
┌──────────────────────────────────────────────────────────┐
│  Google Apps Script (script.google.com/macros/s/.../exec)│
│  Serverless V8 · Zero VPS · Multi-Endpoint Pool Failover │
└───────────────────────────┬──────────────────────────────┘
                            │  UrlFetchApp.fetch()
                            ▼
                    [ Open Internet ]
```

---

## Key Features

- **100% Serverless & Card-Free**: Runs entirely on Google's free Apps Script V8 infrastructure — no VPS, Railway, Cloud Run, or credit card required.
- **Built-In SOCKS5 + HTTP/HTTPS Proxy**: Starts both `socks5h://127.0.0.1:1080` and `http://127.0.0.1:8080` automatically with `nimbex up` (plus zero-CA `nimbex fetch` and `/proxy?url=`).
- **Zero-Dependency Go CLI**: Written in pure Go standard library (`CGO_ENABLED=0`), producing tiny, static cross-platform binaries built automatically by GitHub Actions.
- **End-to-End Authenticated Encryption**: Every request and response is sealed with **RFC 8439 ChaCha20 + HMAC-SHA256** (Encrypt-then-MAC) using domain-separated keys and a ±5-minute replay window.
- **Multi-Endpoint Pool & Auto-Failover**: Add multiple Apps Script deployments (across different Google accounts) to `nimbex.json`; Nimbex round-robins across them and automatically cools down rate-limited (`429` / quota) endpoints.
- **Google Edge IP Pinning & TLS Fragmentation**: Pin `script.google.com` and `script.googleusercontent.com` to the fastest clean Google Global Frontend IP (`nimbex scan`) and split initial TLS ClientHello packets (`--tls-fragment`).

---

## Quick Start (3 Minutes)

### 1. Download CLI from GitHub Actions / Releases

Push a tag (`git tag v1.0.0 && git push origin v1.0.0`) or trigger **Actions → Release CLI → Run workflow** to build static binaries for Linux, Windows, and macOS (`amd64` & `arm64`).

### 2. Generate Your Config & Secret

```bash
nimbex init
```

This creates `nimbex.json` and prints a random 256-bit (64-hex-char) secret.

### 3. Deploy the Serverless Relay on Google Apps Script

1. Open [script.google.com](https://script.google.com/) and click **New project**.
2. Replace the contents of `Code.gs` with [`server/Code.gs`](server/Code.gs).
3. Go to **Project Settings (⚙️) → Script Properties → Add script property**:
   - **Property:** `NIMBEX_SECRET`
   - **Value:** paste the 64-character secret from `nimbex init`
4. Click **Deploy → New deployment**:
   - **Select type:** Web app
   - **Execute as:** Me
   - **Who has access:** Anyone
5. Click **Deploy**, authorize `UrlFetchApp`, and copy the **Web app URL** (`https://script.google.com/macros/s/.../exec`).

### 4. Connect & Verify

Paste your Web app URL into `nimbex.json`:

```json
{
  "listen": "127.0.0.1:8080",
  "socks_listen": "127.0.0.1:1080",
  "secret": "YOUR_64_HEX_SECRET",
  "endpoints": [
    "https://script.google.com/macros/s/DEPLOYMENT_1/exec",
    "https://script.google.com/macros/s/DEPLOYMENT_2/exec"
  ],
  "timeout_sec": 30,
  "mitm_https": true,
  "edge_ip": "",
  "tls_fragment": false
}
```

Verify connectivity and encryption:

```bash
nimbex ping
```

Start both SOCKS5 (`127.0.0.1:1080`) and HTTP (`127.0.0.1:8080`) proxies:

```bash
nimbex up
```

---

## CLI Command Reference

| Command | Description | Example |
| :--- | :--- | :--- |
| `nimbex init` | Generate `nimbex.json` and a 256-bit secret | `nimbex init --out nimbex.json` |
| `nimbex ping` | Check latency & auth across all endpoints | `nimbex ping -c nimbex.json` |
| `nimbex up` | Start SOCKS5 (`:1080`) + HTTP/HTTPS (`:8080`) proxies | `nimbex up --socks 127.0.0.1:1080 --tls-fragment` |
| `nimbex fetch` | Fetch a URL directly from CLI (no CA needed) | `nimbex fetch -i https://api.ipify.org` |
| `nimbex scan` | Find fastest clean Google Edge IP | `nimbex scan --sni script.google.com --fragment` |
| `nimbex ca` | Generate/show local Root CA path for HTTPS proxy | `nimbex ca` |
| `nimbex version` | Show CLI version, commit, and build date | `nimbex version` |

### Using SOCKS5

```bash
# HTTP over SOCKS5 (no CA needed)
curl --socks5-hostname 127.0.0.1:1080 http://api.ipify.org

# HTTPS over SOCKS5 (trust Nimbex's local Root CA)
nimbex ca
curl --socks5-hostname 127.0.0.1:1080 --cacert /path/to/ca.pem https://api.ipify.org
```

### Using Without Installing a CA

```bash
# Direct CLI fetch
nimbex fetch https://api.ipify.org

# Local HTTP gateway (works in any browser or script)
curl "http://127.0.0.1:8080/proxy?url=https://api.ipify.org"
```

---

## Architecture & Honest Limits

Because Google Apps Script executes outbound requests via `UrlFetchApp`, Nimbex has clear, predictable boundaries:

| Aspect | Detail |
| :--- | :--- |
| **Supported Traffic** | HTTP & HTTPS over SOCKS5 (`127.0.0.1:1080`), HTTP proxy (`127.0.0.1:8080`), `/proxy`, and `nimbex fetch` |
| **Not Supported** | Non-HTTP raw TCP/UDP protocols (SSH, WebSockets, VoIP, gaming) — Apps Script has no raw socket API |
| **Daily Quota** | ~20,000 `UrlFetchApp` calls/day per free Gmail account — scale horizontally by adding multiple deployments to `endpoints` |
| **Payload Size** | Best for web browsing, APIs, and lightweight downloads (Apps Script enforces ~50 MB response / 6-minute execution caps) |
| **Build Pipeline** | Pure CLI built exclusively via GitHub Actions (`.github/workflows/ci.yml` & `release.yml`) |

---

## License

Released under the [MIT License](LICENSE).
