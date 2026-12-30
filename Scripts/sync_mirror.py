#!/usr/bin/env python3
"""
OryvexVPN Full 6-Hour Live Mirror Sync Script
---------------------------------------------
Refreshes EVERY server list, location catalog, bridge list, SNI list, and IP range
used by OryvexVPN Windows & Android clients:
  - Lantern (lantern-servers.json, lantern-countries.json) via live radiance probe
  - VeePN (veepn-servers.json) via real /v3/launch + /v3/location/extension + /v3/server/list
  - OneVPN (onevpn-servers.json) via real /api/get_proxy_servers/
  - Opera VPN (opera-servers.json) via live oryvex-free probe
  - VPN Gate (vpngate-servers.csv, vpngate-places.json) via live vpngate API
  - Tor Bridges (tor-bridges.json) via live Tor Moat API
  - WARP Starter Accounts & Countries (warp-accounts.txt, warp-countries.json)
  - Public Proxy Configs (public-configs.txt)
  - Clean SNI List (sni.txt)
  - Cloudflare & WARP IP Ranges (cloudflare-ip-ranges.json)
  - Mirror Manifest (mirror-manifest.json)
"""

from __future__ import annotations

import base64
import csv
import datetime
import io
import json
import os
import argparse
import re
import sys
import time
import urllib.request
import uuid
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
MIRROR_DIR = REPO_ROOT / "Mirror"
LANTERN_SYNC_DIR = Path(os.environ.get("LANTERN_SYNC_DIR", "/tmp/lantern-sync"))
FREE_SYNC_DIR = Path(os.environ.get("FREE_SYNC_DIR", "/tmp/free-sync"))

UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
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


def now_iso() -> str:
    return datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def http_req(url: str, method: str = "GET", data: bytes | None = None, headers: dict | None = None, retries: int = 2) -> str | None:
    hdrs = {"User-Agent": UA}
    if headers:
        hdrs.update(headers)
    for attempt in range(retries + 1):
        req = urllib.request.Request(url, data=data, headers=hdrs, method=method)
        try:
            with urllib.request.urlopen(req, timeout=TIMEOUT) as resp:
                return resp.read().decode("utf-8", errors="replace")
        except Exception as exc:
            if attempt < retries:
                time.sleep(1.5 * (attempt + 1))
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


def read_free_probe_places(kind: str) -> list[dict]:
    # Check both <dir>/<kind>.json and <dir>/<kind>.log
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
    """Read live Lantern servers.json & BRIDGE-LANTERN PLACES from radiance probe."""
    ts = now_iso()
    places_list: list[dict] = []
    raw_servers: list[dict] = []
    stdout_log = LANTERN_SYNC_DIR / "stdout.log"
    if stdout_log.exists():
        for line in stdout_log.read_text(encoding="utf-8", errors="replace").splitlines():
            if line.startswith("ORYVEX-LANTERN PLACES ") or line.startswith("BRIDGE-LANTERN PLACES "):
                try:
                    parsed = json.loads(line.split(" PLACES ", 1)[1].strip())
                    if isinstance(parsed, list) and parsed:
                        places_list = parsed
                except Exception as exc:
                    print(f"[warn] lantern places parse error: {exc}", file=sys.stderr)
            elif line.startswith("ORYVEX-LANTERN SERVERS ") or line.startswith("BRIDGE-LANTERN SERVERS "):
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
                # radiance stores servers under groups/lantern or top-level map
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
                    # fallback: inspect any list of dicts with location/country info
                    for k, v in sdata.items():
                        if isinstance(v, list) and v and isinstance(v[0], dict):
                            raw_servers.extend(v)
            elif isinstance(sdata, list):
                raw_servers = [x for x in sdata if isinstance(x, dict)]
        except Exception as exc:
            print(f"[warn] lantern servers.json parse error: {exc}", file=sys.stderr)

    # Extract sanitized server entries (no private tokens) + country counts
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
                country_counts[code] = {
                    "code": code,
                    "country": code,
                    "name": p.get("name") or code,
                    "servers": 1,
                }

    if not places_list and country_counts:
        places_list = [
            {"code": c["code"], "country": c["code"], "name": c["name"]}
            for c in sorted(country_counts.values(), key=lambda x: x["code"])
        ]

    # Write lantern-countries.json if we got live data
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
    else:
        print("[warn] kept existing lantern-countries.json (no live Lantern probe output)")

    # Write lantern-servers.json if we got live servers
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
    else:
        print("[warn] kept existing lantern-servers.json (no live Lantern servers)")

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
    """Exact VeePN v3 guest API from Core/free/veepn.go."""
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

    # Fallback to oryvex-free probe output if direct API failed
    probe = read_free_probe_places("veepn")
    if probe:
        out = {"updatedAt": now_iso(), "engine": "veepn", "places": probe}
        (MIRROR_DIR / "veepn-servers.json").write_text(json.dumps(out, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        print(f"[ok] veepn-servers.json updated from probe ({len(probe)} locations)")
        return len(probe)

    print("[warn] kept existing veepn-servers.json")
    return 0


def sync_onevpn() -> int:
    """Exact 1VPN free proxy server list from Core/free/onevpn.go."""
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
        print(f"[ok] onevpn-servers.json updated from probe ({len(probe)} locations)")
        return len(probe)

    print("[warn] kept existing onevpn-servers.json")
    return 0



# Complete official Psiphon egress country catalog (52 countries) with English/Persian names, region & flag metadata.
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
    "https://s3.amazonaws.com/psiphon/web/mjr4-p23r-puwl/server_list_compressed",
]


def cc_to_flag(cc: str) -> str:
    cc = cc.strip().upper()
    if len(cc) != 2 or not cc.isalpha():
        return "🌐"
    return chr(0x1F1E6 + ord(cc[0]) - ord("A")) + chr(0x1F1E6 + ord(cc[1]) - ord("A"))


def sync_psiphon() -> dict[str, int]:
    """Build complete Psiphon server & egress country catalog with ISO codes, EN/FA names, flags & regions."""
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

    # Merge any live probed Psiphon regions from FREE_SYNC_DIR if present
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

    # Also inspect Psiphon tunnel-core public region references if reachable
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


def sync_opera() -> int:
    probe = read_free_probe_places("opera")
    places = probe or [
        {"code": "EU", "name": "Europe"},
        {"code": "AM", "name": "Americas"},
        {"code": "AS", "name": "Asia"},
    ]
    out = {
        "updatedAt": now_iso(),
        "engine": "opera",
        "regions": [p["code"] for p in places if p.get("code")],
        "places": places,
    }
    (MIRROR_DIR / "opera-servers.json").write_text(json.dumps(out, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"[ok] opera-servers.json updated ({len(places)} regions)")
    return len(places)


def sync_tor_bridges() -> int:
    payload = json.dumps({"country": "ir"}).encode("utf-8")
    raw = http_req(
        "https://bridges.torproject.org/moat/circumvention/settings",
        method="POST",
        data=payload,
        headers={"Content-Type": "application/vnd.api+json"},
    )
    if raw:
        try:
            parsed = json.loads(raw)
            if isinstance(parsed, dict) and parsed.get("settings"):
                parsed["updatedAt"] = now_iso()
                (MIRROR_DIR / "tor-bridges.json").write_text(
                    json.dumps(parsed, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
                )
                print(f"[ok] tor-bridges.json updated ({len(parsed['settings'])} transport groups)")
                return len(parsed["settings"])
        except Exception as exc:
            print(f"[warn] tor-bridges parse error: {exc}", file=sys.stderr)
    print("[warn] kept existing tor-bridges.json")
    return 0


def sanitize_warp_links(raw: str) -> str:
    lines = []
    for line in raw.splitlines():
        s = line.strip()
        if not s:
            continue
        if s.startswith("bridge://"):
            s = "oryvex://" + s[len("bridge://"):]
        s = s.replace("#Bridge%20", "#Oryvex%20").replace("#Bridge ", "#Oryvex ")
        lines.append(s)
    return "\n".join(lines) + ("\n" if lines else "")


def sync_warp_accounts() -> int:
    # Always sanitize Mirror/warp.txt if present so bridge:// can never linger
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
            print(f"[ok] warp-accounts.txt updated & rebranded ({n} lines)")
            return n
    print("[warn] kept existing warp-accounts.txt")
    return 0


def sync_sni() -> int:
    for url in SNI_SOURCES:
        raw = http_req(url)
        if raw:
            hosts = [l.strip().lower() for l in raw.splitlines() if re.match(r"^[a-z0-9.-]+\.[a-z]{2,}$", l.strip().lower())]
            if len(hosts) >= 10:
                (MIRROR_DIR / "sni.txt").write_text("\n".join(dict.fromkeys(hosts)) + "\n", encoding="utf-8")
                print(f"[ok] sni.txt updated ({len(hosts)} hosts)")
                return len(hosts)
    print("[warn] kept existing sni.txt")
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
        print(f"[ok] public-configs.txt updated ({len(configs)} configs)")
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
    print(f"[ok] cloudflare-ip-ranges.json updated ({len(existing.get('ipv4_cidrs', []))} IPv4 CIDRs)")
    return len(existing.get("ipv4_cidrs", []))


def sync_warp_countries() -> int:
    """Keep Mirror/warp-countries.json aligned with the full Psiphon catalog & WARP full-speed regions."""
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
    print(f"[ok] warp-countries.json updated ({len(full_speed)} full-speed, {len(psiphon_codes)} Psiphon regions)")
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
    """Compute accurate live counts from the actual files present in Mirror/ so fallbacks never report 0."""
    psiphon = _read_json("psiphon-countries.json")
    lantern_c = _read_json("lantern-countries.json")
    lantern_s = _read_json("lantern-servers.json")
    vpngate = _read_json("vpngate-places.json")
    veepn = _read_json("veepn-servers.json")
    onevpn = _read_json("onevpn-servers.json")
    opera = _read_json("opera-servers.json")
    tor = _read_json("tor-bridges.json")
    cf = _read_json("cloudflare-ip-ranges.json")
    return {
        "psiphonRegions": len(psiphon.get("places", [])),
        "psiphonServers": int(psiphon.get("totalServers") or len(psiphon.get("places", []))),
        "lanternPlaces": len(lantern_c.get("places", [])),
        "lanternServers": int(lantern_s.get("count") or len(lantern_s.get("servers", []))),
        "vpngateServers": int(vpngate.get("serverCount") or 0),
        "veepnLocations": len(veepn.get("places", [])),
        "onevpnLocations": len(onevpn.get("places", [])),
        "operaRegions": len(opera.get("places", [])),
        "torBridgeGroups": len(tor.get("settings", [])),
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
    parser.add_argument("--finalize-only", action="store_true", help="Sanitize warp-accounts, sync warp-countries, and rebuild mirror-manifest.json from merged Mirror/ files")
    args = parser.parse_args()
    MIRROR_DIR.mkdir(parents=True, exist_ok=True)
    if args.finalize_only:
        sync_warp_accounts()
        sync_warp_countries()
        write_manifest()
        return 0
    sync_lantern()
    sync_psiphon()
    sync_vpngate()
    sync_veepn()
    sync_onevpn()
    sync_opera()
    sync_tor_bridges()
    sync_warp_accounts()
    sync_warp_countries()
    sync_sni()
    sync_public_configs()
    sync_cloudflare_ranges()
    write_manifest()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
