#!/usr/bin/env python3
"""display_coupling_gate.py — enforce NEVER #33 / MUST #52.

Verifies the hardware-coupled display invariants on the Omni Media Player and the
RFC 8259 JSON integrity of the Bridge Map dry-run probe adapter:

  1. darkith-omega-omni-player.html has ZERO dead `data-stitch-css-vh` style blobs
  2. #app uses container-relative viewport sizing (never hardcoded `height: 884px`)
  3. Omni Player suppresses duplicate #omega-clock inside embedded-shell
  4. Omni Player couples stage & canvas buffers dynamically via ResizeObserver + HWCouple + hwCaps
  5. Omni Player preserves stage viewport under short/landscape heights (max-height: 500px + is-ultra-short)
  6. homekeeper.html `netRun` dry-run probe args parse cleanly as strict RFC 8259 JSON

Usage:
  python3 tools/display_coupling_gate.py
  python3 tools/display_coupling_gate.py --selftest

Exit 0 = PASS, 1 = FAIL, 3 = SKIP (source file absent; a skip is never a pass, SPI-31).
"""
from __future__ import annotations

import json
import pathlib
import re
import sys

PLAYER = pathlib.Path("app/src/main/assets/darkith-omega-omni-player.html")
SHELL = pathlib.Path("app/src/main/assets/homekeeper.html")


def check_player(html: str) -> list[str]:
    errs: list[str] = []
    if "data-stitch-css-vh=" in html:
        errs.append("DEAD_STITCH_ATTR: dead data-stitch-css-vh attribute blob present")
    if re.search(r"#app\s*\{[^}]*height\s*:\s*\d+px", html):
        errs.append("HARDCODED_APP_HEIGHT: #app hardcodes a fixed px height instead of 100%/100dvh")
    if re.search(r"#float-menu\s*\{[^}]*max-height\s*:\s*\d+px", html):
        errs.append("HARDCODED_MENU_MAXHEIGHT: #float-menu hardcodes fixed px max-height")
    if not re.search(r"body\.embedded-shell\s+#omega-clock\s*\{\s*display\s*:\s*none", html):
        errs.append("MISSING_EMBEDDED_CLOCK_SUPPRESS: body.embedded-shell #omega-clock not hidden")
    for token, label in (
        ("HWCouple", "MISSING_HW_COUPLE"),
        ("ResizeObserver", "MISSING_RESIZE_OBSERVER"),
        ("hwCaps", "MISSING_HWCAPS_READER"),
        ("is-ultra-short", "MISSING_ULTRA_SHORT_MODE"),
        ("max-height: 500px", "MISSING_LANDSCAPE_MEDIA_RULE"),
        ("drawer-hw", "MISSING_HW_INSPECTOR_DRAWER"),
    ):
        if token not in html:
            errs.append(f"{label}: expected token {token!r} missing")
    return errs


def check_netrun_probe(shell_html: str) -> list[str]:
    errs: list[str] = []
    m = re.search(r"netRun\s*:\s*\{[^}]*args\s*:\s*\[\s*'((?:\\'|[^'])*)'\s*\]", shell_html)
    if not m:
        return ["MISSING_NETRUN_PROBE: could not locate netRun dry-run args in homekeeper.html"]
    raw = m.group(1).replace("\\'", "'")
    try:
        parsed = json.loads(raw)
        if not isinstance(parsed, dict) or "op" not in parsed:
            errs.append(f"BAD_NETRUN_PROBE_SHAPE: expected JSON object with 'op', got {raw!r}")
    except json.JSONDecodeError as e:
        errs.append(f"INVALID_NETRUN_PROBE_JSON: {raw!r} failed RFC 8259 parse: {e}")
    return errs


def selftest() -> int:
    good_player = (
        '<style>#app { position: relative; width: 100%; height: 100%; height: 100dvh; }\n'
        '#float-menu { max-height: calc(100% - 86px); }\n'
        'body.embedded-shell #omega-clock { display: none !important; }\n'
        '@media (max-height: 500px) { .hk-nav { padding: 3px; } }\n'
        'body.is-ultra-short #hk-footer { opacity: 0; }</style>'
        '<div id="drawer-hw"></div>'
        '<script>const HWCouple = { sync(){ new ResizeObserver(()=>{}); HKB.call("hwCaps"); } };</script>'
    )
    good_shell = "netRun:{path:'D',adapter:'ScratchForgeAdapter',args:['{\"op\":\"token\",\"action\":\"status\"}']},"

    if check_player(good_player) or check_netrun_probe(good_shell):
        print("SELFTEST FAIL: clean fixtures were rejected")
        return 1

    negatives = [
        ("hardcoded_884px", check_player(good_player.replace("height: 100dvh", "height: 884px"))),
        ("dead_stitch", check_player('<style data-stitch-css-vh="x">' + good_player)),
        ("clock_leak", check_player(good_player.replace("display: none", "display: block"))),
        ("missing_hwcouple", check_player(good_player.replace("HWCouple", "Nothing"))),
        ("single_quote_netrun", check_netrun_probe("netRun:{path:'D',args:['{\\'op\\':\\'token\\'}']},")),
    ]
    for name, res in negatives:
        if not res:
            print(f"SELFTEST FAIL: negative fixture {name!r} was not caught")
            return 1
    print("DISPLAY_COUPLING_GATE SELFTEST: PASS (1 positive + 5 negative controls refused)")
    return 0


def run() -> int:
    if not PLAYER.exists() or not SHELL.exists():
        print("DISPLAY_COUPLING_GATE: SKIP source_absent (a skip is never a pass, SPI-31)")
        return 3
    errs = check_player(PLAYER.read_text(encoding="utf-8", errors="replace"))
    errs += check_netrun_probe(SHELL.read_text(encoding="utf-8", errors="replace"))
    if errs:
        print("DISPLAY_COUPLING_GATE: FAIL")
        for e in errs:
            print("  -", e)
        return 1
    print("DISPLAY_COUPLING_GATE: PASS (container-relative stage, HWCouple, embedded clock suppressed, netRun JSON valid)")
    return 0


if __name__ == "__main__":
    raise SystemExit(selftest() if "--selftest" in sys.argv[1:] else run())
