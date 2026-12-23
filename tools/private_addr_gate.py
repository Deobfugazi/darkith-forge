#!/usr/bin/env python3
"""private_addr_gate.py — the browser's private-address gate must block every non-public host.

WHY THIS EXISTS
---------------
The live page carried this regex (measured 2026-12-18):

    /^(localhost|127\\.\\d+...|10\\.\\d+...|192\\.168\\.\\d+...|169\\.254\\.\\d+...|0\\.0\\.0\\.0|::1|...)$/i

Six hosts walked straight through it: 172.16.0.1, 172.20.1.1, 172.31.255.255, 100.64.0.1,
[fd00::1] and [::1]. A dotted-string regex cannot express 172.16/12 or 100.64/10, so the
page now parses octets. This gate keeps it honest by extracting the page's own
isPrivateHost() and running it against a table of hosts that MUST be blocked and hosts
that MUST be allowed.

It is not a re-implementation: it evaluates the function from the shipped file, so a
regression in the page fails the gate.

EXIT 0 all cases correct · 1 a leak or a false block · 2 the function is missing
"""
import re
import subprocess
import sys
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def page_path(root=None):
    r = root or ROOT
    return os.path.join(r, "app", "src", "main", "assets", "darkith-omega-diamondkeep.html")

MUST_BLOCK = [
    "localhost", "127.0.0.1", "127.1", "10.0.0.1", "10.1", "192.168.1.1", "192.168.1",
    "169.254.1.1", "0.0.0.0", "::1", "::", "[::1]", "[::ffff:127.0.0.1]", "0x7f000001",
    "2130706433", "172.16.0.1", "172.16", "172.20.1.1", "172.31.255.255", "100.64.0.1",
    "100.64", "[fd00::1]", "[fe80::1]", "198.18.0.1", "224.0.0.1", "anything.nip.io",
]
MUST_ALLOW = [
    "example.com", "8.8.8.8", "1.1.1.1", "github.com", "raw.githubusercontent.com",
    "172.15.0.1", "172.32.0.1", "100.63.0.1", "100.128.0.1",
]


def main():
    root = None
    if "--root" in sys.argv:
        root = sys.argv[sys.argv.index("--root") + 1]
    PAGE = page_path(root)
    try:
        src = open(PAGE, encoding="utf-8", errors="replace").read()
    except OSError as e:
        print("BLOCKED: cannot read %s: %s" % (PAGE, e))
        return 2

    a = src.find("function _octets")
    b = src.find("const PRIVATE_LOOPBACK")
    if a < 0 or b < 0 or b < a:
        print("BLOCKED: the page has no isPrivateHost/_octets implementation")
        return 2
    body = src[a:b]
    # The shell's DK.openWeb is the one web endpoint; it must carry the same function, byte for byte.
    SHELL = os.path.join(os.path.dirname(PAGE), "homekeeper.html")
    try:
        ssrc = open(SHELL, encoding="utf-8", errors="replace").read()
    except OSError as e:
        print("BLOCKED: cannot read %s: %s" % (SHELL, e))
        return 2
    sa = ssrc.find("function _octets")
    sb = ssrc.find("/* END isPrivateHost */")
    if sa < 0 or sb < 0 or sb < sa:
        print("BLOCKED: the shell has no isPrivateHost - DK.openWeb would skip the gate")
        return 2
    if ssrc[sa:sb] != body:
        print("FAIL  the shell's isPrivateHost differs from the browser page's (drift)")
        return 1

    js = body + "\nconst out=[];\n" \
         "for (const h of %s) out.push([h, isPrivateHost(h)]);\n" \
         "console.log(JSON.stringify(out));\n" % json.dumps(MUST_BLOCK + MUST_ALLOW)

    try:
        r = subprocess.run(["node", "-e", js], capture_output=True, text=True, timeout=60)
    except (OSError, subprocess.SubprocessError) as e:
        print("BLOCKED: cannot run node: %r" % (e,))
        return 2
    if r.returncode != 0:
        print("BLOCKED: the page's function did not evaluate:\n" + r.stderr[-600:])
        return 2

    try:
        results = dict(json.loads(r.stdout.strip().splitlines()[-1]))
    except (ValueError, IndexError) as e:
        print("BLOCKED: unreadable output: %r" % (e,))
        return 2

    leaks = [h for h in MUST_BLOCK if not results.get(h)]
    false_blocks = [h for h in MUST_ALLOW if results.get(h)]

    print("== private-address gate ==")
    print("   must block: %d   must allow: %d" % (len(MUST_BLOCK), len(MUST_ALLOW)))
    if leaks:
        print("FAIL  %d host(s) LEAK to the public:" % len(leaks))
        for h in leaks:
            print("        - %s" % h)
    if false_blocks:
        print("FAIL  %d public host(s) are wrongly blocked:" % len(false_blocks))
        for h in false_blocks:
            print("        - %s" % h)
    if leaks or false_blocks:
        print("\nPRIVATE ADDR GATE: FAIL")
        return 1
    print("\nPRIVATE ADDR GATE: PASS")
    return 0


if __name__ == "__main__":
    sys.exit(main())
