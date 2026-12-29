# OryvexVPN Active Mirror (`TheMcPing/OryvexVPN/Mirror`)

Every file in this folder is **actively refreshed every 6 hours** by `.github/workflows/update-mirror.yml` (`Scripts/sync_mirror.py`) and consumed exclusively by OryvexVPN Windows & Android clients:

| File | Purpose |
| :--- | :--- |
| `vpngate-servers.csv` | Live VPN Gate server list (CSV format parsed directly by `Core/free/vpngate.go`) |
| `veepn-servers.json` | Live VeePN free locations & endpoints |
| `opera-servers.json` | Live Opera VPN regional gateways & locations |
| `lantern-servers.json` / `lantern-countries.json` | Live Lantern server pool & country list |
| `tor-bridges.json` | Live Tor Moat circumvention bridges (obfs4 / snowflake) |
| `warp-accounts.txt` / `warp-countries.json` | WARP starter accounts + 13 full-speed & 24 Psiphon exit countries |
| `public-configs.txt` | Deduplicated multi-protocol public proxy configs |
| `sni.txt` | Clean Cloudflare SNI hostnames |
| `cloudflare-ip-ranges.json` | Cloudflare CDN IPv4/IPv6 & WARP CIDR ranges |
| `discord-rpc.json` | Discord Rich Presence branding & buttons config |
| `mirror-manifest.json` | Live sync metadata, timestamps & counts |
