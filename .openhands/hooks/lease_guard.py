#!/usr/bin/env python3
"""lease_guard.py — a PreToolUse hook that stops a command from breaking the lease.

WHY THIS EXISTS
---------------
The lease only protects the tree if nothing can delete or bypass it. Two ways it could
be defeated, both of which a determined agent (or a stray `rm -rf`) would find:

  1. Deleting the lock directory. `rm -rf .leases` hands every waiting caller a fresh
     inode and two builds run at once - exactly the 2026-12-16 collision.
  2. Running a second build directly with DARKITH_LEASE_HELD=1 already exported, which
     makes build.sh skip its own acquire.

A PreToolUse hook can refuse both before the command reaches a shell. It reads the
event JSON on stdin, inspects .tool_input.command, and blocks with exit 2.

This is a guard, not a jail: it refuses the specific patterns that break serialisation
and lets everything else through untouched. It fails OPEN on its own errors so a bug in
the guard cannot freeze the tree.
"""
import json
import os
import re
import sys
import time

ROOT = os.environ.get("OPENHANDS_PROJECT_DIR") or os.getcwd()
LEDGER = os.path.join(ROOT, "proof", "orchestration_ledger.jsonl")

BLOCKED = [
    # (compiled pattern, reason)
    (re.compile(r"rm\s+(-[a-zA-Z]*[rf][a-zA-Z]*\s+)+[^\s;|&]*(\.leases|\.forge_work/leases)"),
     "Deleting .leases removes the lock inode; a waiting build would then acquire a "
     "fresh one and run concurrently. Use `python3 tools/orchestration/lease.py "
     "release <resource>` instead."),
    (re.compile(r"DARKITH_LEASE_HELD\s*=\s*1"),
     "Setting DARKITH_LEASE_HELD makes build.sh skip its own exclusive acquire, so two "
     "builds can share .forge_work and corrupt each other. Let build.sh take the lease."),
]


def ledger(rec):
    try:
        os.makedirs(os.path.dirname(LEDGER), exist_ok=True)
        rec["at"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
        rec["hook"] = "lease_guard"
        with open(LEDGER, "a", encoding="utf-8") as f:
            f.write(json.dumps(rec, sort_keys=True) + "\n")
    except OSError:
        pass


def main():
    raw = sys.stdin.read() if not sys.stdin.isatty() else ""
    try:
        payload = json.loads(raw) if raw.strip() else {}
    except ValueError:
        return 0

    cmd = ""
    ti = payload.get("tool_input")
    if isinstance(ti, dict):
        cmd = ti.get("command") or ""
    if not cmd:
        return 0

    for pattern, reason in BLOCKED:
        if pattern.search(cmd):
            ledger({"event": "block", "command": cmd[:300], "reason": reason[:120]})
            print(json.dumps({
                "decision": "deny",
                "reason": "lease_guard: " + reason,
            }))
            return 2

    ledger({"event": "allow", "command": cmd[:160]})
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as e:
        sys.stderr.write("lease_guard internal error (failing open): %r\n" % (e,))
        sys.exit(0)
