#!/usr/bin/env python3
"""Unit tests for OryvexVPN Tor bridge sync & parser pipeline."""

import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import sync_mirror as sm


class TorBridgePipelineTest(unittest.TestCase):
    def test_sanitize_preserves_ampcache_front(self):
        cleaned = sm.sanitize_bridge_line(sm.SNOWFLAKE_AMP_BRIDGE)
        self.assertIsNotNone(cleaned)
        assert cleaned is not None
        self.assertIn("ampcache=https://cdn.ampproject.org/", cleaned)
        self.assertIn("front=www.google.com", cleaned)
        self.assertNotIn("fronts=www.google.com", cleaned)

    def test_sanitize_converts_front_to_fronts_without_ampcache(self):
        line = (
            "snowflake 192.0.2.3:80 2B280B23E1107BB62ABFC40DDCC8824814F80A72 "
            "url=https://1098762253.rsc.cdn77.org front=www.phpmyadmin.net,cdn.zk.mk "
            "utls-imitate=hellorandomizedalpn"
        )
        cleaned = sm.sanitize_bridge_line(line)
        self.assertIsNotNone(cleaned)
        assert cleaned is not None
        self.assertIn("fronts=www.phpmyadmin.net,cdn.zk.mk", cleaned)
        self.assertNotIn(" front=", cleaned)

    def test_sanitize_strips_inline_comment_and_prefix(self):
        raw = "Bridge webtunnel [2001:db8::1]:443 AE436F0E55D0F2010A6BBDAA75F5FA3F01F11808 url=https://example.org/path ver=0.0.5 # trailing note"
        cleaned = sm.sanitize_bridge_line(raw)
        self.assertEqual(
            cleaned,
            "webtunnel [2001:db8::1]:443 AE436F0E55D0F2010A6BBDAA75F5FA3F01F11808 url=https://example.org/path ver=0.0.5",
        )

    def test_dedupe_by_fingerprint(self):
        a = "obfs4 1.2.3.4:443 BA082BE2F93F034C56BBAFC4B07778A153718724 cert=AAA iat-mode=0"
        b = "obfs4 5.6.7.8:443 ba082be2f93f034c56bbafc4b07778a153718724 cert=BBB iat-mode=0"
        res = sm.dedupe_bridges([a, b], "obfs4")
        self.assertEqual(len(res), 1)

    def test_snowflake_keeps_both_cdn_and_amp_for_same_fingerprint(self):
        cdn = (
            "snowflake 192.0.2.3:80 2B280B23E1107BB62ABFC40DDCC8824814F80A72 "
            "url=https://1098762253.rsc.cdn77.org fronts=www.phpmyadmin.net utls-imitate=hellorandomizedalpn"
        )
        res = sm.dedupe_bridges([cdn, sm.SNOWFLAKE_AMP_BRIDGE], "snowflake")
        self.assertEqual(len(res), 2)

    def test_mirror_tor_files_valid(self):
        mirror = Path(__file__).resolve().parent.parent / "Mirror"
        jpath = mirror / "tor-bridges.json"
        tpath = mirror / "tor-bridges.txt"
        self.assertTrue(jpath.exists(), "Mirror/tor-bridges.json must exist")
        self.assertTrue(tpath.exists(), "Mirror/tor-bridges.txt must exist")
        data = json.loads(jpath.read_text(encoding="utf-8"))
        by_type = {s["bridges"]["type"]: s["bridges"]["bridge_strings"] for s in data["settings"]}
        self.assertGreaterEqual(len(by_type.get("webtunnel", [])), 2)
        self.assertGreaterEqual(len(by_type.get("obfs4", [])), 7)
        self.assertTrue(any("ampcache=https://cdn.ampproject.org/" in s for s in by_type.get("snowflake", [])))
        for line in tpath.read_text(encoding="utf-8").splitlines():
            s = line.strip()
            if not s or s.startswith("#"):
                continue
            self.assertTrue(
                s.startswith(("webtunnel ", "obfs4 ", "snowflake ")),
                f"Invalid tor-bridges.txt line: {s}",
            )
            self.assertNotIn(" #", s)



    def test_parse_onionoo_exits(self) -> None:
        sample = json.dumps({
            "relays": [
                {"country": "de", "country_name": "Germany", "observed_bandwidth": 5000000},
                {"country": "de", "country_name": "Germany", "observed_bandwidth": 7000000},
                {"country": "nl", "country_name": "Netherlands", "observed_bandwidth": 9000000},
                {"country": "ir", "country_name": "Iran", "observed_bandwidth": 1000},
                {"country": "A1", "country_name": "Anonymous Proxy", "observed_bandwidth": 1000},
            ]
        })
        places = sm.parse_onionoo_exits(sample)
        codes = [p["code"] for p in places]
        self.assertEqual(codes, ["DE", "NL"])
        self.assertEqual(places[0]["exits"], 2)
        self.assertEqual(places[0]["bandwidth"], 12000000)
        self.assertEqual(places[1]["exits"], 1)

if __name__ == "__main__":
    unittest.main()
