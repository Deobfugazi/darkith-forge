#!/usr/bin/env python3
"""ui_invariant_gate — measures app/src/main/assets/homekeeper.html against docs/UI-INVARIANT-HOMEKEEPER.md.

The invariant is a SPECIFICATION. This gate does not pretend the app conforms: it counts which
statically checkable properties are present, prints the ones that are MISSING, and fails only on
REGRESSION against proof/ui_invariant_baseline.json (a ratchet: a property that was present may not
disappear; a newly present property is recorded with --write-baseline). The browser gates of Part VIII
(axe-core, hardware emulation, stack-coordinator tests, forced colors, WebKit matrix, bundle size) are
listed as NOT_IMPLEMENTED and counted separately; they are never reported as passing.
"""
import json, os, re, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAGE = os.path.join(ROOT, "app/src/main/assets/homekeeper.html")
BASE = os.path.join(ROOT, "proof/ui_invariant_baseline.json")
CHECKS = [
    ("UI-DIALOG", "II/III: native <dialog> + showModal() for overlays", r"showModal\s*\("),
    ("UI-ARIA-LABEL", "VII.1: aria-labelledby on overlays", r"aria-labelledby"),
    ("UI-TRUSTED-TYPES", "VII.2: Trusted Types policy at the sink", r"trustedTypes\.createPolicy|require-trusted-types-for"),
    ("UI-FORCED-COLORS", "VII.4: @media (forced-colors: active)", r"forced-colors\s*:\s*active"),
    ("UI-REDUCED-MOTION", "III: prefers-reduced-motion respected", r"prefers-reduced-motion"),
    ("UI-SAFE-AREA", "III: env(safe-area-inset-*) respected", r"env\(\s*safe-area-inset"),
    ("UI-VISUAL-VIEWPORT", "III: visualViewport listener (virtual keyboard)", r"visualViewport"),
    ("UI-MIN-TARGET", "III: touch targets >= 44px (min-height/min-width 44px or 48px)", r"min-(?:height|width)\s*:\s*(?:44|48)px"),
    ("UI-NO-BARE-VH", "III: no bare 100vh without a dvh fallback (the app sizes with % in a WebView)", r"^(?![\s\S]*100vh)|100dvh"),
    ("UI-LOGICAL-PROPS", "VII.3: logical properties (inline/block)", r"(?:padding|margin)-(?:inline|block)|inset-(?:inline|block)"),
]
NOT_IMPLEMENTED = ["Gate 1 axe-core", "Gate 2 hardware emulation", "Gate 4 stack coordinator", "Gate 5 forced-colors emulation",
                   "Gate 7 WebKit matrix", "Gate 8 bundle analysis"]


def measure():
    text = open(PAGE, encoding="utf-8").read()
    return {cid: bool(re.search(rx, text)) for cid, _, rx in CHECKS}


def main():
    got = measure()
    base = json.load(open(BASE))["present"] if os.path.isfile(BASE) else None
    if "--write-baseline" in sys.argv:
        json.dump({"note": "ratchet: properties present in homekeeper.html; may only grow", "present": sorted(k for k, v in got.items() if v)}, open(BASE, "w"), indent=1)
        print("ui_invariant_gate: baseline written"); return 0
    n = sum(got.values())
    for cid, desc, _ in CHECKS:
        print(("PRESENT " if got[cid] else "MISSING ") + cid + "  " + desc)
    for g in NOT_IMPLEMENTED:
        print("NOT_IMPLEMENTED " + g)
    print("ui_invariant_gate: %d/%d static properties present; %d browser gates not implemented (spec only, not a pass)" % (n, len(CHECKS), len(NOT_IMPLEMENTED)))
    if base is None:
        print("ui_invariant_gate: FAIL — no baseline (run --write-baseline)"); return 1
    regress = [k for k in base if not got.get(k)]
    if regress:
        print("ui_invariant_gate: FAIL — regression: " + ", ".join(regress)); return 1
    print("ui_invariant_gate: PASS — no regression against the baseline (%d recorded)" % len(base))
    return 0


if __name__ == "__main__":
    sys.exit(main())
