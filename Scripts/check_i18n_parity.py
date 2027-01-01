#!/usr/bin/env python3
"""
OryvexVPN CI Localization Parity & Branding Audit Script.
Verifies:
  1. 100% key parity across Windows i18n-fa.ts, i18n-ru.ts, and i18n-zh.ts.
  2. 100% key parity across Android values/strings.xml, values-fa/strings.xml,
     values-ru/strings.xml, and values-zh-rCN/strings.xml.
  3. Zero leaked external brand strings across source, assets, and workflows.
"""

from __future__ import annotations

import re
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

FORBIDDEN_BRAND_PATTERNS = [
    re.compile(r"\bUAC\s+Direct\b", re.IGNORECASE),
    re.compile(r"\bUAC\s+SNI\s+SPOOFER\b", re.IGNORECASE),
    re.compile(r"\buac-pt\b", re.IGNORECASE),
    re.compile(r"\buacspoofer\b", re.IGNORECASE),
]


def check_windows_i18n() -> list[str]:
    errors: list[str] = []
    win_dir = ROOT / "Windows" / "src" / "renderer" / "src"
    keys_by_lang: dict[str, set[str]] = {}
    for lang in ("fa", "ru", "zh"):
        path = win_dir / f"i18n-{lang}.ts"
        if not path.exists():
            errors.append(f"Missing Windows i18n file: {path}")
            continue
        text = path.read_text(encoding="utf-8")
        keys = set(re.findall(r"^\s+'((?:\\'|[^'])+)'\s*:", text, re.MULTILINE))
        keys |= set(re.findall(r'^\s+"((?:\\"|[^"])+)"\s*:', text, re.MULTILINE))
        keys_by_lang[lang] = keys

    if len(keys_by_lang) == 3:
        union = set().union(*keys_by_lang.values())
        for lang, keys in keys_by_lang.items():
            missing = sorted(union - keys)
            if missing:
                errors.append(
                    f"Windows i18n-{lang}.ts missing {len(missing)} keys: {missing[:10]}"
                )
        print(
            f"[OK] Windows i18n parity: fa={len(keys_by_lang['fa'])}, "
            f"ru={len(keys_by_lang['ru'])}, zh={len(keys_by_lang['zh'])}"
        )
    return errors


def check_android_i18n() -> list[str]:
    errors: list[str] = []
    res_dir = ROOT / "Android" / "app" / "src" / "main" / "res"
    files = {
        "en": res_dir / "values" / "strings.xml",
        "fa": res_dir / "values-fa" / "strings.xml",
        "ru": res_dir / "values-ru" / "strings.xml",
        "zh": res_dir / "values-zh-rCN" / "strings.xml",
    }
    keys_by_lang: dict[str, set[str]] = {}
    for lang, path in files.items():
        if not path.exists():
            errors.append(f"Missing Android strings.xml: {path}")
            continue
        tree = ET.parse(path)
        keys_by_lang[lang] = {
            el.attrib["name"]
            for el in tree.findall("string")
            if el.attrib.get("translatable") != "false"
        }

    if "en" in keys_by_lang:
        base = keys_by_lang["en"]
        for lang in ("fa", "ru", "zh"):
            if lang not in keys_by_lang:
                continue
            missing = sorted(base - keys_by_lang[lang])
            if missing:
                errors.append(
                    f"Android {lang} strings.xml missing {len(missing)} keys: {missing[:10]}"
                )
        print(
            f"[OK] Android i18n parity: en={len(keys_by_lang['en'])}, "
            f"fa={len(keys_by_lang['fa'])}, ru={len(keys_by_lang['ru'])}, zh={len(keys_by_lang['zh'])}"
        )
    return errors


def check_branding() -> list[str]:
    errors: list[str] = []
    scan_roots = [
        ROOT / "Windows" / "src",
        ROOT / "Android" / "app" / "src",
        ROOT / "Assets",
        ROOT / ".github",
        ROOT / "README.md",
    ]
    text_exts = {".ts", ".tsx", ".js", ".jsx", ".kt", ".java", ".xml", ".css", ".yml", ".yaml", ".md", ".json", ".svg", ".txt"}
    for target in scan_roots:
        if not target.exists():
            continue
        paths = [target] if target.is_file() else [p for p in target.rglob("*") if p.is_file() and p.suffix.lower() in text_exts]
        for p in paths:
            try:
                content = p.read_text(encoding="utf-8", errors="ignore")
            except OSError:
                continue
            for pat in FORBIDDEN_BRAND_PATTERNS:
                if pat.search(content):
                    errors.append(f"Forbidden external brand token ({pat.pattern}) found in {p.relative_to(ROOT)}")
    if not errors:
        print("[OK] Branding audit: zero external brand leaks found")
    return errors


def main() -> int:
    errors: list[str] = []
    errors.extend(check_windows_i18n())
    errors.extend(check_android_i18n())
    errors.extend(check_branding())
    if errors:
        for err in errors:
            print(f"[FAIL] {err}", file=sys.stderr)
        return 1
    print("[PASS] All localization parity and branding checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
