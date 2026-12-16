#!/usr/bin/env python3
"""boot_integrity_gate.py — a surface that throws while binding is a dead surface.

THE CLASS (general, not this repo): a single uncaught error inside a binding
routine aborts every binding after it. The page still loads, still paints, and
looks healthy; the controls that never got bound are silently inert. Nothing
logs it. This is how a removed element turns into "the app does not respond".

THE SPECIMEN (measured 2026-12-16): removing the obsolete in-page file manager
deleted #fm-splitter. App.bindSplitter() then ran `sp.addEventListener(...)` on
null, threw inside bindAll(), and every binding registered after it — edge
swipes, app nav, press handling — never ran. The suite was green because it
tested those features through paths that did not depend on bindAll.

THE CURE (portable): boot every surface in a real DOM and require ZERO uncaught
errors. A boot that throws is a FAIL regardless of what else passes.

Usage:
  python3 tools/boot_integrity_gate.py [surface.html ...]
  python3 tools/boot_integrity_gate.py --selftest

Exit 0 = every surface booted clean. Exit 1 = at least one threw.
"""
from __future__ import annotations

import json
import pathlib
import shutil
import subprocess
import sys
import tempfile

ROOT = pathlib.Path(__file__).resolve().parents[1]
ASSETS = ROOT / "app/src/main/assets"

# The surfaces a user actually lands on. A dead one here is a dead product.
SURFACES = [
    "homekeeper.html",
    "darkith-omega-termkit.html",
    "darkith-omega-diamondkeep.html",
    "darkith-omega-file-commander.html",
    "darkith-omega-omni-player.html",
]

HARNESS = r"""
const fs = require("fs");
const { JSDOM, VirtualConsole } = require("jsdom");
const file = process.argv[2];
const errors = [];
const vc = new VirtualConsole();
vc.on("jsdomError", (e) => {
  const d = e && (e.detail || e.cause);
  errors.push(String((d && (d.stack || d.message)) || e.message || e).split("\n").slice(0, 4).join("\n"));
});
vc.on("error", (...a) => errors.push("console.error: " + a.map(String).join(" ")));
const dom = new JSDOM(fs.readFileSync(file, "utf8"), {
  runScripts: "dangerously",
  virtualConsole: vc,
  pretendToBeVisual: true,
  url: "file:///android_asset/" + require("path").basename(file),
  beforeParse(w) {
    w.HTMLCanvasElement.prototype.getContext = function () {
      return new Proxy({}, { get: (t, k) => (k === "canvas" ? this : () => {}) });
    };
    if (!w.matchMedia) {
      w.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {},
        addEventListener() {}, removeEventListener() {} });
    }
  },
});
setTimeout(() => {
  process.stdout.write(JSON.stringify({ errors }));
  process.exit(0);
}, 2600);
"""


def check_surface(path: pathlib.Path) -> tuple[bool, str]:
    if not path.exists():
        return False, "surface missing"
    # The harness must live where node can resolve jsdom (the repo's node_modules).
    # A harness in /tmp cannot, and a missing module is NOT a product failure: it
    # is an unproven check, which is a SKIP, never a FAIL. A gate that cries wolf
    # is a broken gate.
    harness_dir = ROOT / ".forge_work" / "boot_gate"
    harness_dir.mkdir(parents=True, exist_ok=True)
    harness = harness_dir / "boot.js"
    harness.write_text(HARNESS, encoding="utf-8")
    try:
        cp = subprocess.run(
            ["node", str(harness), str(path)],
            capture_output=True, text=True, timeout=180, cwd=str(ROOT),
        )
    except FileNotFoundError:
        return False, "SKIP: node absent (boot cannot be proven)"
    except subprocess.TimeoutExpired:
        return False, "boot hung (no settle within 180s)"
    if cp.returncode != 0:
        err = cp.stderr.strip()
        if "Cannot find module" in err:
            return False, "SKIP: jsdom not resolvable (boot cannot be proven)"
        return False, f"harness exited {cp.returncode}: {err[:200]}"
    try:
        errors = json.loads(cp.stdout)["errors"]
    except Exception:
        return False, f"unreadable harness output: {cp.stdout[:160]}"
    if errors:
        return False, f"{len(errors)} uncaught error(s); first: {errors[0].splitlines()[0]}"
    return True, "booted with 0 uncaught errors"


def selftest() -> int:
    """The gate must fire on the exact defect and stay silent on the cure."""
    ok = True
    with tempfile.TemporaryDirectory() as td:
        td = pathlib.Path(td)
        broken = td / "broken.html"
        broken.write_text(
            "<!doctype html><html><body><div id='a'></div><script>\n"
            "document.getElementById('missing').addEventListener('click',()=>{});\n"
            "</script></body></html>", encoding="utf-8")
        passed, note = check_surface(broken)
        if note.startswith("SKIP"):
            print(f"  selftest broken surface -> UNMEASURED  ({note})")
            return 3
        print(f"  selftest broken surface -> {'FAIL as required' if not passed else 'DID NOT FIRE'}  ({note})")
        ok &= not passed

        clean = td / "clean.html"
        clean.write_text(
            "<!doctype html><html><body><div id='a'></div><script>\n"
            "var el=document.getElementById('missing'); if(el)el.addEventListener('click',()=>{});\n"
            "</script></body></html>", encoding="utf-8")
        passed, note = check_surface(clean)
        # A SKIP is not a false positive: jsdom absent means nothing was measured.
        # Reporting SKIP as FAIL is the crying-wolf defect this gate exists to catch.
        if note.startswith("SKIP"):
            print(f"  selftest guarded surface -> UNMEASURED  ({note})")
            return 3
        print(f"  selftest guarded surface -> {'PASS as required' if passed else 'FALSE POSITIVE'}  ({note})")
        ok &= passed
    print("  selftest: " + ("PASS" if ok else "FAIL"))
    return 0 if ok else 1


def main() -> int:
    args = [a for a in sys.argv[1:] if a != "--selftest"]
    if "--selftest" in sys.argv:
        return selftest()

    if not shutil.which("node"):
        print("boot_integrity_gate: SKIP - node is absent, boot cannot be proven")
        print("  (SKIP is not PASS. Install node or run where it exists.)")
        return 3
    try:
        subprocess.run(["node", "-e", "require('jsdom')"], capture_output=True,
                       check=True, cwd=str(ROOT), timeout=60)
    except Exception:
        print("boot_integrity_gate: SKIP - jsdom is absent, boot cannot be proven")
        return 3

    targets = [pathlib.Path(a) for a in args] if args else [ASSETS / s for s in SURFACES]
    failures = 0
    print("== boot integrity: every surface must boot with zero uncaught errors ==")
    for t in targets:
        ok, note = check_surface(t)
        print(f"  {'PASS' if ok else 'FAIL'}  {t.name:38s} {note}")
        failures += 0 if ok else 1
    print()
    if failures:
        print(f"BOOT INTEGRITY: FAIL — {failures} surface(s) throw while binding.")
        print("  An uncaught error in a binding routine aborts every binding after it.")
        return 1
    print(f"BOOT INTEGRITY: PASS — {len(targets)} surface(s) booted clean.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
