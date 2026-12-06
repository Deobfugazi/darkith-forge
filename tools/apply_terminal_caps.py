#!/usr/bin/env python3
"""apply_terminal_caps.py — land the terminal's `caps` builtin into homekeeper.html.

Idempotent, deterministic splice: inserts the `caps` builtin (wired to
window.darkith.execCaps) right after the native-session wiring block. Refuses
(no silent success) if the anchor is absent — the anchor only exists in the
wired page (the one with sh/shellExec session support), which is the source of
truth: app/src/main/assets/homekeeper.html.

Usage:  python3 tools/apply_terminal_caps.py [path/to/homekeeper.html]
Exit 0 = applied or already present; exit 1 = anchor missing, nothing written.
"""
import sys, pathlib

DEFAULT = pathlib.Path(__file__).resolve().parents[1] / "app/src/main/assets/homekeeper.html"
ANCHOR = 'builtins["native"] = builtins["sh"]; HELP["native"] = HELP["sh"];'
MARK = '/* execCaps: truthful capability probe (docs/ARCHITECTURE-OMEGA.md 2a) */'
INSERT = (
    '    ' + MARK + '\n'
    '    def("caps", "caps — what this host can actually exec (probed, never assumed): native lib*.so in nativeLibraryDir, wasm tier, proot. Needs the APK bridge.", function () {\n'
    '      if (!B_ || typeof B_.execCaps !== "function") return err("caps: needs the APK bridge with execCaps", 127);\n'
    '      try {\n'
    '        var j = JSON.parse(String(B_.execCaps()));\n'
    '        out("nativeLibraryDir: " + (j.nativeLibraryDir || "?"));\n'
    '        (j.native || []).forEach(function (n) { out("  " + n.name + "  " + n.state); });\n'
    '        out("wasm: " + ((j.wasm && j.wasm.length) ? j.wasm.join(", ") : "(no runtime shipped)"));\n'
    '        out("proot: " + (j.proot ? "available" : "not installed"));\n'
    '        if (j.runtimeHost && j.runtimeHost.runtimes) j.runtimeHost.runtimes.forEach(function (rt) { out("  runtime " + rt.name + "  " + rt.state); });\n'
    '      } catch (e) { return err("caps: " + (e && e.message || e), 1); }\n'
    '      return 0;\n'
    '    });\n'
)

def main():
    target = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT
    text = target.read_text(encoding="utf-8")
    if MARK in text:
        print("SKIP: caps builtin already present")
        return
    i = text.find(ANCHOR)
    if i < 0:
        print("FAIL: anchor not found — the wired native-session page must land first (sh/shellExec block)")
        sys.exit(1)
    j = i + len(ANCHOR)
    out = text[:j] + "\n" + INSERT.rstrip("\n") + text[j:]
    target.write_text(out, encoding="utf-8")
    print("OK: caps builtin inserted into", target)

if __name__ == "__main__":
    main()
