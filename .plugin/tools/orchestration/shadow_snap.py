#!/usr/bin/env python3
"""shadow_snap.py — per-step file attribution at O(changed), with no object store.

WHAT IT IS FOR
--------------
A PostToolUse hook fires after every agent action. Between two consecutive firings,
whatever moved on disk is exactly what that action touched. Recording that gives a
per-step audit trail: which step wrote which file. `claim.py verify` can then check
that nothing moved outside the declared scopes.

WHY NOT THE SPEC'S `git add -A` SHADOW REPO
-------------------------------------------
Measured on this worktree (1153 tracked files, 207 MB tracked, 1904 files on disk):

    first pass (populates the object store): 4.8 s, 146 MB written into .git
    every later pass:                        0.007 s

Steady state is fine, but the first pass copies the whole tree, and this app has to
run on a 4 GB phone. Worse, `git add -A` is content-addressed: an agent that writes a
file and writes it back to identical bytes produces an empty diff, so a real action is
attributed to nothing. And the spec wrote its own `.shadow/steps.log` *inside* the
snapshotted worktree, so the tool reported itself as agent activity every step:

    step 1 attributed: ['.shadow/steps.log', 'a.txt']

This version fixes all three:

  * state lives OUTSIDE the worktree, under $TMPDIR (or ~/.cache), keyed by a hash of
    the repo path, so it can never appear in its own snapshot;
  * the key is (size, mtime_ns, inode), so a rewritten-to-identical file still shows,
    and an unchanged file is never read - no object store, no 146 MB;
  * a hard wall-clock budget and atomic state writes, so a slow first pass degrades to
    "reported incomplete" instead of being killed mid-write by the hook timeout.

MODE
    shadow_snap.py            take a snapshot, report what changed since the last one
    shadow_snap.py --reset    forget history and re-baseline
    shadow_snap.py --check    exit 3 if anything moved since the last snapshot

The hook contract: exit 0 always (a PostToolUse hook must not block the agent),
but it writes its verdict to the step log and to stderr so a failure is visible.
"""
import hashlib
import json
import os
import sys
import tempfile
import time

SKIP_DIRS = {".git", ".forge_work", ".forge_cache", ".claims", ".leases", ".shadow",
             "node_modules", "__pycache__", ".gradle", "build", "dist"}
BUDGET_S = float(os.environ.get("SHADOW_BUDGET_S", "4.0"))


def repo_root():
    d = os.environ.get("OPENHANDS_PROJECT_DIR") or os.getcwd()
    while d != "/":
        if os.path.isdir(os.path.join(d, ".git")):
            return d
        d = os.path.dirname(d)
    return os.environ.get("OPENHANDS_PROJECT_DIR") or os.getcwd()


def state_dir(root):
    """Outside the worktree by construction, so a snapshot can never contain itself."""
    base = os.environ.get("SHADOW_HOME") or os.path.join(
        os.environ.get("XDG_CACHE_HOME") or os.path.join(
            os.environ.get("TMPDIR", "/tmp"), "darkith-shadow"))
    h = hashlib.sha256(root.encode("utf-8")).hexdigest()[:16]
    d = os.path.join(base, h)
    os.makedirs(d, exist_ok=True)
    return d


def fingerprint(root, budget=BUDGET_S):
    """Map relpath -> (size, mtime_ns, inode). Never reads file contents."""
    out = {}
    t0 = time.time()
    for base, dirs, files in os.walk(root):
        dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
        for f in files:
            if time.time() - t0 > budget:
                return out, False          # degraded, and we say so
            p = os.path.join(base, f)
            try:
                st = os.stat(p, follow_symlinks=False)
            except OSError:
                continue
            # A LIST, not a tuple: the state round-trips through JSON, and JSON has
            # no tuple type. Comparing a freshly-read tuple against a JSON-decoded
            # list makes every file look changed forever (measured: --check reported
            # 2 changed immediately after a clean snapshot).
            out[os.path.relpath(p, root)] = [st.st_size, st.st_mtime_ns, st.st_ino]
    return out, True


def load(path):
    try:
        with open(path) as f:
            return json.load(f)
    except (OSError, ValueError):
        return None


def save(path, data):
    tmp = path + ".tmp.%d" % os.getpid()
    with open(tmp, "w") as f:
        json.dump(data, f)
        f.flush()
        os.fsync(f.fileno())
    os.replace(tmp, path)


def diff(old, new):
    changed = []
    for p, sig in new.items():
        if old.get(p) != sig:
            changed.append(p)
    removed = [p for p in old if p not in new]
    return sorted(changed), sorted(removed)


def main():
    root = repo_root()
    sd = state_dir(root)
    snap_path = os.path.join(sd, "snapshot.json")
    log_path = os.path.join(sd, "steps.jsonl")

    if "--reset" in sys.argv:
        for p in (snap_path, log_path):
            try:
                os.unlink(p)
            except OSError:
                pass
        print("shadow: reset at %s" % sd)
        return 0

    prev = load(snap_path)
    cur, complete = fingerprint(root)

    if prev is None:
        save(snap_path, cur)
        rec = {"step": 0, "at": time.time(), "changed": [], "removed": [],
               "complete": complete, "baseline": True, "files": len(cur)}
        with open(log_path, "a") as f:
            f.write(json.dumps(rec) + "\n")
        print(json.dumps(rec))
        return 0

    changed, removed = diff(prev, cur)

    if "--check" in sys.argv:
        if changed or removed:
            sys.stderr.write("shadow: %d changed, %d removed since the last snapshot\n"
                             % (len(changed), len(removed)))
            print(json.dumps({"changed": changed, "removed": removed}))
            return 3
        return 0

    n = 0
    if os.path.exists(log_path):
        with open(log_path) as f:
            n = sum(1 for _ in f)
    rec = {"step": n, "at": time.time(), "changed": changed, "removed": removed,
           "complete": complete, "files": len(cur)}
    save(snap_path, cur)
    with open(log_path, "a") as f:
        f.write(json.dumps(rec) + "\n")
    if not complete:
        sys.stderr.write("shadow: degraded - budget %.1fs exhausted, %d files seen\n"
                         % (BUDGET_S, len(cur)))
    print(json.dumps(rec))
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as e:                 # a PostToolUse hook must never block
        sys.stderr.write("shadow_snap internal error (non-blocking): %r\n" % (e,))
        sys.exit(0)
