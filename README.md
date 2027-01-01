<div align="center">
  <img src=".github/readme/hero-en.jpg" alt="OryvexVPN — Resilient Multi-Engine Anti-Censorship VPN" width="100%" />
</div>

<div align="center">
  <br />
  <a href="https://github.com/TheMcPing/OryvexVPN/releases"><img src=".github/readme/badge-download.png" alt="Download Latest Release" height="56" /></a>&nbsp;&nbsp;
  <a href="#download"><img src=".github/readme/badge-platforms.png" alt="Platforms: Android &amp; Windows" height="56" /></a>&nbsp;&nbsp;
  <a href="LICENSE"><img src=".github/readme/badge-license.png" alt="License: GPL-3.0" height="56" /></a>&nbsp;&nbsp;
  <a href="https://t.me/oryvexprojects"><img src=".github/readme/badge-telegram.png" alt="Telegram @oryvexprojects" height="56" /></a>
  <br /><br />
  <b>English</b> · <a href="README.fa.md">فارسی (Persian)</a>
</div>

<br />

<div align="center">
  <img src=".github/readme/line.svg" alt="" width="100%" />
</div>

## What is OryvexVPN?

**OryvexVPN** is a free, open-source, multi-engine anti-censorship VPN built for **Android** and **Windows** — designed to stay connected on heavily restricted networks where ordinary VPNs fail.

Whether you want **zero-config instant access** through built-in resilient networks or **full power-user control** over custom VLESS, Reality, VMess, Trojan, Hysteria2, TUIC, SOCKS, and multi-hop chains, OryvexVPN combines every major circumvention engine into one fast, modern, privacy-first application.

---

## Core Anti-Censorship Engines

<table>
  <tr>
    <td width="50%" valign="top">
      <img src=".github/readme/engine-direct.jpg" alt="OryvexVPN Direct — 5-Method WARP Engine" width="100%" />
      <br /><br />
      <b>5-Lane Concurrent WARP Engine</b>
      <ul>
        <li><b>H2V4 &amp; H2V6:</b> MASQUE over HTTP/2 (port 443) with SNI rotation &amp; TLS fragmentation.</li>
        <li><b>QUIC H3 / H3Scout:</b> Low-latency HTTP/3 over UDP with STUN opener.</li>
        <li><b>XHope:</b> 5-prefix NAT64 IPv6 embedding over shared H2/H3 carriers.</li>
        <li><b>WireGuard C6:</b> Direct UDP with <code>stun-c0</code> anti-DPI noise &amp; persistent per-ISP endpoint caching.</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <img src=".github/readme/engine-tor.jpg" alt="Smart Tor Wave Engine" width="100%" />
      <br /><br />
      <b>5-Layer Smart Tor Orchestration</b>
      <ul>
        <li><b>Multi-Wave Racing (Waves 1–5):</b> Races WebTunnel, obfs4, and Snowflake bridges in parallel for fast bootstrap.</li>
        <li><b>TLS ClientHello Fragmentation:</b> Local SOCKS5 fragmenter bypasses SNI DPI on WebTunnel bridges.</li>
        <li><b>Per-ISP Scoring &amp; Cooldown:</b> Prioritizes working bridges per network and cools down failing ones automatically.</li>
        <li><b>Live Curated Bridge Pools:</b> HTTPS-verified WebTunnel, obfs4, and AMP-cache Snowflake pools refreshed automatically.</li>
      </ul>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src=".github/readme/engine-xray.jpg" alt="Xray & sing-box Core" width="100%" />
      <br /><br />
      <b>Dual-Core Proxy &amp; Subscription Engine</b>
      <ul>
        <li><b>Every Modern Protocol:</b> VLESS, Reality, VMess, Trojan, Shadowsocks, Hysteria2, TUIC, SOCKS4/5, and HTTP/HTTPS.</li>
        <li><b>Smart Auto-Routing:</b> Automatically runs links on sing-box or hands Xray-only transports (xHTTP, fragments) to Xray seamlessly.</li>
        <li><b>Subscriptions &amp; Public Nodes:</b> Auto-updating subscriptions, instant country flags, latency probing, and real connectivity verification.</li>
        <li><b>Built-in Clean IP Scanner:</b> Find low-latency clean Cloudflare &amp; WARP endpoints directly inside the app.</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <img src=".github/readme/engine-free.jpg" alt="Built-in Free Ways" width="100%" />
      <br /><br />
      <b>Zero-Config Built-in Free Transports</b>
      <ul>
        <li><b>Multiple Independent Networks:</b> Psiphon (52+ countries), Lantern, Proton VPN (your account), Firefox VPN, VeePN, 1VPN, and VPN Gate.</li>
        <li><b>Pro Multi-Hop Chaining:</b> Chain transports together (for example, Tor or your own server through WARP) for extra resilience.</li>
        <li><b>Automatic Failover:</b> Real 5-attempt connectivity checks detect silent drops and recover automatically.</li>
        <li><b>Live Mirror Sync:</b> Fresh public configs, bridges, SNI lists, and server lists synced via multi-CDN mirrors.</li>
      </ul>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src=".github/readme/engine-orydrive.jpg" alt="OryDrive — Encrypted Google Drive Tunnel" width="100%" />
      <br /><br />
      <b>OryDrive (Encrypted Google Drive Tunnel)</b>
      <ul>
        <li><b>Full TCP &amp; UDP Tunneling:</b> Routes encrypted traffic over Google Drive API using your own <code>client.oryvexdt</code> profile.</li>
        <li><b>uTLS &amp; Domain Fronting:</b> Browser TLS fingerprints (Chrome, Firefox, Safari, iOS, Random), custom Front SNI, and SNI auto-rotation.</li>
        <li><b>Anti-DPI &amp; Edge IP Scanner:</b> Built-in Google Edge IP scanner, TLS ClientHello fragmentation, and 5 smart route modes (Auto, Front, Edge, Stealth, Direct).</li>
        <li><b>Multi-Hop Ready:</b> Chain <b>WARP → OryDrive</b>, <b>OryDrive → WARP</b>, or route your own configs directly through OryDrive.</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <img src=".github/readme/engine-nimbex.jpg" alt="Nimbex — Serverless Google Apps Script Relay" width="100%" />
      <br /><br />
      <b>Nimbex (Serverless Apps Script Relay)</b>
      <ul>
        <li><b>Zero-Server Deployment:</b> Runs over your own Google Apps Script Web App (<code>Code.gs</code>) protected by a 256-bit shared secret.</li>
        <li><b>Multi-Endpoint Failover:</b> Add multiple <code>/exec</code> relay URLs for automatic rotation and uninterrupted access.</li>
        <li><b>Anti-DPI Controls:</b> Edge IP pinning, custom SNI override, TLS fragmentation, and optional local HTTPS CA proxy.</li>
        <li><b>Multi-Hop Ready:</b> Combine <b>WARP → Nimbex</b> or <b>Nimbex → WARP</b> on both Windows and Android.</li>
      </ul>
    </td>
  </tr>
</table>

<br />

## Designed for Android & Windows

<div align="center">
  <img src=".github/readme/platforms-showcase.jpg" alt="OryvexVPN Cross-Platform Features" width="100%" />
</div>

<br />

- **Per-App Split Tunneling:** Choose exactly which apps go through the VPN, bypass directly, or hand off to another VPN adapter (Windows & Android).
- **LAN / Hotspot Sharing & Remote Share:** Share your active VPN tunnel across local Wi-Fi/Hotspot devices with one tap and instant QR code pairing.
- **20 Handcrafted Themes & 4 Full Languages:** Complete native support for **English**, **Persian (فارسی RTL with Vazirmatn)**, **Russian (Русский)**, and **Chinese (简体中文)**.
- **Discord Rich Presence (RPC):** Optionally display live connection status, protocol, country, and session timer on your Discord profile (Android & Windows) — never exposing your IP address.
- **Privacy-First & No Telemetry:** Zero tracking, zero analytics, zero ads, and local-only storage for all credentials, tokens, and routing rules.

<br />

## Download

Grab the latest signed **Android APK** (`arm64-v8a`, `armeabi-v7a`, `x86_64`) and **Windows x64 Installer** directly from [**GitHub Releases**](https://github.com/TheMcPing/OryvexVPN/releases).

<br />

## License & Credits

- **Creator:** Created by **Muvixo**
- **Official Telegram Channel:** [@oryvexprojects](https://t.me/oryvexprojects)
- **License:** Released under the [**GNU General Public License v3.0 (GPL-3.0)**](LICENSE). Free to use, inspect, share, and improve.

<br />

<div align="center">
  <a href="https://t.me/oryvexprojects">
    <img src=".github/readme/footer-muvixo.jpg" alt="OryvexVPN — Created by Muvixo • GPL-3.0" width="100%" />
  </a>
</div>
