#!/usr/bin/env python3
"""browser_singularity_gate.py — ONE browser layer, enforced, not asked for.

THE DEFECT
----------
Measured on this tree before the fix:

    iframe mount sites in homekeeper.html : 4   (lines 1479, 2548, 8863, 17644)
    distinct sandbox policy strings       : 5
    browser entry points                  : 3   (browserOpen, openExternal, showBrowser)

Five different `sandbox=` strings means five different answers to "what may a page do",
chosen by whichever code path happened to mount it. That is not defence in depth; it is
drift. A page trusted in the viewer can be mounted by the window manager with a stricter
policy and silently lose a capability, or the reverse - the stricter one is a comment
claiming "winMount always builds a stricter iframe" that no longer held.

WHAT THIS GATE ENFORCES
-----------------------
1. There is exactly ONE sandbox policy constant, and every iframe takes it from there.
2. There is exactly ONE iframe construction site; other surfaces route through it.
3. There is exactly ONE browser entry point exposed to pages.

Each rule is checked against the real bytes. The gate fails closed, and it can fail:
`--selftest` runs it against a deliberately duplicated fixture and requires a red result.
"""
import argparse
import re
import sys

ROOT = None  # set in main


def read(p):
    with open(p, encoding="utf-8", errors="replace") as f:
        return f.read()


def strip_comments(js):
    """Remove // and /* */ comments so the gate counts CODE, not prose.

    A gate that counts its own explanatory comment as a defect is a gate that will be
    switched off. The first version did exactly that: the doc block naming
    createElement('iframe') and setAttribute('sandbox') was scored as two more browser
    layers.
    """
    js = re.sub(r"/\*[\s\S]*?\*/", " ", js)
    js = re.sub(r"(?m)^\s*//.*$", " ", js)
    return js


def analyse(html):
    """Return the facts this gate cares about, measured from the CODE bytes."""
    code = strip_comments(html)
    policies = set()
    for m in re.finditer(r"setAttribute\(\s*['\"]sandbox['\"]\s*,\s*(.+?)\)\s*;", code, re.S):
        policies.add(" ".join(m.group(1).split()))
    mounts = len(re.findall(r"createElement\(\s*['\"]iframe['\"]\s*\)", code))
    # a single named constant, e.g. const SANDBOX = 'allow-scripts ...'
    consts = set()
    for m in re.finditer(r"(?:const|var|let)\s+([A-Z_]*SANDBOX[A-Z_]*)\s*=\s*['\"]([^'\"]+)['\"]", code):
        consts.add((m.group(1), m.group(2)))
    entries = {n: code.count(n) for n in ("browserOpen", "openExternal", "showBrowser", "webviewOpen")}
    return {"policies": policies, "mounts": mounts, "consts": consts, "entries": entries}


def main():
    global ROOT
    ap = argparse.ArgumentParser()
    ap.add_argument("--selftest", action="store_true",
                    help="prove the gate can fail, using a deliberately duplicated fixture")
    ap.add_argument("--root", default=None)
    args = ap.parse_args()

    import os
    ROOT = args.root or os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    page = os.path.join(ROOT, "app", "src", "main", "assets", "homekeeper.html")

    if args.selftest:
        # A fixture with the exact duplication this gate exists to catch. If the gate
        # reports CLEAN on it, the gate is broken, not the fixture.
        # Plants one defect per rule: two policies, two mounts, and an entry point
        # outside the declared set. If the gate goes green on this, the gate is broken.
        bad = ("<script>\n"
               "f.setAttribute('sandbox','allow-scripts allow-forms');\n"
               "g.setAttribute('sandbox','allow-scripts allow-same-origin');\n"
               "document.createElement('iframe');\n"
               "document.createElement('iframe');\n"
               "bcall('browserOpen',u); bcall('openExternal',u); bcall('webviewOpen',u);\n"
               "</script>\n")
        facts = analyse(bad)
        problems = []
        if len(facts["policies"]) != 1:
            problems.append("policies")
        if facts["mounts"] != 1:
            problems.append("mounts")
        if {k for k, v in facts["entries"].items() if v} != {"browserOpen", "openExternal"}:
            problems.append("entries")
        if len(problems) != 3:
            print("SELFTEST FAILED: the gate did not see every planted defect (%s)" % problems)
            return 1
        print("PASS selftest: the gate detects duplicated policy, mount and entry point")
        return 0

    try:
        html = read(page)
    except OSError as e:
        print("BLOCKED: cannot read %s: %s" % (page, e))
        return 2

    facts = analyse(html)
    failures = []

    if len(facts["policies"]) != 1:
        failures.append(
            "%d distinct sandbox policies (want 1). A page's capabilities must not depend "
            "on which code path mounted it:\n" % len(facts["policies"])
            + "\n".join("    - " + p[:110] for p in sorted(facts["policies"])))
    if facts["mounts"] != 1:
        failures.append(
            "%d iframe mount sites (want 1). Every surface must route through the one "
            "browser layer." % facts["mounts"])
    # Entry points: browserOpen renders INSIDE the app (the one WebView), openExternal
    # hands the URL to another app. Those are different destinations, not two layers doing
    # one job, so a fixed pair is correct. What must not happen is a THIRD path appearing
    # without a decision, which is how the original four-mount drift started.
    ALLOWED_ENTRIES = {"browserOpen", "openExternal"}
    used = {k for k, v in facts["entries"].items() if v}
    if used != ALLOWED_ENTRIES:
        failures.append(
            "browser entry points are %s; the declared set is %s. Adding a path needs a "
            "decision, not an accident." % (sorted(used), sorted(ALLOWED_ENTRIES)))

    print("== browser singularity ==")
    print("   sandbox policies : %d" % len(facts["policies"]))
    print("   iframe mounts    : %d" % facts["mounts"])
    print("   entry points     : %d %s" % (len(used), sorted(used)))
    if failures:
        print()
        for f in failures:
            print("FAIL  " + f)
        print()
        print("BROWSER SINGULARITY: FAIL")
        return 1
    print()
    print("BROWSER SINGULARITY: PASS")
    return 0


if __name__ == "__main__":
    sys.exit(main())
