<div align="center">
  <img src="Assets/brand/oryvex-logo.svg" alt="OryvexVPN" width="132" />
  <h1>OryvexVPN</h1>
  <p><strong>Censorship-Resilient Cross-Platform VPN for Windows &amp; Android</strong></p>
  <p><em>Created by Muvixo</em></p>

  <p>
    <a href="https://github.com/TheMcPing/OryvexVPN/releases"><img src="https://img.shields.io/github/v/release/TheMcPing/OryvexVPN?style=for-the-badge&color=2563EB&label=Release" alt="Latest Release" /></a>
    <a href="https://github.com/TheMcPing/OryvexVPN/actions/workflows/windows.yml"><img src="https://img.shields.io/github/actions/workflow/status/TheMcPing/OryvexVPN/windows.yml?style=for-the-badge&label=Windows" alt="Windows Build" /></a>
    <a href="https://github.com/TheMcPing/OryvexVPN/actions/workflows/android.yml"><img src="https://img.shields.io/github/actions/workflow/status/TheMcPing/OryvexVPN/android.yml?style=for-the-badge&label=Android" alt="Android Build" /></a>
    <a href="https://github.com/TheMcPing/OryvexVPN/actions/workflows/update-mirror.yml"><img src="https://img.shields.io/github/actions/workflow/status/TheMcPing/OryvexVPN/update-mirror.yml?style=for-the-badge&color=10B981&label=Mirror%206h%20Sync" alt="Mirror Sync" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/License-Proprietary-EF4444?style=for-the-badge" alt="Proprietary License" /></a>
  </p>

  <p>
    <a href="README.fa.md"><strong>🇮🇷 مطالعه نسخه فارسی (Persian README)</strong></a> •
    <a href="https://github.com/TheMcPing/OryvexVPN/releases">Download</a> •
    <a href="#features">Features</a> •
    <a href="#mirror-architecture">Mirror Sync</a> •
    <a href="#building-from-source">Build Guide</a> •
    <a href="LICENSE">License</a>
  </p>
</div>

## Overview

**OryvexVPN** is a unified, modern VPN suite engineered for **Windows** and **Android** inside a single monorepo. It combines multi-engine routing (`sing-box`, `Xray-core`, `WireGuard/WARP`, `Psiphon`, `Tor`, `Lantern`, `ProtonVPN`), per-app split tunneling, a built-in **Cloudflare Clean IP Scanner**, **Remote Share**, **20 signature dark themes**, and an **exclusive 6-hour automated `Mirror/` architecture** so clients never depend on blocked upstream APIs.

## Features

| Capability | Windows (`Electron + React + TS`) | Android (`Kotlin + Compose`) |
| :--- | :---: | :---: |
| **Protocols** (VLESS, VMess, Trojan, SS, Hysteria2, TUIC, Reality, xhttp) | ✅ | ✅ |
| **WARP & Psiphon Full Exit Countries** (13 WARP + 24 Psiphon regions) | ✅ | ✅ |
| **Exclusive `Mirror/` Sourcing** (`TheMcPing/OryvexVPN/main/Mirror/`) | ✅ | ✅ |
| **20 Signature OryvexVPN Themes** (Dark Obsidian + Live Accent Engine) | ✅ | ✅ |
| **Advanced Connection Settings** (MTU, Timeout, TFO, Mux, TLS Fragment, DNS, Kill Switch) | ✅ | ✅ |
| **Built-in Cloudflare & WARP IP Scanner** (RTT, Jitter, Loss + One-Click Apply) | ✅ | ✅ |
| **Remote Share** (LAN / Hotspot / Tailscale / Quick Tunnel + Auth + QR) | ✅ | ✅ |
| **Smart SweetAlert Diagnostics** (TUN conflicts, DoH blocks, DNS hijacking) | ✅ | ✅ |
| **Per-App Split Tunneling** (All Installed + Running Windows Apps / Android Packages) | ✅ | ✅ |
| **Full Localization** (English, Persian with `۰-۹` digits + Vazirmatn, Russian, Chinese) | ✅ | ✅ |
| **Custom Frameless Window, Custom Dark Tray Popup & Custom Setup Installer** | ✅ | — |
| **Discord Rich Presence (RPC)** | ✅ | Oryvex Option |

## Mirror Architecture

OryvexVPN never queries third-party upstream endpoints directly from end-user devices:

1. **Automated 6-Hour Workflow** (`.github/workflows/update-mirror.yml`): Runs every 6 hours (`cron: '0 */6 * * *'`) and on manual dispatch via `Scripts/sync_mirror.py`.
2. **Centralized `Mirror/` Pool**: Refreshes `public-configs.txt`, `cloudflare-ip-ranges.json`, `sni.txt`, `warp-countries.json`, `discord-rpc.json`, and `mirror-manifest.json`, validating all JSON before committing.
3. **Resilient Dual-CDN Client Fetch**: Both Windows (`mirror.ts`) and Android (`MirrorClient.kt`) load exclusively from `https://raw.githubusercontent.com/TheMcPing/OryvexVPN/main/Mirror/` with automatic `cdn.jsdelivr.net` fallback.

## Repository Layout

```text
OryvexVPN/
├── Windows/             # Electron + React + TypeScript desktop app & custom Go/WebView2 Setup Installer
├── Android/             # Kotlin + Jetpack Compose mobile app (libbox + Xray + Aether + Lantern)
├── Core/                # Shared core definitions & native Go helpers
├── Assets/              # Single Source of Truth: OryvexVPN logos, icons, flags & Vazirmatn fonts
├── Mirror/              # Auto-synced server pools, country catalogs, SNI & Cloudflare CIDRs (every 6h)
├── Scripts/             # Mirror synchronization automation (sync_mirror.py)
├── .github/workflows/   # CI/CD pipelines (windows.yml, android.yml, release.yml, update-mirror.yml)
└── LICENSE              # Strict Proprietary License (All Rights Reserved — Muvixo)
```

## Building from Source

### Windows (`OryvexVPN Setup.exe`)
Requires **Node.js 22+**, **Go 1.26+** (for the custom OryvexVPN Setup wrapper), and Windows x64.

```bash
cd Windows
npm ci
npm run fetch-core
npm run typecheck
npm run dist
```

### Android (`APK`)
Requires **JDK 17**, **Android SDK (API 34+)**, **Android NDK r28**, and **Gradle 9.7.0**.

```bash
cd Android
gradle --no-daemon :app:assembleRelease
```

## License

**Copyright © 2026 Muvixo. All Rights Reserved.**  
OryvexVPN is proprietary software. Copying, rebranding, modifying, forking for distribution, or redistributing any part of this repository without prior express written permission from **Muvixo** is strictly prohibited. See [`LICENSE`](LICENSE) for full terms.
