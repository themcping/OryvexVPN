<div align="center">

<img src="Windows/resources/icon.png" alt="OryvexVPN Logo" width="112" height="112" />

# OryvexVPN (اوریوکس وی‌پی‌ان)

**Next-Generation Cross-Platform Anti-Censorship VPN Client for Windows & Android**  
*Created by **Muvixo** · Built for Speed, Resilience, and Clean Design*

[![CI Audit & Build](https://github.com/TheMcPing/OryvexVPN/actions/workflows/ci.yml/badge.svg)](https://github.com/TheMcPing/OryvexVPN/actions/workflows/ci.yml)
[![Live Mirror Sync](https://github.com/TheMcPing/OryvexVPN/actions/workflows/update-mirror.yml/badge.svg)](https://github.com/TheMcPing/OryvexVPN/actions/workflows/update-mirror.yml)
[![Latest Release](https://img.shields.io/github/v/release/TheMcPing/OryvexVPN?color=2563EB&label=Release)](https://github.com/TheMcPing/OryvexVPN/releases/latest)
[![Platform](https://img.shields.io/badge/Platform-Windows%20%7C%20Android-111827?logo=windows&logoColor=60A5FA)](#platforms)
[![Languages](https://img.shields.io/badge/Languages-EN%20%7C%20%D9%81%D8%A7%D8%B1%D8%B3%DB%8C%20%7C%20RU%20%7C%20%E4%B8%AD%E6%96%87-2563EB)](#multi-language-and-typography)
[![Telegram](https://img.shields.io/badge/Telegram-%40oryvexprojects-229ED9?logo=telegram&logoColor=white)](https://t.me/oryvexprojects)

</div>

---

## Overview

**OryvexVPN** is a unified monorepo housing the native **Windows Desktop** (Electron + React + TypeScript + Go Installer) and **Android** (Kotlin + Jetpack Compose + `libbox`) VPN clients, backed by a fully automated **Live Mirror** pipeline (`Mirror/` + jsDelivr CDN).

Designed from the ground up with a **flat Slate-Dark aesthetic** (`#0B0F17`, `#111827`, `#131B2E`, `#1E293B`), **20 dynamic themes**, silky **IN/OUT animations** across every screen, modal, toast, and collapsible drawer, and built-in **anti-censorship transports**, OryvexVPN works reliably even under heavy DPI and strict network filtering.

---

## Key Features

### Multi-Protocol & Built-in Free Connections
- **Full Proxy & Tunnel Protocol Support**: `VLESS` (Reality / Vision / WS / gRPC / HTTPUpgrade / XHTTP), `VMess`, `Trojan`, `Shadowsocks`, `Hysteria2`, `TUIC`, `WireGuard`, `SSH`, and `oryvex://` share links.
- **Dual Routing Engines**: Seamless switching between high-performance routing cores per server, with automatic engine selection.
- **Built-in Resilient Free Ways**:
  - **Free WARP (MASQUE / WireGuard)** with automatic clean SNI discovery, WARP Speed Finder, and multi-way racing.
  - **Tor** (Direct, Snowflake, WebTunnel, obfs4, and custom user bridges).
  - **Lantern**, **Psiphon**, **Opera VPN**, **VeePN**, and **Firefox VPN**.
  - **Multi-Hop Chaining & Relay**: Chain any personal config through a built-in free relay (e.g., `Lantern → VLESS` or `WARP → Config`) to bypass strict ISP filtering.
- **Smart Split Tunneling**:
  - **Windows**: `Per-App`, `Full VPN (TUN)`, `System Proxy`, and `Proxy Only` (`SOCKS5 / HTTP` on `127.0.0.1:2080`).
  - **Android**: Per-app include/exclude routing, automatic Iranian domain/IP direct bypass, and Quick Settings Tile.

### Cloudflare & WARP Clean IP Scanner
- **Real UDP + TCP Edge Probing**: Uses RFC 5389 STUN UDP probes for WARP ports (`2408`, `500`, `1701`, `4500`) with automatic TCP `443` edge-RTT fallback and curated Cloudflare `/24` edge subnets.
- **One-Click Auto Scan Endpoint**: Available directly from the top header on both Windows and Android — scans, ranks by packet loss & latency, and applies the fastest endpoint automatically.

### Dedicated Remote Share Section (Windows & Android)
- Share your active OryvexVPN tunnel with phones, TVs, or other PCs from the dedicated **Remote Share** tab:
  - **Internet Tunnel**: Share anywhere globally via Cloudflare Quick Tunnel.
  - **Custom Relay / Tailscale**: Share via your public IP, DDNS, or Tailscale host.
  - **LAN / Hotspot**: Instant local Wi-Fi proxy sharing with QR code + one-click `SOCKS5`, `HTTP`, and `oryvex-share://` links.
  - **Built-in Auth**: Optional `oryvex` username + auto-generated secure password with one-click regeneration.

### Crafted UI, 20 Dynamic Themes & Smooth IN/OUT Animations
- **Flat Slate-Dark Architecture**: Zero messy gradients, zero neon glow — crisp cards, top pill navigation + bottom live telemetry bar on Windows, and dedicated full-width dock on Android.
- **20 Instant Live Themes**: Switching themes immediately recolors every button, icon, active nav pill, badge, switch, and power control without interrupting or restarting an active VPN connection.
- **Custom Pill SweetAlerts & Animated Modals**: Pill-shaped dark slate toasts (`#131B2E` + crisp circular status icons) and custom animated modals with smooth cubic-bezier **IN & OUT** transitions (zero default OS/Material `AlertDialog` popups).
- **Smooth Collapsible Drawers**: Every subscription group, server details drawer, and accordion smoothly expands and collapses in both directions.
- **Discord Rich Presence**: Displays live connection state, exit country flag, elapsed timer, and custom `oryvex_logo` / `status_disconnected` art assets.

### Multi-Language & Universal Typography
- **4 Full Languages**: **English (`en`)**, **فارسی (`fa` — full RTL + localized Persian digits)**, **Русский (`ru`)**, and **简体中文 (`zh`)**.
- **Simultaneous Multi-Script Font Stack**: Bundles `Geist`, `Geist Mono`, and all 4 weights of `Vazirmatn` (`Regular`, `Medium`, `SemiBold`, `Bold`) offline. Even when English, Russian, or Chinese is selected, Persian server names, subscription titles, and notifications render cleanly in **Vazirmatn** with zero broken ligatures.

---

## Monorepo Architecture

```text
OryvexVPN/
├── Windows/                     # Windows Desktop App (Electron + React + TS + Vite)
│   ├── src/main/                # Core manager, WARP, Tor, CF Scanner, Remote Share, Discord RPC, Updater
│   ├── src/preload/             # Secure IPC bridge (window.oryvex)
│   ├── src/renderer/            # React UI, 20 themes, i18n (EN/FA/RU/ZH), SweetAlerts, Custom Modals
│   └── native/setup/            # Native Go Windows Installer with 4-language flat UI
├── Android/                     # Android App (Kotlin + Jetpack Compose + Material3 + libbox)
│   └── app/src/main/
│       ├── java/com/muvixo/oryvexvpn/   # VPN service, WARP, Fox, CfScanner, RemoteShare, UI
│       └── res/                         # Vectors, adaptive icons, values-{fa,ru,zh-rCN}
├── Assets/                      # Shared brand assets: Vazirmatn & Geist fonts, flags, logos, sni.txt
├── Core/                        # Shared core definitions & configuration helpers
├── Mirror/                      # Automated 3h live feeds: SNI list, WARP endpoints, CF CIDRs, public configs
├── Scripts/                     # Mirror refresh & automation scripts
└── .github/workflows/
    ├── ci.yml                   # Full CI: branding, fonts, icons, i18n, TS/Vite build & Kotlin compile
    ├── update-mirror.yml        # Unified 3-hour Live Mirror pipeline + jsDelivr CDN purge
    ├── build-windows.yml        # Automated Windows NSIS / Go Setup release builds
    └── build-android.yml        # Automated signed Android ABI & Universal APK builds
```

---

## Development & Building

### Prerequisites
- **Windows Desktop**: Node.js `22+`, npm, and Go `1.22+` (for the native installer).
- **Android**: JDK `17`, Android SDK (API 35/36), Gradle Wrapper (`./gradlew`).

### Run Windows App Locally
```bash
cd Windows
npm ci
npm run dev
```

### Build Windows Production Bundle
```bash
cd Windows
npx tsc --noEmit
npx electron-vite build
```

### Build Android Debug / Release APK
```bash
cd Android
./gradlew syncSharedAssets syncSharedRes :app:assembleDebug
```

---

## Automated Live Mirror & CI/CD

- **`ci.yml`**: Runs on every push and pull request to verify bundled fonts (`Vazirmatn` + `Geist`), app icons, zero raw `AlertDialog`s, complete 4-language XML/TS dictionaries, Windows TypeScript/Vite compilation, and Android Kotlin compilation.
- **`update-mirror.yml`**: Runs automatically every **3 hours** (and on manual dispatch) in 3 parallel jobs (`update-sni`, `update-configs-warp`, `update-live-feeds`), commits atomically to `Mirror/`, and purges jsDelivr CDN caches so clients always receive fresh endpoints.

---

## Community & Updates

- **Official Telegram Channel**: [@oryvexprojects](https://t.me/oryvexprojects)
- **Releases & Downloads**: [GitHub Releases](https://github.com/TheMcPing/OryvexVPN/releases/latest)
- **Issue Tracker**: [GitHub Issues](https://github.com/TheMcPing/OryvexVPN/issues)

---

## License

**OryvexVPN** — Created by **Muvixo** (`https://github.com/TheMcPing/OryvexVPN`).  
All Rights Reserved. Unauthorized copying, rebranding, or redistribution without written permission is prohibited.
