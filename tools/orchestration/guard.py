#!/usr/bin/env python3
"""guard.py — one PreToolUse guard, every harness, exit-2 contract.

OpenHands, Claude Code and the rest share the same wire contract: event JSON on stdin,
exit 0 = allow, exit 2 = block (stderr is the reason shown to the agent), any other
non-zero = a non-blocking error. So this is written once and registered in
`.openhands/hooks.json` and `.claude/settings.json` alike.

WHAT IT REFUSES, AND WHY THE PATTERNS ARE NARROW
------------------------------------------------
A guard that cries wolf gets disabled within a day, and a disabled guard protects
nothing. The spec's version blocked `\\bzip\\b` and `\\bgit\\s+stash\\b` anywhere in a
command, which refuses `grep zip build.sh`, `git stash list`, and `python3 -m zipfile`
- all legitimate. Each pattern here is anchored to the invocation that actually
destroys something, and every false-block case is asserted in test_kernel.py.

Writes are checked against the live claim index using claim.py's own `_covers()`, so
the function that authorises and the function that denies are the same function. The
spec used `realpath(path).startswith(realpath(scope))`, which cannot match a glob
scope: `realpath("src/**")` is a literal path ending in `**`.

FAIL-OPEN, LOUDLY. An internal error exits 0 and says so on stderr and in the ledger.
A guard bug must not freeze the tree; a silent guard bug is worse than none.
"""
import json
import os
import re
import sys
import time

ROOT = os.environ.get("OPENHANDS_PROJECT_DIR") or os.getcwd()
LEDGER = os.path.join(ROOT, "proof", "orchestration_ledger.jsonl")

# (pattern, reason). Anchored to the destructive invocation, not the bare word.
BLOCK = [
    (re.compile(r"(?:^|[;&|(]\s*|\bexec\s+)(?:\./)?gradlew?\b"),
     "SPI-1: Gradle is forbidden. The NT IX raw chain only "
     "(aapt2 -> kotlinc -> d8 -> zip -> zipalign -> apksigner)."),
    (re.compile(r"\bgit\s+add\s+(?:-A\b|--all\b|-a\b)"),
     "a whole-tree add sweeps a neighbouring agent's edits into your commit. "
     "Stage explicit paths: git add <path>..."),
    (re.compile(r"\bgit\s+commit\s+[^;&|]*-a\b"),
     "a whole-tree commit sweeps files you never reviewed. "
     "Stage explicit paths and commit without -a."),
    (re.compile(r"\bgit\s+reset\s+--hard\b"),
     "git reset --hard discards another agent's uncommitted work irrecoverably."),
    (re.compile(r"\bgit\s+checkout\s+--\s+\."),
     "git checkout -- . discards every unstaged edit in the tree, including a neighbour's."),
    (re.compile(r"\bgit\s+stash\s+(?:drop|clear)\b"),
     "git stash drop/clear destroys stashed work you may not have created."),
    (re.compile(r"(?:^|[;&|(]\s*|\bexec\s+)unzip\b"),
     "unzip does not exist on the target (Termux). Use python3 -c 'import zipfile' "
     "or the shipped zipalign.py."),
    (re.compile(r"rm\s+(-[a-zA-Z]*[rf][a-zA-Z]*\s+)+[^\s;|&]*(?:\.leases|\.claims)\b"),
     "deleting .leases/.claims removes the lock inode; a waiting build then acquires a "
     "fresh one and runs concurrently. Use claim.py release <resource> <gen>."),
    (re.compile(r"DARKITH_LEASE_HELD\s*=\s*1"),
     "setting DARKITH_LEASE_HELD makes build.sh skip its own exclusive acquire, so two "
     "builds can share .forge_work and corrupt each other."),
]


def ledger(rec):
    try:
        os.makedirs(os.path.dirname(LEDGER), exist_ok=True)
        rec = dict(rec)
        rec["at"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
        rec["hook"] = "guard.py"
        with open(LEDGER, "a") as f:
            f.write(json.dumps(rec, sort_keys=True) + "\n")
    except OSError:
        pass


def _claim_module():
    """Import claim.py by path so the guard and the kernel share one matcher."""
    import importlib.util
    p = os.path.join(ROOT, "tools", "orchestration", "claim.py")
    if not os.path.isfile(p):
        return None
    spec = importlib.util.spec_from_file_location("_darkith_claim", p)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def _covered(path):
    mod = _claim_module()
    if mod is None:
        return None                      # no kernel on disk: cannot judge
    d = mod._read()
    now = time.time()
    for lease in mod._live(d.get("leases", []), now):
        for s in lease.get("scopes", []):
            if mod._covers(s, path):
                return lease
    return False


def main():
    raw = sys.stdin.read() if not sys.stdin.isatty() else ""
    try:
        payload = json.loads(raw) if raw.strip() else {}
    except ValueError:
        return 0

    tool = payload.get("tool_name") or ""
    inp = payload.get("tool_input") or {}
    if not isinstance(inp, dict):
        return 0
    cmd = inp.get("command") or inp.get("cmd") or ""
    path = inp.get("path") or inp.get("file_path") or ""

    if cmd:
        for pat, why in BLOCK:
            if pat.search(cmd):
                ledger({"event": "block", "command": cmd[:300], "reason": why[:120]})
                sys.stderr.write("guard: %s\n" % why)
                return 2
        ledger({"event": "allow", "command": cmd[:160]})
        return 0

    if path and tool in ("file_editor", "edit", "write", "str_replace_editor"):
        # Only enforce when a claim index exists: an unclaimed tree is the default
        # state, and blocking every edit before anyone has claimed anything would make
        # the guard unusable on first contact.
        if os.path.exists(os.path.join(ROOT, ".claims", "index.json")):
            hit = _covered(path)
            if hit is False:
                sys.stderr.write(
                    "guard: no live claim covers %s\n"
                    "next: python3 tools/orchestration/claim.py acquire <id> %s --why '...'\n"
                    % (path, path))
                ledger({"event": "block", "path": path, "reason": "unclaimed-write"})
                return 2
    ledger({"event": "allow", "path": path[:160]})
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as e:
        sys.stderr.write("guard internal error (failing open): %r\n" % (e,))
        ledger({"event": "error", "error": repr(e)})
        sys.exit(0)
