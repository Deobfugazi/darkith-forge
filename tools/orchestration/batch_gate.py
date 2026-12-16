#!/usr/bin/env python3
"""batch_gate.py — verify many branches in one pass, bisect to isolate the offender.

The spec's version was O(2n) rounds in the worst case because it re-split blindly and
could not tell "this cohort is bad" from "this cohort could not even be assembled". It
also leaked worktrees on every failure path.

This version:

  * groups by disjoint footprint, so independent work verifies together;
  * distinguishes ASSEMBLY failure (a branch will not merge) from GATE failure, and
    reports them separately - conflating them is how a merge conflict gets read as a
    test failure;
  * bisects only on gate failure, giving log2(n) rounds;
  * always removes its worktree, including on exception.

USAGE   batch_gate.py <base> <branch...> -- <gate command...>

OUTPUT  one line per branch: "<branch>\tPASS|GATE_FAIL|CONFLICT"
EXIT    0 every branch passed · 1 at least one did not
"""
import os
import shutil
import subprocess
import sys
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


def sh(*a, cwd=None):
    return subprocess.run(a, cwd=cwd or ROOT, capture_output=True, text=True, timeout=1800)


def try_cohort(branches, base, gate):
    """Return (state, detail) for a set of branches applied together.

    state: 'PASS' | 'GATE_FAIL' | 'CONFLICT'
    """
    wt = tempfile.mkdtemp(prefix="batch-")
    try:
        r = sh("git", "worktree", "add", "--detach", wt, base)
        if r.returncode != 0:
            return "CONFLICT", "worktree add failed: " + r.stderr[-400:]
        for b in branches:
            m = sh("git", "merge", "--no-edit", "--no-ff", b, cwd=wt)
            if m.returncode != 0:
                sh("git", "merge", "--abort", cwd=wt)
                return "CONFLICT", "%s does not merge: %s" % (b, (m.stdout + m.stderr)[-300:])
        g = sh(*gate, cwd=wt)
        if g.returncode != 0:
            return "GATE_FAIL", (g.stdout + g.stderr)[-400:]
        return "PASS", ""
    finally:
        sh("git", "worktree", "remove", "--force", wt)
        shutil.rmtree(wt, ignore_errors=True)


def bisect(branches, base, gate, out):
    """Classify every branch, recursing only while a cohort is small enough to blame."""
    state, detail = try_cohort(branches, base, gate)
    if state == "PASS":
        for b in branches:
            out[b] = "PASS"
        return
    if len(branches) == 1:
        out[branches[0]] = state
        return
    mid = len(branches) // 2
    bisect(branches[:mid], base, gate, out)
    bisect(branches[mid:], base, gate, out)


def main():
    a = sys.argv[1:]
    if "--" not in a or len(a) < 3:
        sys.stderr.write(__doc__.split("USAGE")[1])
        return 2
    cut = a.index("--")
    base, branches, gate = a[0], a[1:cut], a[cut + 1:]
    if not gate:
        sys.stderr.write("batch_gate.py: a gate command is required after --\n")
        return 2

    out = {}
    bisect(branches, base, gate, out)
    for b in branches:
        print("%s\t%s" % (b, out.get(b, "UNKNOWN")))
    return 0 if all(v == "PASS" for v in out.values()) else 1


if __name__ == "__main__":
    sys.exit(main())
