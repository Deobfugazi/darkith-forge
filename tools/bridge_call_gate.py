#!/usr/bin/env python3
"""bridge_call_gate.py — every bridge method a page CALLS must exist on the bridge.

WHY THIS EXISTS
---------------
TermKit called b.graftStatus(). The bridge exposes graftAlpineStatus. Nothing caught it:
the string probe list said "MISSING graftStatus" and the status line said "unknown
(bridge did not report)", and both were true statements about a method that never
existed. The consequence was not a cosmetic line - the bridge's status() was never
called, so ensureRootfs() never ran, so the Alpine rootfs was never extracted, and
`alpine <cmd>` returned "rootfs not installed" forever.

That is a call/contract mismatch, and it is mechanically detectable: parse every
`b.<name>(`, `<obj>.<name>(` on a bridge handle, and every string in a capability probe
list, and assert each name is a @JavascriptInterface method on HomekeeperBridge.

A page that calls a method the bridge does not have is a page that cannot work, and no
amount of "the strings are in the dex" proves otherwise.

EXIT 0 every called method exists · 1 a call to a missing method · 2 bad input
"""
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BRIDGE = os.path.join(ROOT, "app", "src", "main", "java", "com", "darkith",
                      "transliaison", "HomekeeperBridge.kt")
PAGES = [
    "app/src/main/assets/homekeeper.html",
    "app/src/main/assets/darkith-omega-termkit.html",
    "app/src/main/assets/darkith-omega-diamondkeep.html",
    "app/src/main/assets/darkith-omega-file-commander.html",
    "app/src/main/assets/darkith-omega-omni-player.html",
    "app/src/main/assets/darkith-omega-clinic.html",
]

# Names a page legitimately probes that are NOT bridge methods: shell builtins it
# handles itself, or methods on other registered interfaces.
NOT_BRIDGE = {
    "alert",              # AlertBridge, a separate addJavascriptInterface
    "HomekeeperBlobBridge",
}


def bridge_methods():
    with open(BRIDGE, encoding="utf-8", errors="replace") as f:
        kt = f.read()
    return set(re.findall(r"@JavascriptInterface\s+fun\s+([A-Za-z0-9_]+)", kt))


def page_calls(src):
    """Method names the page invokes on a BRIDGE handle, plus capability probe names.

    Deliberately narrow. A bare `b.foo(` matches DOM elements, Blobs and typed arrays as
    often as it matches the bridge, so only handles that are provably bridge objects are
    read: an explicit alias assigned from the bridge accessor, the accessor called
    inline, and the string-argument call forms. A gate that cries wolf on
    addEventListener gets switched off, which is worse than no gate.
    """
    # Comments describe the bug they fixed; they are not calls. Strip them first or the
    # gate flags the explanatory text ("called graftStatus, a method that does not exist").
    src = re.sub(r"/\*[\s\S]*?\*/", " ", src)
    src = re.sub(r"(?m)//[^\n]*$", " ", src)
    names = set()
    # 1. aliases the page itself declares as bridge handles:
    #      const b = alpineBridge();   const B = bridgeObj("x");   var h = bridge();
    #    ONLY these three accessors. `el('div')` and friends are DOM, not the bridge.
    aliases = set(re.findall(
        r"(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:alpineBridge\(\)|bridge\(\)|bridgeObj\()",
        src))
    for a in aliases:
        names |= set(re.findall(r"\b%s\.([a-zA-Z][A-Za-z0-9_]*)\s*\(" % re.escape(a), src))
    # 2. the accessor called inline:  bridgeObj("graftAlpineExec").foo(  /  bridge().foo(
    names |= set(re.findall(r"bridgeObj\(\s*['\"]([A-Za-z0-9_]+)['\"]", src))
    names |= set(re.findall(r"\bbridge\(\)\.([a-zA-Z][A-Za-z0-9_]*)\s*\(", src))
    # 3. string-argument dispatch forms that only exist for the bridge:
    names |= set(re.findall(r"\.call\(\s*['\"]([A-Za-z0-9_]+)['\"]", src))
    names |= set(re.findall(r"HKB\.sh\(", src)) and {"shellExec", "shellExecT"} or set()
    # 4. capability probe arrays: const names = ["a","b",...]
    for arr in re.findall(r"const\s+\w*names\w*\s*=\s*\[([^\]]+)\]", src):
        names |= set(re.findall(r"['\"]([A-Za-z0-9_]+)['\"]", arr))
    return names


def main():
    if not os.path.isfile(BRIDGE):
        print("BLOCKED: no bridge at %s" % BRIDGE)
        return 2
    have = bridge_methods()
    if not have:
        print("BLOCKED: the bridge exposes no @JavascriptInterface methods")
        return 2

    print("== bridge call gate: %d bridge methods ==" % len(have))
    failures = 0
    for rel in PAGES:
        p = os.path.join(ROOT, rel)
        if not os.path.isfile(p):
            print("  SKIP  %-42s (absent)" % rel)
            continue
        with open(p, encoding="utf-8", errors="replace") as f:
            src = f.read()
        called = page_calls(src) - NOT_BRIDGE
        # Only names in the bridge's own namespaces can be a contract violation. A page
        # calls DOM (addEventListener), Blob (subarray), and typed-array (toString)
        # methods through variables that are not the bridge at all. Restricting to the
        # prefixes the bridge actually uses keeps the gate precise: it cannot cry wolf,
        # so it will not be switched off, and every real graft*/hw*/file*/shell* call is
        # still checked.
        PREFIXES = ("graft", "hw", "file", "shell", "net", "forge", "donor", "apk",
                    "pkg", "camera", "clock", "contacts", "media", "dial", "sms",
                    "notif", "omega", "omega", "browser", "open", "share", "install",
                    "selfRepack", "selfSibling", "signer", "record", "copy", "device",
                    "sys", "storage", "request", "launch", "heal", "ingest", "translate",
                    "zip", "unzip", "exec", "mem", "root", "under", "verify", "norm")
        called = {c for c in called if c.startswith(PREFIXES)}
        missing = sorted(called - have)
        if missing:
            failures += 1
            print("  FAIL  %-42s calls %d method(s) the bridge does not have:" % (rel, len(missing)))
            for m in missing:
                print("          - %s" % m)
        else:
            print("  PASS  %-42s %d call(s), all real" % (rel, len(called)))
    print()
    if failures:
        print("BRIDGE CALL GATE: FAIL")
        return 1
    print("BRIDGE CALL GATE: PASS")
    return 0


if __name__ == "__main__":
    sys.exit(main())
