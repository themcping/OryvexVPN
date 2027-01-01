#!/usr/bin/env python3
"""
OryvexVPN Unified Live Mirror Sync Script
-----------------------------------------
Refreshes EVERY server list, location catalog, curated Tor bridge pool, SNI list,
and IP range used by OryvexVPN Android & Windows clients:
  - Lantern (lantern-servers.json, lantern-countries.json) via live radiance probe
  - Psiphon (psiphon-countries.json)
  - VeePN (veepn-servers.json) via /v3/launch + /v3/location/extension + /v3/server/list
  - OneVPN (onevpn-servers.json) via /api/get_proxy_servers/
  - VPN Gate (vpngate-servers.csv, vpngate-places.json) via vpngate API
  - Tor Bridges (tor-bridges.json & tor-bridges.txt) via Tor Moat (builtin + defaults + settings)
    + OnionHop WebTunnel collector + concurrent 5s HTTPS health check (up to 80 WebTunnel, 7+ obfs4,
    Snowflake CDN77 + Google AMP cache rendezvous)
  - WARP Starter Accounts & Countries (warp-accounts.txt, warp-countries.json)
  - Public Proxy Configs (public-configs.txt)
  - Clean SNI List (sni.txt)
  - Cloudflare & WARP IP Ranges (cloudflare-ip-ranges.json)
  - Mirror Manifest (mirror-manifest.json)
"""

from __future__ import annotations

import argparse
import base64
import concurrent.futures
import csv
import datetime
import io
import json
import os
import re
import socket
import ssl
import sys
import time
import urllib.parse
import urllib.request
import uuid
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
MIRROR_DIR = REPO_ROOT / "Mirror"
LANTERN_SYNC_DIR = Path(os.environ.get("LANTERN_SYNC_DIR", "/tmp/lantern-sync"))
FREE_SYNC_DIR = Path(os.environ.get("FREE_SYNC_DIR", "/tmp/free-sync"))

UA = os.environ.get(
    "ORYVEX_USER_AGENT",
    "Mozilla/5.0 (compatible; Google-Agent; +https://developers.google.com/crawling/docs/crawlers-fetchers/google-agent)",
)
TIMEOUT = 25

PUBLIC_CONFIG_SOURCES = [
    "https://raw.githubusercontent.com/barry-far/V2ray-Config/main/All_Configs_Sub.txt",
    "https://raw.githubusercontent.com/yebekhe/TVC/main/subscriptions/xray/normal/mix",
    "https://raw.githubusercontent.com/mahdibland/V2RayAggregator/master/sub/sub_merge.txt",
    "https://raw.githubusercontent.com/Epodonios/v2ray-configs/main/All_Configs_Sub.txt",
]
SNI_SOURCES = [
    "https://raw.githubusercontent.com/TheMcPing/OryvexVPN/main/Assets/sni.txt",
    "https://raw.githubusercontent.com/TheMcPing/OryvexVPN/main/Mirror/sni.txt",
]
WARP_ACCOUNT_SOURCES = [
    "https://raw.githubusercontent.com/TheMcPing/OryvexVPN/main/Mirror/warp.txt",
]
VPNGATE_URLS = [
    "https://www.vpngate.net/api/iphone/",
    "https://download.vpngate.jp/api/iphone/",
]
VEEPN_HOSTS = ["antpeak.com", "hibchr.com", "hisball.com", "bitphox.com", "freloop.com", "tronlit.com", "tronyza.com"]
ONEVPN_HOSTS = ["1vpn.org", "cloudfactcdn.com", "cloudlogcdn.com", "1vpn.co", "onevpn.com"]
VALID_SCHEMES = ("vless://", "vmess://", "trojan://", "ss://", "hy2://", "hysteria2://", "tuic://")

TOR_MOAT_BUILTIN = "https://bridges.torproject.org/moat/circumvention/builtin"
TOR_MOAT_DEFAULTS = "https://bridges.torproject.org/moat/circumvention/defaults"
TOR_MOAT_SETTINGS = "https://bridges.torproject.org/moat/circumvention/settings"
TOR_ONIONOO_EXITS_URL = "https://onionoo.torproject.org/details?running=true&flag=Exit&fields=country,country_name,observed_bandwidth"
TOR_EXCLUDED_CODES = {"A1", "A2", "O1", "ZZ", "EU", "AP", "IR"}

# Verified baseline of countries with active Tor Exit relays (used as fallback if Onionoo is unreachable)
TOR_EXIT_BASELINE: list[tuple[str, str]] = [
    ("DE", "Germany"),
    ("NL", "Netherlands"),
    ("US", "United States"),
    ("FR", "France"),
    ("SE", "Sweden"),
    ("CH", "Switzerland"),
    ("AT", "Austria"),
    ("GB", "United Kingdom"),
    ("PL", "Poland"),
    ("RO", "Romania"),
    ("FI", "Finland"),
    ("CA", "Canada"),
    ("LU", "Luxembourg"),
    ("NO", "Norway"),
    ("CZ", "Czechia"),
    ("ES", "Spain"),
    ("IT", "Italy"),
    ("BE", "Belgium"),
    ("DK", "Denmark"),
    ("IE", "Ireland"),
    ("BG", "Bulgaria"),
    ("HU", "Hungary"),
    ("LT", "Lithuania"),
    ("LV", "Latvia"),
    ("EE", "Estonia"),
    ("SK", "Slovakia"),
    ("SI", "Slovenia"),
    ("HR", "Croatia"),
    ("RS", "Serbia"),
    ("MD", "Moldova"),
    ("UA", "Ukraine"),
    ("PT", "Portugal"),
    ("GR", "Greece"),
    ("IS", "Iceland"),
    ("CY", "Cyprus"),
    ("MT", "Malta"),
    ("AL", "Albania"),
    ("BA", "Bosnia and Herzegovina"),
    ("MK", "North Macedonia"),
    ("ME", "Montenegro"),
    ("JP", "Japan"),
    ("SG", "Singapore"),
    ("HK", "Hong Kong"),
    ("TW", "Taiwan"),
    ("KR", "South Korea"),
    ("AU", "Australia"),
    ("NZ", "New Zealand"),
    ("IN", "India"),
    ("ID", "Indonesia"),
    ("MY", "Malaysia"),
    ("TH", "Thailand"),
    ("VN", "Vietnam"),
    ("PH", "Philippines"),
    ("BR", "Brazil"),
    ("MX", "Mexico"),
    ("AR", "Argentina"),
    ("CL", "Chile"),
    ("CO", "Colombia"),
    ("PE", "Peru"),
    ("PA", "Panama"),
    ("CR", "Costa Rica"),
    ("UY", "Uruguay"),
    ("ZA", "South Africa"),
    ("IL", "Israel"),
    ("AE", "United Arab Emirates"),
    ("TR", "Turkey"),
    ("GE", "Georgia"),
    ("AM", "Armenia"),
    ("KZ", "Kazakhstan"),
    ("NG", "Nigeria"),
    ("KE", "Kenya"),
    ("EG", "Egypt"),
    ("MA", "Morocco"),
]
ONIONHOP_WEBTUNNEL_URLS = [
    "https://raw.githubusercontent.com/center2055/OnionHop-Bridges-Collector/main/bridge/webtunnel_tested.txt",
    "https://raw.githubusercontent.com/center2055/OnionHop-Bridges-Collector/main/bridge/webtunnel.txt",
]

SNOWFLAKE_AMP_BRIDGE = (
    "snowflake 192.0.2.3:80 2B280B23E1107BB62ABFC40DDCC8824814F80A72 "
    "fingerprint=2B280B23E1107BB62ABFC40DDCC8824814F80A72 "
    "url=https://snowflake-broker.torproject.net/ "
    "ampcache=https://cdn.ampproject.org/ "
    "front=www.google.com "
    "ice=stun:stun.l.google.com:19302,stun:stun.antisip.com:3478,stun:stun.epygi.com:3478,"
    "stun:stun.uls.co.za:3478,stun:stun.voipgate.com:3478,stun:stun.mixvoip.com:3478,"
    "stun:stun.telnyx.com:3478,stun:stun.hot-chilli.net:3478 "
    "utls-imitate=hellorandomizedalpn"
)

FINGERPRINT_RE = re.compile(r"\b([0-9A-Fa-f]{40})\b")
URL_PARAM_RE = re.compile(r"\burl=(https?://[^\s]+)")

MAX_WEBTUNNEL = 80
WEBTUNNEL_PROBE_TIMEOUT = 5.0
WEBTUNNEL_WORKERS = 24


def now_iso() -> str:
    return datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def http_req(
    url: str,
    method: str = "GET",
    data: bytes | None = None,
    headers: dict | None = None,
    retries: int = 2,
    timeout: int = TIMEOUT,
) -> str | None:
    hdrs = {"User-Agent": UA}
    if headers:
        hdrs.update(headers)
    for attempt in range(retries + 1):
        req = urllib.request.Request(url, data=data, headers=hdrs, method=method)
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return resp.read().decode("utf-8", errors="replace")
        except Exception as exc:
            if attempt < retries:
                time.sleep(1.2 * (attempt + 1))
                continue
            print(f"[warn] {method} {url} failed: {exc}", file=sys.stderr)
            return None
    return None


def decode_maybe_b64(raw: str) -> str:
    s = raw.strip()
    if any(s.startswith(p) for p in VALID_SCHEMES):
        return s
    if "\n" not in s and len(s) > 32:
        try:
            padded = s + "=" * (-len(s) % 4)
            dec = base64.b64decode(padded).decode("utf-8", errors="replace")
            if any(p in dec for p in VALID_SCHEMES):
                return dec
        except Exception:
            pass
    return s


def sanitize_bridge_line(raw: str) -> str | None:
    """Clean a single Tor bridge line: strip inline '#' comments, 'Bridge ' prefix, normalize spaces."""
    s = raw.strip()
    if not s or s.startswith("#"):
        return None
    # Safely strip accidental trailing comments while preserving valid URLs without fragments
    if " #" in s:
        s = s.split(" #", 1)[0].strip()
    if s.lower().startswith("bridge "):
        s = s[7:].strip()
    parts = s.split()
    if len(parts) < 3:
        return None
    transport = parts[0].lower()
    if transport not in ("webtunnel", "obfs4", "snowflake"):
        return None
    parts[0] = transport
    if transport == "snowflake":
        # Preserve front= when ampcache= is present; convert front= -> fronts= ONLY when ampcache= is absent
        has_ampcache = any(p.startswith("ampcache=") for p in parts[1:])
        if not has_ampcache:
            parts = [
                ("fronts=" + p[6:]) if p.startswith("front=") else p
                for p in parts
            ]
    return " ".join(parts)


def extract_fingerprint(line: str) -> str | None:
    m = FINGERPRINT_RE.search(line)
    return m.group(1).upper() if m else None


def dedupe_bridges(lines: list[str], kind: str) -> list[str]:
    """Deduplicate bridge lines by 40-char hex fingerprint (or full normalized string for snowflake AMP)."""
    out: list[str] = []
    seen: set[str] = set()
    for raw in lines:
        clean = sanitize_bridge_line(raw)
        if not clean or not clean.startswith(kind + " "):
            continue
        fp = extract_fingerprint(clean)
        if kind == "snowflake":
            has_amp = "ampcache=" in clean
            key = f"{fp or clean}:{'amp' if has_amp else 'cdn'}"
        else:
            key = fp or clean
        if key in seen:
            continue
        seen.add(key)
        out.append(clean)
    return out


def probe_webtunnel_https(line: str, timeout: float = WEBTUNNEL_PROBE_TIMEOUT) -> tuple[str, bool]:
    """Verify WebTunnel bridge host is reachable over HTTPS (TLS handshake + HEAD within timeout)."""
    m = URL_PARAM_RE.search(line)
    if not m:
        return (line, False)
    parsed = urllib.parse.urlparse(m.group(1))
    host = parsed.hostname
    port = parsed.port or 443
    if not host:
        return (line, False)
    try:
        ctx = ssl.create_default_context()
        with socket.create_connection((host, port), timeout=timeout) as raw_sock:
            with ctx.wrap_socket(raw_sock, server_hostname=host) as tls_sock:
                tls_sock.settimeout(timeout)
                req = f"HEAD / HTTP/1.1\r\nHost: {host}\r\nUser-Agent: {UA}\r\nConnection: close\r\n\r\n"
                tls_sock.sendall(req.encode("ascii", errors="ignore"))
                resp = tls_sock.recv(64)
                return (line, resp.startswith(b"HTTP/"))
    except Exception:
        return (line, False)


def parse_moat_payload(raw: str | None) -> dict[str, list[str]]:
    """Extract webtunnel, obfs4, and snowflake bridge lines from any Tor Moat JSON response."""
    found: dict[str, list[str]] = {"webtunnel": [], "obfs4": [], "snowflake": []}
    if not raw:
        return found
    try:
        data = json.loads(raw)
    except Exception:
        return found

    def collect(obj: object) -> None:
        if isinstance(obj, str):
            clean = sanitize_bridge_line(obj)
            if clean:
                t = clean.split(" ", 1)[0]
                if t in found:
                    found[t].append(clean)
        elif isinstance(obj, list):
            for item in obj:
                collect(item)
        elif isinstance(obj, dict):
            for v in obj.values():
                collect(v)

    collect(data)
    return found


def sync_tor_bridges(skip_probe: bool = False) -> dict[str, int]:
    """
    Build curated, health-checked Tor bridge pools (WebTunnel up to 80, obfs4 7+, Snowflake + AMP cache)
    and write BOTH Mirror/tor-bridges.json (backward-compatible) and Mirror/tor-bridges.txt.
    """
    raw_webtunnel: list[str] = []
    raw_obfs4: list[str] = []
    raw_snowflake: list[str] = []

    # 1. Tor Project Moat builtin + defaults + country=ir settings
    for url in (TOR_MOAT_BUILTIN, TOR_MOAT_DEFAULTS):
        got = parse_moat_payload(http_req(url, method="GET", headers={"Accept": "application/json"}))
        raw_webtunnel.extend(got["webtunnel"])
        raw_obfs4.extend(got["obfs4"])
        raw_snowflake.extend(got["snowflake"])

    for body in ({"country": "ir"}, {}):
        got = parse_moat_payload(
            http_req(
                TOR_MOAT_SETTINGS,
                method="POST",
                data=json.dumps(body).encode("utf-8"),
                headers={"Content-Type": "application/vnd.api+json"},
            )
        )
        raw_webtunnel.extend(got["webtunnel"])
        raw_obfs4.extend(got["obfs4"])
        raw_snowflake.extend(got["snowflake"])

    # 2. OnionHop Bridges Collector (WebTunnel raw list)
    for url in ONIONHOP_WEBTUNNEL_URLS:
        txt = http_req(url, retries=1, timeout=15)
        if txt:
            for line in txt.splitlines():
                clean = sanitize_bridge_line(line)
                if clean and clean.startswith("webtunnel "):
                    raw_webtunnel.append(clean)
            if raw_webtunnel:
                break

    # 3. Preserve existing Mirror bridges as additive fallback before dedup
    existing_json = MIRROR_DIR / "tor-bridges.json"
    if existing_json.exists():
        got = parse_moat_payload(existing_json.read_text(encoding="utf-8", errors="replace"))
        raw_webtunnel.extend(got["webtunnel"])
        raw_obfs4.extend(got["obfs4"])
        raw_snowflake.extend(got["snowflake"])

    # 4. Always guarantee the official Google AMP cache Snowflake rendezvous bridge
    raw_snowflake.append(SNOWFLAKE_AMP_BRIDGE)

    webtunnel_candidates = dedupe_bridges(raw_webtunnel, "webtunnel")
    obfs4_bridges = dedupe_bridges(raw_obfs4, "obfs4")
    snowflake_bridges = dedupe_bridges(raw_snowflake, "snowflake")

    # 5. Concurrent 5s HTTPS reachability check for WebTunnel bridges (cap at 80 healthy)
    if webtunnel_candidates and not skip_probe:
        healthy_wt: list[str] = []
        with concurrent.futures.ThreadPoolExecutor(max_workers=WEBTUNNEL_WORKERS) as pool:
            futs = [pool.submit(probe_webtunnel_https, line, WEBTUNNEL_PROBE_TIMEOUT) for line in webtunnel_candidates[:160]]
            for fut in concurrent.futures.as_completed(futs):
                line, ok = fut.result()
                if ok:
                    healthy_wt.append(line)
                    if len(healthy_wt) >= MAX_WEBTUNNEL:
                        break
        webtunnel_bridges = healthy_wt if healthy_wt else webtunnel_candidates[:MAX_WEBTUNNEL]
    else:
        webtunnel_bridges = webtunnel_candidates[:MAX_WEBTUNNEL]

    if not webtunnel_bridges and not obfs4_bridges and not snowflake_bridges:
        print("[warn] no Tor bridges collected; keeping existing Mirror/tor-bridges.*", file=sys.stderr)
        return {"webtunnel": 0, "obfs4": 0, "snowflake": 0}

    ts = now_iso()
    settings = []
    if webtunnel_bridges:
        settings.append({
            "bridges": {
                "type": "webtunnel",
                "source": "oryvex-curated",
                "bridge_strings": webtunnel_bridges,
            }
        })
    if obfs4_bridges:
        settings.append({
            "bridges": {
                "type": "obfs4",
                "source": "oryvex-curated",
                "bridge_strings": obfs4_bridges,
            }
        })
    if snowflake_bridges:
        settings.append({
            "bridges": {
                "type": "snowflake",
                "source": "oryvex-curated",
                "bridge_strings": snowflake_bridges,
            }
        })

    out_json = {
        "settings": settings,
        "country": "ir",
        "updatedAt": ts,
    }
    (MIRROR_DIR / "tor-bridges.json").write_text(
        json.dumps(out_json, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )

    txt_lines = [
        "# OryvexVPN curated Tor bridges",
        f"# Updated: {ts}",
        f"# Counts: webtunnel={len(webtunnel_bridges)} obfs4={len(obfs4_bridges)} snowflake={len(snowflake_bridges)}",
    ]
    txt_lines.extend(webtunnel_bridges)
    txt_lines.extend(obfs4_bridges)
    txt_lines.extend(snowflake_bridges)
    (MIRROR_DIR / "tor-bridges.txt").write_text("\n".join(txt_lines) + "\n", encoding="utf-8")

    print(
        f"[ok] tor-bridges.json & tor-bridges.txt updated "
        f"(webtunnel={len(webtunnel_bridges)}, obfs4={len(obfs4_bridges)}, snowflake={len(snowflake_bridges)})"
    )
    return {
        "webtunnel": len(webtunnel_bridges),
        "obfs4": len(obfs4_bridges),
        "snowflake": len(snowflake_bridges),
    }


def parse_onionoo_exits(raw: str | None) -> list[dict]:
    """Aggregate live running Tor Exit relays by ISO-2 country code from Onionoo JSON."""
    if not raw:
        return []
    try:
        data = json.loads(raw)
    except Exception:
        return []
    relays = data.get("relays")
    if not isinstance(relays, list):
        return []
    baseline_names = dict(TOR_EXIT_BASELINE)
    by_cc: dict[str, dict] = {}
    for r in relays:
        if not isinstance(r, dict):
            continue
        cc = str(r.get("country") or "").strip().upper()
        if len(cc) != 2 or not cc.isalpha() or cc in TOR_EXCLUDED_CODES:
            continue
        cname = str(r.get("country_name") or baseline_names.get(cc) or cc).strip()
        bw = int(r.get("observed_bandwidth") or 0)
        entry = by_cc.setdefault(
            cc,
            {
                "code": cc,
                "country": cc,
                "name": cname,
                "flag": cc_to_flag(cc),
                "exits": 0,
                "bandwidth": 0,
            },
        )
        entry["exits"] += 1
        entry["bandwidth"] += max(0, bw)
        if entry["name"] == cc and cname != cc:
            entry["name"] = cname
    # Sort strongest exit countries first (exit count desc, bandwidth desc, name asc)
    return sorted(by_cc.values(), key=lambda x: (-x["exits"], -x["bandwidth"], x["name"]))


def sync_tor_countries(skip_network: bool = False) -> dict[str, int]:
    """
    Build the complete live Tor Exit country catalog from Tor Project Onionoo
    (running=true&flag=Exit) with a verified multi-region baseline fallback,
    writing Mirror/tor-countries.json for Windows & Android live sync.
    """
    ts = now_iso()
    live_places: list[dict] = []
    source = "onionoo.torproject.org"
    if not skip_network:
        raw = http_req(
            TOR_ONIONOO_EXITS_URL,
            method="GET",
            headers={"Accept": "application/json"},
            retries=2,
            timeout=30,
        )
        live_places = parse_onionoo_exits(raw)

    if live_places:
        places = live_places
    else:
        source = "baseline-fallback"
        # Preserve existing Mirror/tor-countries.json if it already has a rich live list
        existing_path = MIRROR_DIR / "tor-countries.json"
        existing_places: list[dict] = []
        if existing_path.exists():
            try:
                ex = json.loads(existing_path.read_text(encoding="utf-8"))
                if isinstance(ex.get("places"), list) and len(ex["places"]) >= 25:
                    existing_places = ex["places"]
                    source = str(ex.get("source") or "cached-live")
            except Exception:
                pass
        if existing_places:
            places = existing_places
        else:
            places = [
                {
                    "code": cc,
                    "country": cc,
                    "name": name,
                    "flag": cc_to_flag(cc),
                    "exits": 1,
                    "bandwidth": 0,
                }
                for cc, name in TOR_EXIT_BASELINE
            ]

    codes = [p["code"] for p in places]
    total_exits = sum(int(p.get("exits") or 0) for p in places)
    out = {
        "updatedAt": ts,
        "engine": "tor",
        "schemaVersion": 1,
        "source": source,
        "totalCountries": len(places),
        "totalExits": total_exits,
        "codes": codes,
        "places": places,
        "countries": places,
    }
    (MIRROR_DIR / "tor-countries.json").write_text(
        json.dumps(out, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )
    print(f"[ok] tor-countries.json updated ({len(places)} countries, {total_exits} exits via {source})")
    return {"countries": len(places), "exits": total_exits}


def read_free_probe_places(kind: str) -> list[dict]:
    for path in (FREE_SYNC_DIR / f"{kind}.json",):
        if path.exists():
            try:
                data = json.loads(path.read_text(encoding="utf-8"))
                if isinstance(data, dict) and isinstance(data.get("places"), list) and data["places"]:
                    return data["places"]
            except Exception:
                pass
    log_path = FREE_SYNC_DIR / f"{kind}.log"
    if log_path.exists():
        for line in log_path.read_text(encoding="utf-8", errors="replace").splitlines():
            line = line.strip()
            if not line.startswith("{"):
                continue
            try:
                ev = json.loads(line)
                if ev.get("type") == "locations" and isinstance(ev.get("locations"), list) and ev["locations"]:
                    return ev["locations"]
            except Exception:
                pass
    return []


def sync_lantern() -> dict[str, int]:
    """Read live Lantern servers.json & ORYVEX-LANTERN PLACES from radiance probe."""
    ts = now_iso()
    places_list: list[dict] = []
    raw_servers: list[dict] = []
    stdout_log = LANTERN_SYNC_DIR / "stdout.log"
    if stdout_log.exists():
        for line in stdout_log.read_text(encoding="utf-8", errors="replace").splitlines():
            if line.startswith("ORYVEX-LANTERN PLACES "):
                try:
                    parsed = json.loads(line.split(" PLACES ", 1)[1].strip())
                    if isinstance(parsed, list) and parsed:
                        places_list = parsed
                except Exception as exc:
                    print(f"[warn] lantern places parse error: {exc}", file=sys.stderr)
            elif line.startswith("ORYVEX-LANTERN SERVERS "):
                try:
                    parsed = json.loads(line.split(" SERVERS ", 1)[1].strip())
                    if isinstance(parsed, list) and parsed:
                        raw_servers.extend([x for x in parsed if isinstance(x, dict)])
                except Exception as exc:
                    print(f"[warn] lantern servers stdout parse error: {exc}", file=sys.stderr)
    servers_file = LANTERN_SYNC_DIR / "servers.json"
    if not raw_servers and servers_file.exists():
        try:
            sdata = json.loads(servers_file.read_text(encoding="utf-8"))
            if isinstance(sdata, dict):
                for key in ("lantern", "servers", "outbounds"):
                    val = sdata.get(key)
                    if isinstance(val, list):
                        raw_servers.extend(val)
                    elif isinstance(val, dict):
                        for tag, item in val.items():
                            if isinstance(item, dict):
                                item.setdefault("tag", tag)
                                raw_servers.append(item)
                if not raw_servers:
                    for _, v in sdata.items():
                        if isinstance(v, list) and v and isinstance(v[0], dict):
                            raw_servers.extend(v)
            elif isinstance(sdata, list):
                raw_servers = [x for x in sdata if isinstance(x, dict)]
        except Exception as exc:
            print(f"[warn] lantern servers.json parse error: {exc}", file=sys.stderr)

    sanitized_servers: list[dict] = []
    country_counts: dict[str, dict] = {}
    for s in raw_servers:
        loc = s.get("location") if isinstance(s.get("location"), dict) else {}
        code = str(loc.get("country_code") or loc.get("countryCode") or s.get("country_code") or s.get("country") or "").upper()
        country_name = str(loc.get("country") or s.get("country_name") or code)
        city = str(loc.get("city") or s.get("city") or "")
        tag = str(s.get("tag") or s.get("name") or "")
        proto = str(s.get("type") or s.get("protocol") or "")
        addr = str(s.get("server") or s.get("address") or "")
        port = s.get("server_port") or s.get("port")
        if code:
            entry = country_counts.setdefault(code, {"code": code, "country": code, "name": city or country_name or code, "countryName": country_name or code, "servers": 0})
            entry["servers"] += 1
        if tag or addr or code:
            item = {"tag": tag, "type": proto or "lantern", "countryCode": code, "country": country_name, "city": city}
            if addr:
                item["server"] = addr
            if port:
                item["port"] = port
            sanitized_servers.append(item)

    if places_list and not country_counts:
        for p in places_list:
            code = str(p.get("code") or p.get("country") or "").upper()
            if code:
                country_counts[code] = {"code": code, "country": code, "name": p.get("name") or code, "servers": 1}

    if not places_list and country_counts:
        places_list = [{"code": c["code"], "country": c["code"], "name": c["name"]} for c in sorted(country_counts.values(), key=lambda x: x["code"])]

    countries_path = MIRROR_DIR / "lantern-countries.json"
    if places_list:
        countries_sorted = sorted(country_counts.values(), key=lambda x: (-x.get("servers", 0), x["code"]))
        out_countries = {
            "updatedAt": ts,
            "engine": "lantern",
            "totalServers": len(sanitized_servers) or sum(c.get("servers", 1) for c in countries_sorted),
            "places": places_list,
            "countries": countries_sorted,
        }
        countries_path.write_text(json.dumps(out_countries, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        print(f"[ok] lantern-countries.json updated ({len(places_list)} places, {len(sanitized_servers)} servers)")

    servers_path = MIRROR_DIR / "lantern-servers.json"
    if sanitized_servers:
        out_servers = {
            "updatedAt": ts,
            "engine": "lantern",
            "schemaVersion": 2,
            "count": len(sanitized_servers),
            "servers": sanitized_servers,
        }
        servers_path.write_text(json.dumps(out_servers, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        print(f"[ok] lantern-servers.json updated ({len(sanitized_servers)} live servers)")

    return {"places": len(places_list), "servers": len(sanitized_servers)}


def sync_vpngate() -> int:
    for url in VPNGATE_URLS:
        raw = http_req(url)
        if raw and "*vpn_servers" in raw and len(raw.splitlines()) > 10:
            (MIRROR_DIR / "vpngate-servers.csv").write_text(raw, encoding="utf-8")
            lines = [l for l in raw.splitlines() if l and not l.startswith("*")]
            if lines and lines[0].startswith("#"):
                lines[0] = lines[0][1:]
            reader = csv.DictReader(io.StringIO("\n".join(lines)))
            seen_cc: dict[str, dict] = {}
            row_count = 0
            for row in reader:
                row_count += 1
                cc = (row.get("CountryShort") or "").strip().upper()
                cname = (row.get("CountryLong") or cc).strip()
                if cc and cc not in seen_cc:
                    seen_cc[cc] = {"code": cc, "country": cc, "name": cname}
            places = sorted(seen_cc.values(), key=lambda x: x["name"])
            (MIRROR_DIR / "vpngate-places.json").write_text(
                json.dumps({"updatedAt": now_iso(), "engine": "vpngate", "serverCount": row_count, "places": places}, indent=2, ensure_ascii=False) + "\n",
                encoding="utf-8",
            )
            print(f"[ok] vpngate-servers.csv & vpngate-places.json updated ({row_count} servers, {len(places)} countries)")
            return row_count
    print("[warn] kept existing vpngate-servers.csv")
    return 0


def sync_veepn() -> int:
    udid = str(uuid.uuid4())
    launch_body = json.dumps({
        "udid": udid,
        "appVersion": "5.0.2",
        "platform": "chrome",
        "platformVersion": UA,
        "timeZone": "UTC",
        "deviceName": "Chrome 131",
    }).encode("utf-8")

    for host in VEEPN_HOSTS:
        auth_raw = http_req(
            f"https://{host}/v3/launch/",
            method="POST",
            data=launch_body,
            headers={"Content-Type": "application/json", "Accept": "application/json"},
        )
        if not auth_raw:
            continue
        try:
            token = json.loads(auth_raw).get("access")
            if not token:
                continue
            locs_raw = http_req(
                f"https://{host}/v3/location/extension/",
                headers={"Authorization": f"Bearer {token}", "Accept": "application/json"},
            )
            if not locs_raw:
                continue
            locs = json.loads(locs_raw).get("locations", [])
            places = []
            servers_by_region = {}
            for l in locs:
                if l.get("proxyType") == 0 and l.get("region"):
                    region = l["region"]
                    places.append({
                        "code": region,
                        "country": str(l.get("countryCode") or "").upper(),
                        "name": l.get("name") or region,
                    })
                    srv_raw = http_req(
                        f"https://{host}/v3/server/list/",
                        method="POST",
                        data=json.dumps({"protocol": "https", "region": region, "type": 0}).encode("utf-8"),
                        headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json", "Accept": "application/json"},
                    )
                    if srv_raw:
                        try:
                            srvs = json.loads(srv_raw)
                            if isinstance(srvs, list):
                                servers_by_region[region] = [
                                    {"port": e.get("port"), "addresses": e.get("addresses", [])}
                                    for e in srvs if isinstance(e, dict)
                                ]
                        except Exception:
                            pass
            if places:
                out = {
                    "updatedAt": now_iso(),
                    "engine": "veepn",
                    "host": host,
                    "places": places,
                    "serversByRegion": servers_by_region,
                }
                (MIRROR_DIR / "veepn-servers.json").write_text(
                    json.dumps(out, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
                )
                print(f"[ok] veepn-servers.json updated ({len(places)} free locations via {host})")
                return len(places)
        except Exception as exc:
            print(f"[warn] veepn {host} parse error: {exc}", file=sys.stderr)
            continue

    probe = read_free_probe_places("veepn")
    if probe:
        out = {"updatedAt": now_iso(), "engine": "veepn", "places": probe}
        (MIRROR_DIR / "veepn-servers.json").write_text(json.dumps(out, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        return len(probe)

    return 0


def sync_onevpn() -> int:
    for host in ONEVPN_HOSTS:
        raw = http_req(f"https://{host}/api/get_proxy_servers/", headers={"Accept": "application/json"})
        if not raw:
            continue
        try:
            data = json.loads(raw)
            if isinstance(data, dict) and data:
                places = []
                free_servers = {}
                for code, info in data.items():
                    if not isinstance(info, dict) or info.get("isPremium"):
                        continue
                    cc = str(info.get("countryCode") or "").upper()
                    city = info.get("city") or ""
                    country = info.get("country") or code
                    name = f"{city}, {country}" if city and city != country else country
                    places.append({"code": code, "country": cc, "name": name})
                    free_servers[code] = info
                if places:
                    places.sort(key=lambda x: x["name"])
                    out = {
                        "updatedAt": now_iso(),
                        "engine": "onevpn",
                        "host": host,
                        "places": places,
                        "servers": free_servers,
                    }
                    (MIRROR_DIR / "onevpn-servers.json").write_text(
                        json.dumps(out, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
                    )
                    print(f"[ok] onevpn-servers.json updated ({len(places)} free locations via {host})")
                    return len(places)
        except Exception as exc:
            print(f"[warn] onevpn {host} parse error: {exc}", file=sys.stderr)
            continue

    probe = read_free_probe_places("onevpn")
    if probe:
        out = {"updatedAt": now_iso(), "engine": "onevpn", "places": probe}
        (MIRROR_DIR / "onevpn-servers.json").write_text(json.dumps(out, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        return len(probe)
    return 0


PSIPHON_CATALOG: list[tuple[str, str, str, str]] = [
    ("AL", "Albania", "آلبانی", "Europe"),
    ("AT", "Austria", "اتریش", "Europe"),
    ("AU", "Australia", "استرالیا", "Asia-Pacific"),
    ("BE", "Belgium", "بلژیک", "Europe"),
    ("BG", "Bulgaria", "بلغارستان", "Europe"),
    ("BR", "Brazil", "برزیل", "Americas"),
    ("CA", "Canada", "کانادا", "Americas"),
    ("CH", "Switzerland", "سوئیس", "Europe"),
    ("CL", "Chile", "شیلی", "Americas"),
    ("CO", "Colombia", "کلمبیا", "Americas"),
    ("CZ", "Czechia", "جمهوری چک", "Europe"),
    ("DE", "Germany", "آلمان", "Europe"),
    ("DK", "Denmark", "دانمارک", "Europe"),
    ("EE", "Estonia", "استونی", "Europe"),
    ("ES", "Spain", "اسپانیا", "Europe"),
    ("FI", "Finland", "فنلاند", "Europe"),
    ("FR", "France", "فرانسه", "Europe"),
    ("GB", "United Kingdom", "بریتانیا", "Europe"),
    ("GR", "Greece", "یونان", "Europe"),
    ("HK", "Hong Kong", "هنگ‌کنگ", "Asia-Pacific"),
    ("HR", "Croatia", "کرواسی", "Europe"),
    ("HU", "Hungary", "مجارستان", "Europe"),
    ("ID", "Indonesia", "اندونزی", "Asia-Pacific"),
    ("IE", "Ireland", "ایرلند", "Europe"),
    ("IL", "Israel", "اسرائیل", "Middle East & Africa"),
    ("IN", "India", "هند", "Asia-Pacific"),
    ("IT", "Italy", "ایتالیا", "Europe"),
    ("JP", "Japan", "ژاپن", "Asia-Pacific"),
    ("KR", "South Korea", "کره جنوبی", "Asia-Pacific"),
    ("LT", "Lithuania", "لیتوانی", "Europe"),
    ("LV", "Latvia", "لتونی", "Europe"),
    ("MD", "Moldova", "مولداوی", "Europe"),
    ("MX", "Mexico", "مکزیک", "Americas"),
    ("MY", "Malaysia", "مالزی", "Asia-Pacific"),
    ("NL", "Netherlands", "هلند", "Europe"),
    ("NO", "Norway", "نروژ", "Europe"),
    ("NZ", "New Zealand", "نیوزیلند", "Asia-Pacific"),
    ("PE", "Peru", "پرو", "Americas"),
    ("PH", "Philippines", "فیلیپین", "Asia-Pacific"),
    ("PL", "Poland", "لهستان", "Europe"),
    ("PT", "Portugal", "پرتغال", "Europe"),
    ("RO", "Romania", "رومانی", "Europe"),
    ("RS", "Serbia", "صربستان", "Europe"),
    ("SE", "Sweden", "سوئد", "Europe"),
    ("SG", "Singapore", "سنگاپور", "Asia-Pacific"),
    ("SK", "Slovakia", "اسلواکی", "Europe"),
    ("TH", "Thailand", "تایلند", "Asia-Pacific"),
    ("TR", "Turkey", "ترکیه", "Middle East & Africa"),
    ("TW", "Taiwan", "تایوان", "Asia-Pacific"),
    ("UA", "Ukraine", "اوکراین", "Europe"),
    ("US", "United States", "ایالات متحده", "Americas"),
    ("ZA", "South Africa", "آفریقای جنوبی", "Middle East & Africa"),
]

PSIPHON_REMOTE_LIST_URLS = [
    "https://raw.githubusercontent.com/Psiphon-Labs/psiphon-tunnel-core/master/psiphon/common/parameters/parameters.go",
]


def cc_to_flag(cc: str) -> str:
    cc = cc.strip().upper()
    if len(cc) != 2 or not cc.isalpha():
        return ""
    return chr(0x1F1E6 + ord(cc[0]) - ord("A")) + chr(0x1F1E6 + ord(cc[1]) - ord("A"))


def sync_psiphon() -> dict[str, int]:
    ts = now_iso()
    catalog_map: dict[str, dict] = {}
    for code, name, name_fa, region in PSIPHON_CATALOG:
        catalog_map[code] = {
            "code": code,
            "country": code,
            "name": name,
            "nameFa": name_fa,
            "region": region,
            "flag": cc_to_flag(code),
            "servers": 1,
        }

    probe_places = read_free_probe_places("psiphon")
    live_server_count = 0
    for item in probe_places:
        cc = str(item.get("code") or item.get("country") or "").strip().upper()
        if len(cc) != 2 or not cc.isalpha():
            continue
        srv_cnt = int(item.get("servers") or 1)
        live_server_count += srv_cnt
        if cc in catalog_map:
            catalog_map[cc]["servers"] = max(catalog_map[cc]["servers"], srv_cnt)
        else:
            cname = str(item.get("name") or cc)
            catalog_map[cc] = {
                "code": cc,
                "country": cc,
                "name": cname,
                "nameFa": cname,
                "region": str(item.get("region") or "Global"),
                "flag": cc_to_flag(cc),
                "servers": srv_cnt,
            }

    raw_params = http_req(PSIPHON_REMOTE_LIST_URLS[0])
    if raw_params:
        for m in re.findall(r'"([A-Z]{2})"', raw_params):
            if m in catalog_map:
                catalog_map[m]["servers"] = max(catalog_map[m]["servers"], 2)

    places = sorted(catalog_map.values(), key=lambda x: x["name"])
    regions = [p["code"] for p in places]
    total_servers = max(live_server_count, sum(p["servers"] for p in places))

    out = {
        "updatedAt": ts,
        "engine": "psiphon",
        "schemaVersion": 2,
        "totalRegions": len(places),
        "totalServers": total_servers,
        "regions": regions,
        "places": places,
        "countries": places,
    }
    (MIRROR_DIR / "psiphon-countries.json").write_text(
        json.dumps(out, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )
    print(f"[ok] psiphon-countries.json updated ({len(places)} countries, {total_servers} tracked endpoints)")
    return {"regions": len(places), "servers": total_servers}


def sanitize_warp_links(raw: str) -> str:
    lines = []
    for line in raw.splitlines():
        s = line.strip()
        if not s:
            continue
        if s.lower().startswith("oryvex://"):
            lines.append(s)
        elif "://" in s:
            lines.append("oryvex://" + s.split("://", 1)[1])
        else:
            lines.append(s)
    return "\n".join(lines) + ("\n" if lines else "")


def sync_warp_accounts() -> int:
    warp_main = MIRROR_DIR / "warp.txt"
    if warp_main.exists():
        cur = warp_main.read_text(encoding="utf-8", errors="replace")
        cleaned = sanitize_warp_links(cur)
        if cleaned != cur and cleaned.strip():
            warp_main.write_text(cleaned, encoding="utf-8")
        local_lines = [l for l in cleaned.splitlines() if l.strip() and not l.startswith("#")]
        if len(local_lines) >= 3:
            (MIRROR_DIR / "warp-accounts.txt").write_text(cleaned, encoding="utf-8")
            print(f"[ok] warp-accounts.txt synced from Mirror/warp.txt ({len(local_lines)} lines)")
            return len(local_lines)
    for url in WARP_ACCOUNT_SOURCES:
        raw = http_req(url)
        if raw and len(raw.splitlines()) >= 3:
            cleaned = sanitize_warp_links(raw)
            (MIRROR_DIR / "warp-accounts.txt").write_text(cleaned, encoding="utf-8")
            n = len([l for l in cleaned.splitlines() if l.strip() and not l.startswith("#")])
            return n
    return 0


def sync_sni() -> int:
    for url in SNI_SOURCES:
        raw = http_req(url)
        if raw:
            hosts = [l.strip().lower() for l in raw.splitlines() if re.match(r"^[a-z0-9.-]+\.[a-z]{2,}$", l.strip().lower())]
            if len(hosts) >= 10:
                (MIRROR_DIR / "sni.txt").write_text("\n".join(dict.fromkeys(hosts)) + "\n", encoding="utf-8")
                return len(hosts)
    return 0


def sync_public_configs() -> int:
    seen: set[str] = set()
    configs: list[str] = []
    for url in PUBLIC_CONFIG_SOURCES:
        raw = http_req(url)
        if not raw:
            continue
        for line in decode_maybe_b64(raw).splitlines():
            line = line.strip()
            if not line or not line.startswith(VALID_SCHEMES):
                continue
            key = line.split("#", 1)[0]
            if key in seen:
                continue
            seen.add(key)
            configs.append(line)
            if len(configs) >= 600:
                break
        if len(configs) >= 600:
            break
    if configs:
        header = f"# OryvexVPN Public Configs Mirror\n# Updated: {now_iso()}\n# Count: {len(configs)}\n"
        (MIRROR_DIR / "public-configs.txt").write_text(header + "\n".join(configs) + "\n", encoding="utf-8")
    return len(configs)


def sync_cloudflare_ranges() -> int:
    ipv4_raw = http_req("https://www.cloudflare.com/ips-v4/")
    ipv6_raw = http_req("https://www.cloudflare.com/ips-v6/")
    ipv4 = [l.strip() for l in (ipv4_raw or "").splitlines() if re.match(r"^\d+\.\d+\.\d+\.\d+/\d+$", l.strip())]
    ipv6 = [l.strip() for l in (ipv6_raw or "").splitlines() if ":" in l.strip() and "/" in l.strip()]
    target = MIRROR_DIR / "cloudflare-ip-ranges.json"
    existing = json.loads(target.read_text(encoding="utf-8")) if target.exists() else {}
    existing.pop("updated_at", None)
    if ipv4:
        existing["ipv4_cidrs"] = ipv4
    if ipv6:
        existing["ipv6_cidrs"] = ipv6
    existing["warp_cidrs"] = existing.get("warp_cidrs") or [
        "162.159.192.0/24", "162.159.193.0/24", "162.159.195.0/24",
        "188.114.96.0/24", "188.114.97.0/24", "188.114.98.0/24", "188.114.99.0/24",
    ]
    existing["updatedAt"] = now_iso()
    existing["source"] = "https://raw.githubusercontent.com/TheMcPing/OryvexVPN/main/Mirror/cloudflare-ip-ranges.json"
    target.write_text(json.dumps(existing, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return len(existing.get("ipv4_cidrs", []))


def sync_warp_countries() -> int:
    target = MIRROR_DIR / "warp-countries.json"
    existing = {}
    if target.exists():
        try:
            existing = json.loads(target.read_text(encoding="utf-8"))
        except Exception:
            existing = {}
    full_speed = existing.get("warpFullSpeed") or [
        {"code": "DE", "name": "Germany", "nameFa": "آلمان"},
        {"code": "NL", "name": "Netherlands", "nameFa": "هلند"},
        {"code": "GB", "name": "United Kingdom", "nameFa": "بریتانیا"},
        {"code": "FR", "name": "France", "nameFa": "فرانسه"},
        {"code": "SE", "name": "Sweden", "nameFa": "سوئد"},
        {"code": "FI", "name": "Finland", "nameFa": "فنلاند"},
        {"code": "CH", "name": "Switzerland", "nameFa": "سوئیس"},
        {"code": "AT", "name": "Austria", "nameFa": "اتریش"},
        {"code": "PL", "name": "Poland", "nameFa": "لهستان"},
        {"code": "US", "name": "United States", "nameFa": "ایالات متحده"},
        {"code": "CA", "name": "Canada", "nameFa": "کانادا"},
        {"code": "JP", "name": "Japan", "nameFa": "ژاپن"},
        {"code": "SG", "name": "Singapore", "nameFa": "سنگاپور"},
    ]
    psiphon_codes = [c for c, _, _, _ in PSIPHON_CATALOG]
    out = {
        "updatedAt": now_iso(),
        "source": "https://raw.githubusercontent.com/TheMcPing/OryvexVPN/main/Mirror/warp-countries.json",
        "warpFullSpeed": full_speed,
        "psiphonRegions": psiphon_codes,
    }
    target.write_text(json.dumps(out, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return len(psiphon_codes)


def _read_json(name: str) -> dict:
    path = MIRROR_DIR / name
    if not path.exists():
        return {}
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except Exception:
        return {}


def _count_lines(name: str) -> int:
    path = MIRROR_DIR / name
    if not path.exists():
        return 0
    return sum(1 for l in path.read_text(encoding="utf-8", errors="replace").splitlines() if l.strip() and not l.strip().startswith("#"))


def compute_manifest_counts() -> dict[str, int]:
    psiphon = _read_json("psiphon-countries.json")
    lantern_c = _read_json("lantern-countries.json")
    lantern_s = _read_json("lantern-servers.json")
    vpngate = _read_json("vpngate-places.json")
    veepn = _read_json("veepn-servers.json")
    onevpn = _read_json("onevpn-servers.json")
    tor = _read_json("tor-bridges.json")
    tor_countries = _read_json("tor-countries.json")
    cf = _read_json("cloudflare-ip-ranges.json")
    tor_counts = {"webtunnel": 0, "obfs4": 0, "snowflake": 0}
    for s in tor.get("settings", []):
        b = s.get("bridges", {})
        t = b.get("type")
        if t in tor_counts:
            tor_counts[t] = len(b.get("bridge_strings", []))
    return {
        "psiphonRegions": len(psiphon.get("places", [])),
        "psiphonServers": int(psiphon.get("totalServers") or len(psiphon.get("places", []))),
        "lanternPlaces": len(lantern_c.get("places", [])),
        "lanternServers": int(lantern_s.get("count") or len(lantern_s.get("servers", []))),
        "vpngateServers": int(vpngate.get("serverCount") or 0),
        "veepnLocations": len(veepn.get("places", [])),
        "onevpnLocations": len(onevpn.get("places", [])),
        "torBridgeGroups": len(tor.get("settings", [])),
        "torWebTunnelBridges": tor_counts["webtunnel"],
        "torObfs4Bridges": tor_counts["obfs4"],
        "torSnowflakeBridges": tor_counts["snowflake"],
        "torExitCountries": len(tor_countries.get("places", [])),
        "torExitRelays": int(tor_countries.get("totalExits") or 0),
        "warpAccounts": _count_lines("warp-accounts.txt") or _count_lines("warp.txt"),
        "sniHosts": _count_lines("sni.txt"),
        "cleanConfigs": _count_lines("clean.txt"),
        "cloudflareConfigs": _count_lines("cloudflare.txt"),
        "publicConfigs": _count_lines("public-configs.txt"),
        "cloudflareIpv4Cidrs": len(cf.get("ipv4_cidrs", [])),
    }


def write_manifest() -> None:
    files = sorted(f.name for f in MIRROR_DIR.iterdir() if f.is_file())
    manifest = {
        "repository": "TheMcPing/OryvexVPN",
        "branch": "main",
        "mirrorBaseUrl": "https://raw.githubusercontent.com/TheMcPing/OryvexVPN/main/Mirror",
        "refreshIntervalHours": 3,
        "updatedAt": now_iso(),
        "counts": compute_manifest_counts(),
        "files": files,
    }
    (MIRROR_DIR / "mirror-manifest.json").write_text(
        json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    print(f"[ok] mirror-manifest.json updated ({len(files)} active files)")


def main() -> int:
    parser = argparse.ArgumentParser(description="OryvexVPN Mirror Sync")
    parser.add_argument("--finalize-only", action="store_true", help="Sanitize warp-accounts, sync warp-countries, and rebuild mirror-manifest.json")
    parser.add_argument("--tor-only", action="store_true", help="Only refresh Mirror/tor-bridges.json, Mirror/tor-bridges.txt, and mirror-manifest.json")
    parser.add_argument("--skip-tor", action="store_true", help="Skip Tor bridges sync during full run")
    parser.add_argument("--skip-tor-probe", action="store_true", help="Skip live HTTPS reachability probes for WebTunnel bridges")
    args = parser.parse_args()
    MIRROR_DIR.mkdir(parents=True, exist_ok=True)
    if args.tor_only:
        sync_tor_bridges(skip_probe=args.skip_tor_probe)
        sync_tor_countries()
        write_manifest()
        return 0
    if args.finalize_only:
        if not (MIRROR_DIR / "tor-countries.json").exists():
            sync_tor_countries(skip_network=True)
        sync_warp_accounts()
        sync_warp_countries()
        write_manifest()
        return 0
    sync_lantern()
    sync_psiphon()
    sync_vpngate()
    sync_veepn()
    sync_onevpn()
    if not args.skip_tor:
        sync_tor_bridges(skip_probe=args.skip_tor_probe)
        sync_tor_countries()
    sync_warp_accounts()
    sync_warp_countries()
    sync_sni()
    sync_public_configs()
    sync_cloudflare_ranges()
    write_manifest()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
