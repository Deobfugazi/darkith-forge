#!/usr/bin/env python3
"""worktree.py — run a worker in its own git worktree, and PROVE it stayed there.

WHY THIS EXISTS
---------------
Spec §12 calls "worktree-isolated subagents" a feature but gives no mechanical check
that a worker actually used its worktree. A worker that writes to the main checkout
instead is undetectable, and on this project that is not hypothetical: two
conversations already shared one worktree and corrupted each other's build.

So isolation here is a *verified property*, not a convention:

  1. a fresh worktree is created off a named base;
  2. a fingerprint of the MAIN checkout is taken (size, mtime_ns, inode per file);
  3. the worker runs with cwd set to the worktree and WORKTREE_ROOT/DARKITH_MAIN
     exported, so a well-behaved worker can tell where it is;
  4. the main checkout is fingerprinted again;
  5. if anything moved, the run is reported as ESCAPED and the exit code is 5.

The worker's own diff is reported separately, so "what did it change" and "did it
escape" are two different answers and never get conflated.

USAGE
    worktree.py --base HEAD -- <command...>
    worktree.py --base origin/main --keep -- <command...>

EXIT   0 worker succeeded and stayed in its worktree
       5 worker ESCAPED (main checkout moved) - the worktree is kept for inspection
       else the worker's own exit code, or 3 if the worktree could not be created
"""
import hashlib
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time

SKIP_DIRS = {".git", ".forge_work", ".forge_cache", ".claims", ".leases", ".shadow",
             "node_modules", "__pycache__", ".gradle", "build", "dist"}


def sh(*a, cwd=None):
    return subprocess.run(a, cwd=cwd, capture_output=True, text=True, timeout=3600)


def main_repo():
    r = sh("git", "rev-parse", "--show-toplevel")
    if r.returncode != 0:
        return None
    return r.stdout.strip()


def fingerprint(root):
    out = {}
    for base, dirs, files in os.walk(root):
        dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
        for f in files:
            p = os.path.join(base, f)
            try:
                st = os.stat(p, follow_symlinks=False)
            except OSError:
                continue
            out[os.path.relpath(p, root)] = [st.st_size, st.st_mtime_ns, st.st_ino]
    return out


def moved(before, after):
    changed = [p for p, s in after.items() if before.get(p) != s]
    removed = [p for p in before if p not in after]
    return sorted(changed), sorted(removed)


def main():
    a = sys.argv[1:]
    if "--" not in a:
        sys.stderr.write("usage: worktree.py --base <ref> [--keep] -- <command...>\n")
        return 2
    cut = a.index("--")
    head, cmd = a[:cut], a[cut + 1:]
    if not cmd:
        sys.stderr.write("worktree.py: nothing to execute after --\n")
        return 2

    base, keep = "HEAD", False
    i = 0
    while i < len(head):
        if head[i] == "--base" and i + 1 < len(head):
            base = head[i + 1]; i += 2
        elif head[i] == "--keep":
            keep = True; i += 1
        else:
            i += 1

    main = main_repo()
    if not main:
        sys.stderr.write("worktree.py: not inside a git repository\n")
        return 3

    if sh("git", "rev-parse", "--verify", base, cwd=main).returncode != 0:
        sys.stderr.write("worktree.py: base %r does not resolve\n" % base)
        return 3

    wt = tempfile.mkdtemp(prefix="darkith-wt-")
    r = sh("git", "worktree", "add", "--detach", wt, base, cwd=main)
    if r.returncode != 0:
        sys.stderr.write("worktree.py: worktree add failed\n%s\n" % r.stderr[-600:])
        shutil.rmtree(wt, ignore_errors=True)
        return 3

    before = fingerprint(main)
    env = dict(os.environ)
    env.update({"WORKTREE_ROOT": wt, "DARKITH_MAIN": main,
                "DARKITH_ISOLATED": "1", "PWD": wt})

    try:
        proc = subprocess.run(cmd, cwd=wt, env=env)
        rc = proc.returncode
    except OSError as e:
        sys.stderr.write("worktree.py: cannot execute %r: %s\n" % (cmd[0], e))
        rc = 127

    after = fingerprint(main)
    changed, removed = moved(before, after)

    wt_diff = sh("git", "status", "--porcelain", cwd=wt).stdout.splitlines()

    report = {
        "at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "main": main, "worktree": wt, "base": base, "worker_exit": rc,
        "escaped": bool(changed or removed),
        "main_changed": changed[:50], "main_removed": removed[:50],
        "worktree_changes": len(wt_diff),
    }
    logdir = os.path.join(main, "proof")
    try:
        os.makedirs(logdir, exist_ok=True)
        with open(os.path.join(logdir, "worktree_runs.jsonl"), "a") as f:
            f.write(json.dumps(report, sort_keys=True) + "\n")
    except OSError:
        pass

    if report["escaped"]:
        sys.stderr.write(
            "ESCAPED: the worker modified the MAIN checkout (%d changed, %d removed).\n"
            "It was supposed to stay in %s. Worktree kept for inspection.\n"
            % (len(changed), len(removed), wt))
        for p in (changed[:10] + removed[:10]):
            sys.stderr.write("   %s\n" % p)
        print(json.dumps(report, sort_keys=True))
        return 5

    if not keep:
        sh("git", "worktree", "remove", "--force", wt, cwd=main)
        shutil.rmtree(wt, ignore_errors=True)
    print(json.dumps(report, sort_keys=True))
    return rc


if __name__ == "__main__":
    sys.exit(main())
