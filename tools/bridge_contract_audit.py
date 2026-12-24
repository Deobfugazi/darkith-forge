#!/usr/bin/env python3
"""Bridge contract audit: which methods the HTML UI calls vs which the Kotlin
@JavascriptInterface bridge implements.

Why this exists (W-023 / SPI-6): a single-line `grep '@JavascriptInterface fun X'`
matches NOTHING when the annotation sits on its own line, so grep silently reports
every method as missing. This tool is multiline-aware, and it also catches the
reverse drift (a health panel listing methods that are not real bridge methods).

Usage:
  python3 tools/bridge_contract_audit.py <ui.html> <Bridge.kt> [--json]
"""
import re, sys, json

def extract(html, kt):
    bridge = set(re.findall(r"@JavascriptInterface\s+fun\s+([A-Za-z0-9_]+)", kt))
    ui = set(re.findall(r"bcall\(\s*'([A-Za-z0-9_]+)'", html))
    ui |= set(re.findall(r"has\(\s*'([A-Za-z0-9_]+)'", html))
    ui |= set(re.findall(r"window\.darkith\.([A-Za-z0-9_]+)\s*\(", html))
    # The HKB adapter dispatches through call("<method>", ...) / has("<method>"). It quotes with
    # DOUBLE quotes, so the single-quote patterns above matched nothing on the ported pages and
    # this audit printed "UI methods called: 0 ... contract complete" - a false PASS on the exact
    # surface it exists to check. Match both quote styles.
    # A local adapter is only a BRIDGE adapter if its own body reaches the bridge
    # (window.darkith / HKB / raw()[m]). Assuming the name `call` audited the symbolic
    # differentiator's AST helper call("sin", inner) as six phantom bridge methods
    # (cos exp log sin sqrt tan) — a gate that invents defects. Detect the adapters.
    adapters = set()
    for m in re.finditer(r"function\s+([A-Za-z0-9_$]+)\s*\(\s*[A-Za-z0-9_$]*", html):
        body = html[m.end():m.end() + 400]
        if re.search(r"HKB\.call|window\.darkith|raw\(\)\s*\[|typeof\s+b\[", body):
            adapters.add(m.group(1))
    for m in re.finditer(r"(?:const|let|var)\s+([A-Za-z0-9_$]+)\s*=\s*\([^)]*\)\s*=>\s*([^;\n]{0,200})", html):
        if re.search(r"HKB\.call|window\.darkith", m.group(2)):
            adapters.add(m.group(1))
    for ad in adapters:
        a = re.escape(ad)
        ui |= set(re.findall(r"\b" + a + r"\(\s*\"([A-Za-z0-9_]+)\"", html))
        ui |= set(re.findall(r"\b" + a + r"\(\s*'([A-Za-z0-9_]+)'", html))
    # The File Commander wraps the same dispatch as hkBridge("<method>", ...), which none of the
    # patterns above match - so a call to a method the bridge does not implement audited clean.
    # Any local alias of the form `const x = (m, ...a) => HKB.call(m, ...a)` must be covered.
    for alias in set(re.findall(r"(?:const|let|var)\s+([A-Za-z0-9_$]+)\s*=\s*\([^)]*\)\s*=>\s*"
                                r"(?:HKB|bridge|hk)\.?call\(", html)):
        ui |= set(re.findall(r"\b" + re.escape(alias) + r"\(\s*[\"']([A-Za-z0-9_]+)[\"']", html))
    # the health panel's declared expectation array (last ms=[...] wins)
    dash = set()
    ms = re.findall(r"ms\s*=\s*\[([^\]]*)\]", html)
    if ms:
        dash = set(x.strip().strip("'\"") for x in ms[-1].split(",") if x.strip())
    return bridge, ui, dash

def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    if len(args) < 2:
        print(__doc__); sys.exit(2)
    html = open(args[0], encoding="utf-8", errors="replace").read()
    kt = open(args[1], encoding="utf-8", errors="replace").read()
    bridge, ui, dash = extract(html, kt)

    missing = sorted(ui - bridge)          # UI calls it, bridge does not expose it -> runtime error
    unused = sorted(bridge - ui)           # bridge exposes it, UI never calls it -> dead surface
    dash_phantom = sorted(dash - bridge)   # health panel shows a dot for a method that is not real
    dash_omitted = sorted(bridge - dash - {"storageGranted", "version", "browserClose"})

    nt21_errors = []
    if "BRIDGE_MAP" in html:
        import os
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
        import bridge_call_gate as bcg
        sigs = dict(re.findall(r"@JavascriptInterface\s+fun\s+([A-Za-z0-9_]+)\s*\(([^)]*)\)", kt))
        nt21_errors, _ = bcg.audit_bridge_map(html, sigs, bcg.kotlin_duplicates())
        nt21_errors.extend(bcg.check_probe_router_safety(html))

    report = {
        "ui_html": args[0], "bridge_kt": args[1],
        "counts": {"ui": len(ui), "bridge": len(bridge), "dashboard": len(dash)},
        "MISSING_ui_needs_bridge_lacks": missing,
        "UNUSED_bridge_has_ui_never_calls": unused,
        "DASHBOARD_phantom_dot": dash_phantom,
        "DASHBOARD_omitted_real_methods": dash_omitted,
        "NT21_CONTRACT_ERRORS": nt21_errors,
    }
    if "--json" in sys.argv:
        print(json.dumps(report, indent=2))
        sys.exit(1 if (missing or nt21_errors) else 0)
    print("== bridge contract audit (NT XXI-A) ==")
    print(f"   UI methods called : {len(ui)}")
    print(f"   bridge methods    : {len(bridge)}")
    print(f"   dashboard ms[]    : {len(dash)}")
    print()
    print(f"MISSING (UI needs, bridge lacks) -> {missing or 'NONE  ✓ contract complete'}")
    print(f"UNUSED  (bridge has, UI never calls) -> {unused or 'NONE'}")
    print(f"DASHBOARD phantom dot (ms[] not a real method) -> {dash_phantom or 'NONE'}")
    print(f"DASHBOARD omitted (real method not shown) -> {dash_omitted or 'NONE'}")
    if "BRIDGE_MAP" in html:
        print(f"NT XXI-A contract errors -> {nt21_errors or 'NONE  ✓ 9-field/idemp/precedence valid'}")
    if missing or nt21_errors:
        sys.exit(1)

if __name__ == "__main__":
    main()
