<div align="center">

<picture>
  <img src=".github/readme/hero-en.svg" alt="OryvexVPN — Cross-Platform Anti-Censorship VPN" width="100%" />
</picture>

<br />

[![Release](https://img.shields.io/github/v/release/TheMcPing/OryvexVPN?style=for-the-badge&color=2563EB)](https://github.com/TheMcPing/OryvexVPN/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/TheMcPing/OryvexVPN/ci.yml?style=for-the-badge&label=CI)](https://github.com/TheMcPing/OryvexVPN/actions/workflows/ci.yml)
[![Mirror](https://img.shields.io/github/actions/workflow/status/TheMcPing/OryvexVPN/update-mirror.yml?style=for-the-badge&label=Mirror%20Sync)](https://github.com/TheMcPing/OryvexVPN/actions/workflows/update-mirror.yml)

**English** · [فارسی (Persian)](README.fa.md)

</div>

<p align="center">
  <img src=".github/readme/line.svg" alt="" width="100%" />
</p>

## Overview

**OryvexVPN** is a cross-platform, production-grade anti-censorship VPN client built with **1:1 feature parity** across **Android (`Kotlin + Jetpack Compose`)** and **Windows Desktop (`Electron + React` + Native Go Custom Installer)**, powered by unified Go networking cores (`Core/`).

This repository follows a **100% Pure-Source Architecture**: zero compiled binaries or runtime bundles are committed to Git. All core binaries (`sing-box`, `xray`, `tor`, `oryvex-direct`, `oryvex-pt`, `oryvex-free`, `wintun.dll`) are compiled, verified, and bundled automatically by **GitHub Actions** when producing release APK/AAB and Windows Installer packages.

---

## Core Engines

<table>
  <tr>
    <td width="50%" valign="top">
      <img src=".github/readme/engine-direct.svg" alt="OryvexVPN Direct" width="100%" />
      <br /><br />
      <strong>5-Lane Concurrent Engine:</strong>
      <ul>
        <li><strong>H2V4:</strong> MASQUE HTTP/2 over IPv4 (port 443) with SNI rotation &amp; TLS fragmentation.</li>
        <li><strong>H2V6:</strong> MASQUE HTTP/2 over IPv6 (automatically skipped on IPv4-only networks).</li>
        <li><strong>H3 / H3Scout:</strong> MASQUE over UDP/QUIC with STUN opener.</li>
        <li><strong>XHope:</strong> 5-prefix NAT64 IPv6 embedding over shared H2/H3 carrier.</li>
        <li><strong>WireGuard C6:</strong> Direct UDP WireGuard with <code>stun-c0</code> anti-DPI noise profile &amp; persistent per-ISP <strong>Endpoint Cache</strong> (zero blocking 7,112-candidate scans).</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <img src=".github/readme/engine-tor.svg" alt="Smart Tor Engine" width="100%" />
      <br /><br />
      <strong>5-Layer Smart Tor Engine:</strong>
      <ul>
        <li><strong>Multi-Wave Racing (Waves 1–5):</strong> Races 8–16 WebTunnel + 3–4 obfs4 + 2 Snowflake bridges in parallel.</li>
        <li><strong>TLS ClientHello Fragmentation:</strong> Local SOCKS5 fragmenter (<code>oryvex-pt</code> / <code>TorFragmentProxy</code>) bypasses SNI DPI on WebTunnel.</li>
        <li><strong>Per-ISP Scoring &amp; Cooldown:</strong> Ranks working bridges per network and places failing bridges on a 30-minute cooldown after 2 failures.</li>
        <li><strong>Curated Mirror Pipeline:</strong> Live HTTPS-verified WebTunnel, obfs4, and AMP-cache Snowflake pools synced every 6 hours into <code>Mirror/tor-bridges.{json,txt}</code>.</li>
        <li><strong>True Exit Country Detection:</strong> Filters Cloudflare's <code>T1</code> marker so real GeoIP resolves the true exit country, falling back cleanly to localized <em>Tor Network</em>.</li>
      </ul>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src=".github/readme/engine-xray.svg" alt="sing-box & Xray" width="100%" />
      <br /><br />
      <strong>Full Protocol &amp; Subscription Support:</strong>
      <ul>
        <li>VLESS, VMess, Trojan, Shadowsocks, Hysteria2, TUIC, and WireGuard.</li>
        <li>Per-App split tunneling (Android <code>VpnService</code> &amp; Windows Packet Filter driver).</li>
        <li>Country bypass routing (Iran, Russia, China), FakeIP / Real-IP DNS, and Real Connectivity verification.</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <img src=".github/readme/engine-free.svg" alt="Free Ways & Multi-Hop" width="100%" />
      <br /><br />
      <strong>Built-In Free Ways &amp; Multi-Hop Relay:</strong>
      <ul>
        <li>Free WARP, Psiphon, Lantern, Proton VPN, VeePN, 1VPN, VPN Gate, Firefox VPN, and Tor.</li>
        <li>Automatic per-network way learning &amp; multi-hop chaining (e.g., WARP → Psiphon or WARP → VeePN).</li>
        <li>Localized in <strong>English</strong>, <strong>Persian (فارسی)</strong>, <strong>Russian (Русский)</strong>, and <strong>Chinese (简体中文)</strong> with strict locale-matched numerals.</li>
      </ul>
    </td>
  </tr>
</table>

---

## Repository Structure

```text
OryvexVPN/
├── Android/                  # Native Android app (Kotlin + Jetpack Compose + Material 3)
├── Windows/                  # Windows Desktop app (Electron + React + Vite + Tailwind)
│   ├── native/setup/         # Native Go + WebView2 Custom Installer (OryvexVPN Setup)
│   ├── native/perapp/        # Windows Packet Filter per-app router (Go)
│   └── build/installer.nsh   # NSIS upgrade & driver lifecycle hooks
├── Core/                     # Shared Go networking cores
│   ├── oryvex-direct/        # 5-Lane OryvexVPN Direct prober & NAT64/stun-c0 helper
│   ├── oryvex-pt/            # SOCKS5 TLS ClientHello fragmenter & Pluggable Transport helper
│   ├── free/                 # VeePN, 1VPN, VPN Gate & Tor bridge tester
│   ├── hello/                # TLS ClientHello obfuscation relay
│   └── lantern/              # Lantern core wrapper
├── Mirror/                   # Curated lists (tor-bridges.json/txt, sni.txt, warp.txt, etc.)
├── Scripts/                  # Mirror sync & verification test suite (Python)
├── Assets/                   # Brand icons, multi-size .ico, 264 country SVG flags, Vazirmatn fonts
└── .github/workflows/        # Automated CI, Mirror sync, and Release packaging
```

---

## Building from Source

### Android
```bash
cd Android
./gradlew :app:assembleRelease
```

### Windows Desktop + Custom Installer
```bash
cd Windows
npm ci
node scripts/fetch-core.mjs
npm run build
npm run dist
```

### Mirror Sync & Unit Tests
```bash
python3 Scripts/sync_mirror.py --tor-only
python3 Scripts/test_sync_mirror.py
```

---

## License

Released under the [LICENSE](LICENSE) included in this repository.
