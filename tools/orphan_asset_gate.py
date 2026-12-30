#!/usr/bin/env python3
"""orphan_asset_gate.py — Every shipped HTML asset must be wired to a real route or explicitly documented.

Prevents FM-15 (shipped orphan assets that exist in app/src/main/assets/ with no live launcher route,
such as savf_core.html redirecting away to codebase or new .html tools dropped silently on disk).

Usage:
  python3 tools/orphan_asset_gate.py            # verify live repository
  python3 tools/orphan_asset_gate.py --selftest # prove 1 positive + 2 negative controls
"""
from __future__ import annotations

import os
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
ASSETS = ROOT / "app" / "src" / "main" / "assets"
HK_HTML = ASSETS / "homekeeper.html"

# Top-level .html files under app/src/main/assets/ that are intentionally NOT suite windows inside APP_ASSETS:
EXEMPT_ASSETS = {
    "homekeeper.html": "primary shell launcher entrypoint loaded by HomekeeperActivity",
    "darkith_ui.html": "MainActivity / studio standalone copy (byte-identical mirror of darkith-inscriber.html)",
    "darkith-omega-homekeeper.html": "standalone Omega Homekeeper dashboard surface gated by ui_stability_gate",
    "darkith-omega-clearvest.html": "standalone ClearVest surface gated by ui_stability_gate",
    "darkith-omega-diamondkeep-ledger.html": "standalone ledger reference viewer",
    "darkith-omega-camera.html": "Android role sub-app (camera) exercised standalone",
    "darkith-omega-clock.html": "Android role sub-app (clock) exercised standalone",
    "darkith-omega-contacts.html": "Android role sub-app (contacts) exercised standalone",
    "darkith-omega-messages.html": "Android role sub-app (messages) exercised standalone",
    "darkith-omega-phone.html": "Android role sub-app (phone) exercised standalone",
}

APP_ASSETS_RE = re.compile(
    r"const\s+APP_ASSETS\s*=\s*Object\.assign\(\s*Object\.create\(\s*null\s*\)\s*,\s*\{(?P<body>[^}]*)\}"
)
ENTRY_RE = re.compile(r"(\w+)\s*:\s*['\"]([^'\"]+)['\"]")


def check(assets_dir: pathlib.Path, hk_text: str, html_names: list[str] | None = None) -> list[str]:
    errs: list[str] = []
    if html_names is None:
        html_names = sorted(p.name for p in assets_dir.glob("*.html") if p.is_file())

    m = APP_ASSETS_RE.search(hk_text)
    if not m:
        return ["APP_ASSETS declaration missing in homekeeper.html"]

    declared = dict(ENTRY_RE.findall(m.group("body")))
    routed_files = set(declared.values())

    for fname in html_names:
        if fname in EXEMPT_ASSETS:
            continue
        if fname not in routed_files:
            errs.append(f"orphan_asset: {fname} ships in assets/ but is neither in APP_ASSETS nor EXEMPT_ASSETS")

    for key, fname in declared.items():
        if not (assets_dir / fname).is_file():
            errs.append(f"missing_asset: APP_ASSETS['{key}'] -> {fname} missing from assets/")

    # Ensure savf launches its own shipped savf_core.html asset instead of aliasing to codebase
    if "savf" not in declared or declared["savf"] != "savf_core.html":
        errs.append("savf_unwired: APP_ASSETS.savf must point to savf_core.html")
    if re.search(r"if\s*\(\s*m\s*===\s*['\"]codebase['\"][^)]*['\"]savf['\"]", hk_text):
        errs.append("savf_redirected: resolve() redirects aegis://savf to codebase instead of opening savf_core.html")
    if re.search(r"if\s*\(\s*key\s*===\s*['\"]code['\"][^)]*['\"]savf['\"]", hk_text):
        errs.append("savf_nav_redirected: bindAppNav() redirects savf to codebase instead of opening savf_core.html")

    return errs


def selftest() -> int:
    hk_text = HK_HTML.read_text(encoding="utf-8")
    live_htmls = sorted(p.name for p in ASSETS.glob("*.html") if p.is_file())
    pos = check(ASSETS, hk_text, live_htmls)
    if pos:
        print("ORPHAN_ASSET_GATE SELFTEST FAIL (positive control):", pos)
        return 1

    neg_orphan = check(ASSETS, hk_text, live_htmls + ["unwired-orphan-page.html"])
    if not any("orphan_asset:" in e for e in neg_orphan):
        print("ORPHAN_ASSET_GATE SELFTEST FAIL: failed to flag unwired-orphan-page.html")
        return 1

    neg_redir = check(
        ASSETS,
        hk_text.replace("savf:'savf_core.html'", "term:'savf_core.html'"),
        live_htmls,
    )
    if not any("savf_unwired" in e for e in neg_redir):
        print("ORPHAN_ASSET_GATE SELFTEST FAIL: failed to flag unwired savf_core.html")
        return 1

    print("ORPHAN_ASSET_GATE SELFTEST: PASS (1 positive + 2 negative controls refused)")
    return 0


def main() -> int:
    if "--selftest" in sys.argv:
        return selftest()
    if not HK_HTML.is_file():
        print(f"ORPHAN_ASSET_GATE: FAIL (missing {HK_HTML})")
        return 1
    errs = check(ASSETS, HK_HTML.read_text(encoding="utf-8"))
    if errs:
        print("ORPHAN_ASSET_GATE: FAIL")
        for e in errs:
            print("  -", e)
        return 1
    print("ORPHAN_ASSET_GATE: PASS (all shipped HTML assets accounted for and savf_core.html wired)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
