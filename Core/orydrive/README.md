<div align="center">

<img src="docs/images/banner.jpg" alt="Oryvex DriveTunnel Banner" width="100%" />

<br />
<br />

<img src="docs/images/logo.png" alt="Oryvex DriveTunnel Icon" width="88" height="88" />

<h1>Oryvex DriveTunnel</h1>

<p>
  <strong>End-to-End Encrypted Internet Tunnel over Google Drive</strong><br />
  Kotlin Compose Desktop GUI · Native Android &amp; iOS Apps · Built-In Cloud Web Setup Panel · In-App Auto-Updater
</p>

<p>
  <img src="https://img.shields.io/badge/Engine-Go_1.26+-00ADD8?style=for-the-badge&logo=go&logoColor=white" alt="Go 1.26+" />
  <img src="https://img.shields.io/badge/Desktop_%26_Android-Kotlin_Compose-7F52FF?style=for-the-badge&logo=kotlin&logoColor=white" alt="Kotlin Compose" />
  <img src="https://img.shields.io/badge/iOS-SwiftUI-F05138?style=for-the-badge&logo=swift&logoColor=white" alt="SwiftUI iOS" />
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-AGPLv3_%2B_Restricted-DC2626?style=for-the-badge&logo=gnu&logoColor=white" alt="AGPLv3 + Restricted" /></a>
  <img src="https://img.shields.io/badge/Cloud_Deploy-Railway_%7C_Render_%7C_Fly.io_%7C_Docker_%7C_VPS-10B981?style=for-the-badge&logo=docker&logoColor=white" alt="Universal Deploy" />
  <img src="https://img.shields.io/badge/Created_by-Muvixo-0F172A?style=for-the-badge" alt="Created by Muvixo" />
</p>

<p>
  <a href="#-method-1-built-in-cloud-web-setup-panel-recommended"><strong>🚀 Cloud Web Panel</strong></a> ·
  <a href="#-client-installation--setup"><strong>💻 Clients &amp; Downloads</strong></a> ·
  <a href="#-key-features"><strong>✨ Features</strong></a> ·
  <a href="#-cli-command-reference"><strong>⌨️ CLI Reference</strong></a> ·
  <a href="docs/personal-google-setup.md"><strong>🔑 Google OAuth Guide</strong></a> ·
  <a href="docs/architecture.md"><strong>📐 Architecture</strong></a>
</p>

</div>

---

<div align="center">

| 🔒 Zero Direct Server IP | 🌐 Cloud Web Setup Panel | 🔄 In-App 2h Auto-Updater | 🌍 Offline Flags &amp; Auto Location |
| :---: | :---: | :---: | :---: |

</div>

---

## 📑 Table of Contents

1. [How It Works](#-how-it-works)
2. [Key Features](#-key-features)
3. [Platform Support & Quick Decision Guide](#-platform-support--quick-decision-guide)
4. [Capacity, Speed & Google Drive Quotas](#-capacity-speed--google-drive-quotas)
5. [Step 0 (One-Time): Google Cloud OAuth Setup](#-step-0-one-time-google-cloud-oauth-setup)
6. [Method 1: Built-In Cloud Web Setup Panel (Recommended)](#-method-1-built-in-cloud-web-setup-panel-recommended)
   - [Railway (Zero CLI Required)](#railway-zero-cli-required)
   - [Render](#render)
   - [Fly.io](#flyio)
   - [Docker & Docker Compose](#docker--docker-compose)
   - [VPS or Local Machine](#vps-or-local-machine)
7. [Method 2: Headless Deployments (VPS `systemd`, Docker, Kubernetes)](#-method-2-headless-deployments-vps-systemd-docker-kubernetes)
8. [Client Installation & Setup](#-client-installation--setup)
9. [Environment Variables Reference](#-environment-variables-reference)
10. [CLI Command Reference](#-cli-command-reference)
11. [Security Model](#-security-model)
12. [Troubleshooting & FAQ](#-troubleshooting--faq)
13. [Building & Testing from Source](#-building--testing-from-source)

---

## 🧭 How It Works

**Oryvex DriveTunnel** relays end-to-end encrypted traffic between your **Client** and your **Exit** server through a private **Google Drive** mailbox:

```text
┌──────────────────────────────────────────────────────────┐
│  Client: Windows · Linux · macOS · Android · iOS · CLI   │
└───────────────────────────┬──────────────────────────────┘
                            │  Encrypted TCP / UDP via Google Drive API
                            ▼
                 ┌────────────────────┐
                 │    Google Drive    │  ◄── No direct connection to Exit IP
                 └──────────┬─────────┘
                            │  Automatic runtime cleanup (mailbox janitor)
                            ▼
┌──────────────────────────────────────────────────────────┐
│  Exit: Railway · Render · Fly.io · Docker · K8s · VPS    │
└───────────────────────────┬──────────────────────────────┘
                            │  Direct Internet (or optional WARP/SOCKS5 proxy)
                            ▼
                    [ Open Internet ]
```

---

## ✨ Key Features

- **Unified Responsive VPN Interface**: Modern flat-solid Light & Dark themes (with system-auto mode and OEM Force-Dark protection) across Windows, Linux, Android, iOS, and the Cloud Web Panel.
- **Built-In In-App Auto-Updater (2-Hour Auto-Check)**: Automatically checks GitHub Releases every 2 hours (plus manual check anytime), downloads updates inside the app with a live progress bar, and installs **in-place** over your existing app without uninstalling or losing profiles.
- **Automatic VPN Location & Bundled 249 Country Flags**: All 249 ISO 3166-1 country flags are bundled offline in `assets/flags/`. Upon connecting, clients display **"Finding your location…"** and query an 11-mirror HTTPS geo-IP cascade through the active tunnel/proxy, then show your connected country flag, name, and city/IP.
- **Google Front Route for Restricted Networks**: Built-in **Google Front** route option keeps the tunnel reachable whenever Google domains are accessible.
- **Zero-CLI Cloud Web Setup Panel**: Deploy on Railway, Render, Fly.io, Docker, or VPS and complete Google OAuth, start the Exit server, and export `client.oryvexdt` + QR code directly from a password-protected web dashboard.
- **End-to-End Encrypted TCP + UDP + Exit DNS**: Private per-kit secret, automatic mailbox cleanup, per-app VPN split tunneling on Android, and authenticated LAN SOCKS5 sharing on Desktop.

---

## ⚡ 7 Zero-Setup Free Modes & Built-In Edge IP Scanner

All route and anti-DPI modes work **100% free** with your existing `client.oryvexdt` profile and **require zero changes to Railway or your exit server**:

| Mode | Core Flag / Value | What It Does |
| :--- | :--- | :--- |
| **Auto (Smart)** | `--route-mode auto` | Automatically probes and fails over across Edge IP → Stealth → Google Front → Direct. |
| **Google Front (SNI)** | `--route-mode google_front_pinned` | Routes through open Google SNIs (`www.google.com`, `dl.google.com`, `update.googleapis.com`, etc.) with optional auto-rotation (`--sni-rotation`). |
| **Google Edge (Clean IP)** | `--route-mode google_edge` | Pins connections to the fastest clean Google Global Frontend IP (`--google-ip` or `--auto-scan-edge-ip`) with automatic pool failover. |
| **Google Stealth (uTLS + Fragment)** | `--route-mode google_stealth` | Mimics Chrome/Firefox/Safari/iOS TLS via `uTLS` (`--utls-profile`) and splits the initial TLS ClientHello (`--tls-fragment`, `--fragment-bytes`, `--fragment-delay-ms`) to defeat DPI throttling. |
| **Google Direct** | `--route-mode direct` | Direct `drive.googleapis.com` connection when unfiltered. |
| **Drive Burst (Fast Polling)** | `--burst-poll --burst-poll-ms 90` | Adaptive fast polling during active browsing/chat + idle backoff to preserve Google Drive quota. |
| **Drive Eco (Low Usage)** | `--no-burst-poll --poll-ms 2000` | Minimal Google Drive API calls and battery usage for quota conservation. |

### Built-In Google Edge IP Scanner
- **Android & Desktop GUI**: Open the built-in **Edge IP Scanner** tab/screen, pick a Google SNI (or enter custom IPs), measure live TCP + TLS handshake latency across 20+ Google Global Frontend edge IPs, and apply the fastest IP in one tap.
- **CLI**:
  ```bash
  oryvexdt scan --sni www.google.com --utls-profile chrome --fragment
  ```

## 🗺️ Platform Support & Quick Decision Guide

| Target | Mode / Stack | Package / Config Included | Best For |
| :--- | :--- | :--- | :--- |
| **Railway** | Auto Web Panel (`$PORT`, `/healthz`) | `railway.json` + `Dockerfile` | Fastest zero-terminal cloud setup |
| **Render** | Auto Web Panel (`$PORT`, `/healthz`) | `render.yaml` + `Dockerfile` | One-click Blueprint web deploy |
| **Fly.io** | Auto Web Panel (`:8080`, `/healthz`) | `fly.toml` + `Dockerfile` | Global edge regions (Frankfurt, Amsterdam, etc.) |
| **Docker / Compose** | Web Panel or Headless | `Dockerfile` + `docker-compose.yml` | Self-hosted servers with persistent `/data` volume |
| **Linux VPS (`systemd`)** | Web Panel or Headless | `deploy/systemd/oryvexdt-exit.service` | Heavy monthly bandwidth (1–20 TB+) & lowest cost |
| **Kubernetes / ECS / Koyeb** | Headless or Web Panel | `deploy/kubernetes/deployment.yaml` | Cluster & container-orchestrated environments |
| **Windows (x64)** | Kotlin Compose Multiplatform GUI | `OryvexDriveTunnel-Windows-x64-Setup.exe` / `Portable.zip` | Everyday desktop VPN/proxy, System Proxy, LAN sharing & in-app updates |
| **Linux (x64)** | Kotlin Compose Multiplatform GUI | `OryvexDriveTunnel-Linux-x64-Portable.zip` | Native desktop GUI with in-place updates & local proxy |
| **Android** | Kotlin Jetpack Compose + Go Engine | `OryvexDriveTunnel-Android-Universal.apk` (`arm64-v8a` / `armeabi-v7a`) | Full-device or Per-App VPN, QR import, in-app APK updater |
| **iOS** | SwiftUI + PacketTunnel Go Engine | `clients/ios` XcodeGen project | Native iOS VPN with Lower Drive usage mode |

---

## 📊 Capacity, Speed & Google Drive Quotas

Temporary tunnel objects are deleted automatically during runtime, so the **15 GB Google Drive storage limit is rarely the bottleneck**. Real-world capacity depends on two things:

### 1. Google Drive API Rate Limits
- **Personal / Household (1–4 devices):** Suitable for 24/7 everyday browsing, messaging, and standard streaming.
- **Measured project benchmarks (`docs/install.md`):**
  - **8 concurrent clients** (sixteen 16 MiB transfers + 2 active calls): **73.33 Mb/s** combined throughput.
  - **120 users behind a shared gateway** (1 MiB upload + 1 MiB download + HTTPS each): all completed (concurrent live calls did not connect under that load).
- **Rate-limit behavior:** If too many devices poll one Google account simultaneously or run heavy continuous downloads, your account is **not** banned — the client detects the rate limit, backs off automatically, and resumes after cooldown.

### 2. Exit Host Bandwidth
- **VPS:** Limited only by your VPS monthly transfer (typically 1–20 TB/month) — best choice for heavy usage.
- **Railway / Render / Fly.io (Free / Hobby):** Bounded by monthly platform credits and egress allowances.

> [!TIP]
> **Maximize Quota & Uptime**
> - Always **Publish** your Google OAuth app (unpublished `Testing` apps expire refresh tokens every 7 days).
> - For web & messaging only, disable UDP (`--udp=false` or uncheck **Enable UDP** in the Web Panel).
> - Turn on **Conserve Idle UDP** (`--conserve-idle-udp`) for always-on devices.
> - Split larger groups across separate Google accounts / Cloud projects.

---

## 🔑 Step 0 (One-Time): Google Cloud OAuth Setup

Create your own free Google OAuth Desktop client once (~3 minutes, no billing card required):

1. Open [Google Cloud Console](https://console.cloud.google.com/) and create a project (e.g., `oryvex-tunnel`).
2. Go to **APIs & Services → Library**, search **Google Drive API**, and click **Enable**.
3. Go to **APIs & Services → OAuth consent screen** (or **Google Auth Platform → Branding / Audience**):
   - Select **External**, enter an app name and your email.
   - To unlock the **Publish App** button (so refresh tokens never expire after 7 days), set **Application home page** to your GitHub fork URL (`https://github.com/<username>/OryvexDriveTunnel`) and **Privacy policy link** to your fork's `README.md` or `DISCLAIMER.md`, then save.
   - Open **Audience** and click **Publish App** so status switches from `Testing` to `In production`.
4. Go to **APIs & Services → Credentials → Create Credentials → OAuth client ID**:
   - Application type: **Desktop app**.
   - Click **Create** and copy **Client ID** and **Client Secret** (or download `oauth-client.json`).

> [!IMPORTANT]
> Do **not** skip **Publish App** in Step 3. Leaving your OAuth app in `Testing` causes Google to expire refresh tokens every 7 days. Illustrated screenshots are in [`docs/personal-google-setup.md`](docs/personal-google-setup.md).

---

## 🚀 Method 1: Built-In Cloud Web Setup Panel (Recommended)

### Railway (Zero CLI Required)

1. Fork this repository to your GitHub account.
2. Go to [Railway](https://railway.app/) → **New Project → Deploy from GitHub Repo** → select your `OryvexDriveTunnel` fork. (`railway.json` and `Dockerfile` are detected automatically.)
3. Open **Variables** and add:
   - `ORYVEXDT_PANEL_PASSWORD` = a strong password of your choice. *(If omitted, a random 24-character password is generated and printed in Deploy Logs.)*
4. Open **Settings → Networking → Public Networking** → click **Generate Domain** (port `8080` is detected automatically).
5. Open `https://xxxx.up.railway.app` in your browser and sign in.
6. Follow the **Web Setup Wizard (Google OAuth)**:
   - Paste **Google Client ID** and **Client Secret** (or paste `oauth-client.json`).
   - Click **1. Generate Google Login Link** → click **Open Google Approval** → click **Allow**.
   - Your browser redirects to `http://127.0.0.1:1/?state=...&code=...` and shows *"This site can't be reached"* — **this is expected!**
   - Copy the **full URL from your browser address bar**, paste it into Step 2 in the panel, and click **2. Complete Setup & Start Exit**.
7. Go to **Dashboard & Export**:
   - Download **`client.oryvexdt`** or scan the **QR Code** to import into your Desktop / Mobile clients.
   - **Save for redeploys:** Copy **`ORYVEXDT_EXIT_B64`** and save it in Railway **Variables** (or mount a Railway Volume at `/data`) so your Exit config auto-loads after every redeploy.

### Render

`render.yaml` is preconfigured (`type: web`, `/healthz`, Web Panel enabled):
1. In [Render](https://render.com/), select **New → Blueprint** and connect your fork.
2. Set `ORYVEXDT_PANEL_PASSWORD` and deploy.
3. Open `https://<service>.onrender.com`, complete the Wizard, and copy `ORYVEXDT_EXIT_B64` into Render **Environment**.

### Fly.io

`fly.toml` is preconfigured with port `8080` and `/healthz`:
```bash
fly launch --no-deploy
fly secrets set ORYVEXDT_PANEL_PASSWORD="YourStrongPassword"
fly deploy
```
Open `https://<your-app>.fly.dev`, finish the Wizard, then persist config:
```bash
fly secrets set ORYVEXDT_EXIT_B64="PASTE_BASE64_FROM_PANEL"
```

### Docker & Docker Compose

```bash
ORYVEXDT_PANEL_PASSWORD="YourStrongPassword" docker compose up -d --build
```
Or with `docker run`:
```bash
docker build -t oryvexdt-exit .
docker run -d --name oryvexdt-exit --restart unless-stopped \
  -p 8080:8080 \
  -v "$(pwd)/oryvexdt-kit:/data" \
  -e ORYVEXDT_WEB_PANEL=true \
  -e ORYVEXDT_PANEL_PASSWORD="YourStrongPassword" \
  oryvexdt-exit
```
Open `http://SERVER_IP:8080` in your browser.

### VPS or Local Machine

```bash
oryvexdt web-panel \
  --listen 0.0.0.0:8080 \
  --data-dir ./oryvexdt-kit \
  --password "YourStrongPassword"
```

---

## ⚙️ Method 2: Headless Deployments (VPS `systemd`, Docker, Kubernetes)

<details>
<summary><strong>Click to expand Headless CLI, VPS systemd, Docker, Kubernetes &amp; WARP Exit Proxy guides</strong></summary>

### Linux VPS (`systemd`)
```bash
oryvexdt setup init --out ./oryvexdt-kit
sudo oryvexdt service install --config "$(pwd)/oryvexdt-kit/exit.json" --name oryvexdt-exit
sudo systemctl status oryvexdt-exit
```
*(Reference unit file: `deploy/systemd/oryvexdt-exit.service`.)*

### Encode `exit.json` to Single-Line Base64
```bash
sh deploy/scripts/encode_exit_b64.sh ./oryvexdt-kit/exit.json
```

### Headless Docker (Zero Open Ports)
```bash
docker run -d --name oryvexdt-exit --restart unless-stopped \
  -e ORYVEXDT_WEB_PANEL=false \
  -e ORYVEXDT_EXIT_B64="$(sh deploy/scripts/encode_exit_b64.sh ./oryvexdt-kit/exit.json)" \
  oryvexdt-exit
```

### Kubernetes
```bash
kubectl create secret generic oryvexdt-exit-secret \
  --from-file=exit.json=./oryvexdt-kit/exit.json
kubectl apply -f deploy/kubernetes/deployment.yaml
```

### Optional Upstream Exit Proxy (e.g., Cloudflare WARP)
Set `ORYVEXDT_EXIT_PROXY=socks5h://127.0.0.1:40000` in any deployment mode above.

</details>

---

## 💻 Client Installation & Setup

Download prebuilt releases from the repository's **Releases** page:

| Platform | Release Artifact | Highlights |
| :--- | :--- | :--- |
| **Windows (x64)** | `OryvexDriveTunnel-Windows-x64-Setup.exe` or `OryvexDriveTunnel-Windows-x64-Portable.zip` | Kotlin Compose GUI, System Proxy & SOCKS5/HTTP modes, LAN sharing, 2h in-app auto-updater, live connected country flag |
| **Linux (x64)** | `OryvexDriveTunnel-Linux-x64-Portable.zip` | Same Kotlin Compose GUI, in-place updater, local proxy & live country badge |
| **Android** | `OryvexDriveTunnel-Android-Universal.apk` (or `arm64-v8a` / `armeabi-v7a`) | Full VPN & Per-App split tunneling, QR code import, fixed signing key for seamless in-app APK upgrades, live country flag |
| **CLI (Server & Terminal)** | `OryvexDriveTunnel-CLI-<os>-<arch>.(tar.gz|zip)` | Headless `serve-exit`, `serve-client`, `web-panel`, and `systemd` installer |
| **iOS** | Build from `clients/ios` | SwiftUI + memory-tuned Go engine, Lower Drive usage toggle, live country flag |

**Quick connect:**
1. Open **Import** (or **Add a profile** on Android) and paste/load `client.oryvexdt` or scan the QR code from the Web Panel.
2. Choose **Google Front** on restricted networks (or **Direct** on open networks).
3. Tap the circular **Connect** button — once connected, the app automatically detects and displays your exit country flag and location.

---

## 🔧 Environment Variables Reference

| Variable | Purpose | Default / Example |
| :--- | :--- | :--- |
| `ORYVEXDT_WEB_PANEL` | Enable/disable Cloud Web Setup Panel | Auto `true` on Railway/Render/Fly; `false` in plain Docker (`true` in `docker-compose.yml`) |
| `ORYVEXDT_PANEL_PASSWORD` | Web Panel login password | Auto-generated & logged on startup if unset |
| `PORT` | HTTP listen port for Web Panel | `8080` (auto-injected by Railway / Render) |
| `ORYVEXDT_DATA_DIR` | Data directory for `exit.json` & client profiles | `/data` (or `./oryvexdt-panel-data`) |
| `ORYVEXDT_EXIT_B64` | Single-line Base64-encoded `exit.json` | Copied from Web Panel or `encode_exit_b64.sh` |
| `ORYVEXDT_EXIT_JSON` | Raw `exit.json` JSON string | `{"secret":...}` |
| `ORYVEXDT_CONFIG` | Mounted `exit.json` file path | `/data/exit.json` |
| `ORYVEXDT_EXIT_FILE` | Alternate secret file path (e.g., K8s Secret) | `/secrets/exit.json` |
| `ORYVEXDT_EXIT_PROXY` | Optional outbound proxy for Exit traffic | `socks5h://127.0.0.1:40000` |
| `ORYVEXDT_EXTRA_ARGS` | Extra CLI flags for headless `serve-exit` | `--observe` |

---

## ⌨️ CLI Command Reference

| Command | Description |
| :--- | :--- |
| `oryvexdt web-panel [--listen :8080] [--data-dir /data]` | Launch the built-in Cloud Web Setup Panel & live Exit manager |
| `oryvexdt setup init --out ./oryvexdt-kit` | Interactive CLI wizard to create a new Drive mailbox, `exit.json`, and `client.oryvexdt` |
| `oryvexdt setup renew-oauth --kit ./oryvexdt-kit` | Refresh Google OAuth credentials in an existing kit |
| `oryvexdt serve-exit --config ./exit.json` | Run the Exit node headlessly |
| `oryvexdt serve-client --config ./client.oryvexdt --listen 127.0.0.1:18080` | Run the local SOCKS5 client proxy |
| `oryvexdt service install --config ./exit.json` | Install and enable a Linux `systemd` background Exit service |
| `oryvexdt probe-exit --config ./client.oryvexdt --socks 127.0.0.1:18080` | Measure end-to-end tunnel reachability & round-trip latency |
| `oryvexdt cleanup --config ./exit.json --older-than 2h --delete` | Manually purge old temporary objects from the Drive mailbox |
| `oryvexdt repair-mailbox --kit ./oryvexdt-kit` | Recreate a missing Drive mailbox folder without rebuilding clients from scratch |
| `oryvexdt revoke --config ./exit.json --revoke-oauth` | Revoke Google OAuth tokens and disable a kit |

---

```bash
# Scan clean Google Edge IPs with live TLS latency ranking
oryvexdt scan --sni www.google.com --fragment --utls-profile chrome

# Start client with Auto / Stealth anti-DPI mode
oryvexdt serve-client --config client.oryvexdt --route-mode google_stealth --sni-rotation --tls-fragment --fragment-bytes 40 --fragment-delay-ms 15 --utls-profile chrome
```

## 🔒 Security Model

- **Treat configs like passwords:** `exit.json`, `client.json`, and `client.oryvexdt` contain your Google OAuth refresh token and tunnel secret — never commit or share them publicly.
- **Hardened container:** Runs as non-root `UID 10001`, `0600` runtime secret files, and `no-new-privileges`.
- **Hardened Web Panel:** Constant-time password check, `HMAC-SHA256` signed `HttpOnly; SameSite=Strict` cookies, and automatic secret redaction in live logs.
- **Authenticated LAN sharing:** Desktop LAN SOCKS requires a minimum 8-character password.
- **Instant revocation:** Run `oryvexdt revoke --config exit.json --revoke-oauth` or remove the app in Google Account Security.

---

## 🛟 Troubleshooting & FAQ

- **Connection breaks after 7 days:** Your Google OAuth app is still in `Testing` mode. Fill in the Home Page & Privacy Policy URLs with your GitHub fork links, click **Publish App** in Google Cloud **Audience**, then re-authorize via the Web Panel or `oryvexdt setup renew-oauth`.
- **Browser shows "This site can't be reached" on `127.0.0.1:1` in Step 2:** That is expected. Copy the full address-bar URL (`http://127.0.0.1:1/?state=...&code=...`) and paste it into Step 2 of the Web Panel.
- **Railway resets to "Not Configured" after redeploy:** Save `ORYVEXDT_EXIT_B64` from the panel into Railway **Variables** (or attach a Volume at `/data`).
- **`Google Drive is limiting requests`:** Leave the client connected while automatic backoff completes, reduce concurrent devices per account, or enable `Conserve Idle UDP` / TCP-only mode.

---

## 🛠️ Building & Testing from Source

```bash
# Build CLI, Exit server, and Cloud Web Panel
go build -o oryvexdt ./cmd/oryvexdt

# Run all Go core, CLI, and Web Panel tests
go vet ./...
go test -v ./internal/oryvexdt ./cmd/oryvexdt ./clients/ios/engine/...

# Run universal deploy kit tests (entrypoint, Base64, permissions, Web Panel mode)
sh deploy/test_deploy_kit.sh

# Build and test Kotlin Compose Desktop GUI (JDK 17+)
(cd clients/desktop && ./gradlew test createDistributable)

# Build and test Android APK (JDK 17+, Android SDK + NDK)
(cd clients/android && ./gradlew :app:testDebugUnitTest :app:assembleDebug)
```

---

## ⚖️ License & Usage Restrictions

Oryvex DriveTunnel is licensed under the **[GNU Affero General Public License v3.0 (AGPL-3.0)](LICENSE)** with **Section 7 Additional Terms & Brand Restrictions** (see [`LICENSE-RESTRICTIONS.md`](LICENSE-RESTRICTIONS.md) and [`NOTICE`](NOTICE)).

- **Strict Copyleft:** Any fork, modification, or network-hosted instance must remain open-source under **AGPL-3.0** and disclose its full corresponding source code.
- **No Cloning or Brand Reuse:** The names **Oryvex DriveTunnel**, **OryvexDT**, **Muvixo**, and all logos/icons are reserved. Removing attribution, re-uploading as your own project, or redistributing closed-source / commercial copies without written permission from **Muvixo (`TheMcping`)** is strictly prohibited.

---

<div align="center">
  <sub>Built with Go, Kotlin Compose &amp; SwiftUI · Created by <strong>Muvixo</strong></sub>
</div>
