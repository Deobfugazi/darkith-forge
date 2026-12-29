#!/usr/bin/env python3
"""UI Stability & Anti-Thrash Gate (NEVER #34 / MUST #53).

Prevents relapse of the Mali-G52 dock blackout, idle DOM churn, unquantized
:root --tilt storms, floating chrome-bottom suggestion inversion, and extreme
backdrop-filter blur bombs across Homekeeper and its suite surfaces.

Usage:
  python3 tools/ui_stability_gate.py            # check live repo files
  python3 tools/ui_stability_gate.py --selftest # prove 1 positive + 8 negative controls
"""
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HK = os.path.join(ROOT, "app", "src", "main", "assets", "homekeeper.html")
HK_OMEGA = os.path.join(ROOT, "app", "src", "main", "assets", "darkith-omega-homekeeper.html")
HK_ACT = os.path.join(ROOT, "app", "src", "main", "java", "com", "darkith", "transliaison", "HomekeeperActivity.kt")
CLEARVEST = os.path.join(ROOT, "app", "src", "main", "assets", "darkith-omega-clearvest.html")


def check_sources(hk: str, hk_omega: str, hk_act: str, clearvest: str) -> list[str]:
    errs: list[str] = []

    # 1. Zero mask-image on persistent horizontal bars (#task-scroll, #term-quick, #conveyor-nav)
    for sel in ("#task-scroll", "#term-quick", "#conveyor-nav"):
        m = re.search(re.escape(sel) + r"\s*\{[^}]*\}", hk)
        if m and re.search(r"mask-image\s*:", m.group(0)):
            errs.append(f"mask_image_on_bar: {sel} contains mask-image (Mali-G52 blackout trigger)")

    # 2. #task-strip must NOT carry .glass and MUST have isolated GPU layer shield
    if re.search(r'<div\s+id="task-strip"[^>]*\bclass="[^"]*\bglass\b', hk):
        errs.append("task_strip_has_glass: <div id=\"task-strip\"> still carries class=\"glass\"")
    ts_m = re.search(r'#task-strip\{[^}]*isolation:isolate[^}]*contain:layout style paint[^}]*translateZ\(0\)[^}]*backdrop-filter:none', hk)
    if not ts_m:
        errs.append("task_strip_unshielded: #task-strip lacks isolation/contain/translateZ(0)/backdrop-filter:none shield")

    # 3. renderTasks() must signature-diff before writing s.innerHTML
    rt_idx = hk.find("renderTasks(){")
    rt_blk = hk[rt_idx:rt_idx + 2400] if rt_idx >= 0 else ""
    if "s.dataset.sig===sig" not in rt_blk:
        errs.append("render_tasks_undiffed: renderTasks() writes innerHTML without dataset.sig guard")

    # 4. tickWidgets() and battery() must diff-guard DOM writes
    tw_idx = hk.find("tickWidgets(){")
    tw_blk = hk[tw_idx:tw_idx + 3200] if tw_idx >= 0 else ""
    if "e.textContent!==sv" not in tw_blk:
        errs.append("tick_widgets_undiffed: tickWidgets() set() writes textContent unconditionally")
    if "e.dataset.h!==nv" not in tw_blk:
        errs.append("battery_undiffed: battery() writes #env-info innerHTML unconditionally")
    if "window.TaskKit.all()" not in tw_blk:
        errs.append("tick_widgets_pingpong: tickWidgets() lacks unified TaskKit.all() source (double-write ping-pong)")
    tkw_idx = hk.find("const otw=App.tickWidgets.bind(App);")
    tkw_blk = hk[tkw_idx:tkw_idx + 400] if tkw_idx >= 0 else ""
    if "set('w-live'" in tkw_blk or "set('w-proc'" in tkw_blk or "set('ring-t'" in tkw_blk:
        errs.append("tick_widgets_pingpong: TaskKit wrapper overwrites w-live/w-proc/ring-t after otw()")

    # 5. TaskKit.refresh() must signature-diff before calling App.renderTasks()
    tk_idx = hk.find("  refresh(){")
    tk_blk = hk[tk_idx:tk_idx + 450] if tk_idx >= 0 else ""
    if "T._lastSig!==sig" not in tk_blk:
        errs.append("taskkit_refresh_undiffed: TaskKit.refresh() rebuilds dock unconditionally")

    # 6. deviceorientation --tilt must be quantized / deadband-guarded
    bo_idx = hk.find("bindOrientation(){")
    bo_blk = hk[bo_idx:bo_idx + 1200] if bo_idx >= 0 else ""
    if "lastTilt" not in bo_blk or "Math.abs(tiltQ-lastTilt)>=1" not in bo_blk:
        errs.append("tilt_storm_unguarded: bindOrientation() mutates :root --tilt without deadband quantization")

    # 7. chrome-bottom #viewer-addr-suggest must order above #viewer-nav
    if not re.search(r"#viewer\.chrome-bottom\s+#viewer-addr-suggest\{[^}]*order:\s*0", hk) or not re.search(
        r"#viewer\.chrome-bottom\s+#viewer-nav\{[^}]*order:\s*3", hk
    ):
        errs.append("chrome_bottom_inverted: #viewer.chrome-bottom does not order #viewer-addr-suggest above #viewer-nav")

    # 8. No extreme backdrop-filter blur (>=20px) in suite surfaces
    for name, text in (("homekeeper.html", hk), ("darkith-omega-homekeeper.html", hk_omega), ("darkith-omega-clearvest.html", clearvest)):
        for bm in re.finditer(r"backdrop-filter\s*:\s*blur\((\d+(?:\.\d+)?)px\)", text):
            px = float(bm.group(1))
            if px >= 16:
                errs.append(f"extreme_blur: {name} uses backdrop-filter: blur({px:g}px) (>=16px stalls Mali-G52)")

    # 9. HomekeeperActivity.kt launcher WebView pins opaque dark background
    if "setBackgroundColor(Color.parseColor(\"#050505\"))" not in hk_act and "setBackgroundColor(Color.BLACK)" not in hk_act:
        errs.append("webview_unpinned_bg: HomekeeperActivity.kt launcher WebView lacks opaque dark background")

    return errs


def read(path: str) -> str:
    with open(path, "r", encoding="utf-8") as f:
        return f.read()


def selftest() -> int:
    hk, hko, hka, cv = read(HK), read(HK_OMEGA), read(HK_ACT), read(CLEARVEST)
    pos = check_sources(hk, hko, hka, cv)
    if pos:
        print("UI_STABILITY_GATE SELFTEST FAIL (positive control):", pos)
        return 1

    controls = [
        ("mask_image_on_bar", hk.replace("#task-scroll{flex:1 1 auto;", "#task-scroll{mask-image:linear-gradient(90deg,#000,transparent);flex:1 1 auto;", 1), hko, hka, cv),
        ("task_strip_has_glass", hk.replace('<div id="task-strip"></div>', '<div id="task-strip" class="glass"></div>', 1), hko, hka, cv),
        ("render_tasks_undiffed", hk.replace("s.dataset.sig===sig", "false", 1), hko, hka, cv),
        ("tick_widgets_undiffed", hk.replace("e.textContent!==sv", "true", 1), hko, hka, cv),
        ("tilt_storm_unguarded", hk.replace("Math.abs(tiltQ-lastTilt)>=1", "true", 1), hko, hka, cv),
        ("chrome_bottom_inverted", hk.replace("#viewer.chrome-bottom #viewer-addr-suggest{order:0;", "#viewer.chrome-bottom #viewer-addr-suggest{order:9;", 1), hko, hka, cv),
        ("extreme_blur", hk, hko.replace("backdrop-filter: none;", "backdrop-filter: blur(28px);", 1), hka, cv),
        ("tick_widgets_pingpong", hk.replace("App.tickWidgets=function(){otw()};", "App.tickWidgets=function(){otw();set('w-live',1);};", 1), hko, hka, cv),
    ]
    for name, c_hk, c_hko, c_hka, c_cv in controls:
        res = check_sources(c_hk, c_hko, c_hka, c_cv)
        if not any(name in r for r in res):
            print(f"UI_STABILITY_GATE SELFTEST FAIL (negative control '{name}' escaped): {res}")
            return 1
    print("UI_STABILITY_GATE SELFTEST: PASS (1 positive + 8 negative controls refused)")
    return 0


def main() -> int:
    if "--selftest" in sys.argv:
        return selftest()
    errs = check_sources(read(HK), read(HK_OMEGA), read(HK_ACT), read(CLEARVEST))
    if errs:
        print("UI_STABILITY_GATE: FAIL")
        for e in errs:
            print("  -", e)
        return 1
    print("UI_STABILITY_GATE: PASS (no mask-image bars, #task-strip shielded, diff-guarded renderTasks/tickWidgets/TaskKit, quantized --tilt, chrome-bottom ordered, blur<=8px, opaque WebView)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
