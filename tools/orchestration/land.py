#!/usr/bin/env python3
"""land.py — serialised, test-gated, epoch-fenced landing.

Defects in the spec's version, fixed here:

  S8  it ran `git rebase` with check=False and ignored the result. A failed rebase left
      the scratch worktree on the ORIGINAL base, so the gate then validated a tree that
      was not the tree being landed — a green gate for the wrong bytes. Here a rebase
      conflict bounces with exit 3 before any gate runs.
  S9  it resolved HEAD *after* rebasing in a detached worktree and never proved that
      HEAD was the rebased commit. It now captures the rebased SHA explicitly and
      asserts the gate ran on that SHA.
  S10 the epoch was only compared before the CAS, so a target that moved between the
      gate and update-ref could still be overwritten. The CAS itself (expected-old) is
      what makes that safe, and its failure is reported as a bounce rather than a crash.

FIFO under flock: one landing in flight. Rebases in a throwaway worktree so the caller's
checkout is never touched. A conflict bounces with "your context is freshest" because
the author is the only one who still knows what the patch meant.

USAGE   land.py <branch> <target> -- <gate command...>

EXIT  0 landed (prints the new SHA) · 3 rebase conflict / gate red · 4 CAS or epoch lost
      2 usage
"""
import fcntl
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time

# The repo land.py operates on is the one it is RUN IN, not the one the script lives
# in. Resolving from __file__ meant that landing in any other checkout silently used
# this checkout's HEAD as the base and could not see the target branch - measured as
# "target 'staging' does not resolve" against a throwaway repo.
def _repo_root():
    try:
        r = subprocess.run(["git", "rev-parse", "--show-toplevel"],
                           capture_output=True, text=True, timeout=30)
        if r.returncode == 0 and r.stdout.strip():
            return r.stdout.strip()
    except (OSError, subprocess.SubprocessError):
        pass
    return os.getcwd()


ROOT = _repo_root()
STATE = os.path.join(ROOT, ".claims")
LOCK = os.path.join(STATE, "landing.lock")
EPOCH = os.path.join(STATE, "epoch.json")
LOG = os.path.join(STATE, "landing.log")


def sh(*a, cwd=None):
    return subprocess.run(a, cwd=cwd or ROOT, capture_output=True, text=True, timeout=1800)


def epoch():
    try:
        with open(EPOCH) as f:
            return int(json.load(f)["epoch"])
    except (OSError, ValueError, KeyError):
        return 0


def bump(e):
    os.makedirs(STATE, exist_ok=True)
    with open(EPOCH, "w") as f:
        json.dump({"epoch": e + 1, "at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())}, f)


def main():
    a = sys.argv[1:]
    if "--" not in a or len(a) < 3:
        sys.stderr.write(__doc__.split("USAGE")[1])
        return 2
    cut = a.index("--")
    branch, target, gate = a[0], a[1], a[cut + 1:]
    if not gate:
        sys.stderr.write("land.py: a gate command is required after --\n")
        return 2

    os.makedirs(STATE, exist_ok=True)
    fd = os.open(LOCK, os.O_CREAT | os.O_RDWR, 0o600)
    fcntl.flock(fd, fcntl.LOCK_EX)
    wt = None
    try:
        e0 = epoch()
        # git update-ref needs a FULLY QUALIFIED ref. A bare "staging" resolves for
        # rev-parse but update-ref fails 128 with "cannot lock ref", which was being
        # reported as a lost CAS. Qualify once, use everywhere.
        q = target if target.startswith("refs/") else (
            target if target in ("HEAD",) else "refs/heads/" + target)
        old = sh("git", "rev-parse", "--verify", q).stdout.strip()
        if not old:
            sys.stderr.write("land.py: target %r does not resolve\n" % target)
            return 2
        base = sh("git", "rev-parse", "HEAD").stdout.strip()

        wt = tempfile.mkdtemp(prefix="land-")
        r = sh("git", "worktree", "add", "--detach", wt, base)
        if r.returncode != 0:
            sys.stderr.write("land.py: worktree add failed\n%s\n" % r.stderr[-800:])
            return 3

        # S8: a failed rebase must not fall through to the gate on the wrong tree.
        r = sh("git", "rebase", branch, cwd=wt)
        if r.returncode != 0:
            sh("git", "rebase", "--abort", cwd=wt)
            sys.stderr.write("BOUNCE: rebase of %r onto %s conflicted. Your context is "
                             "freshest - resolve and re-propose.\n%s\n"
                             % (branch, base[:12], (r.stdout + r.stderr)[-1200:]))
            return 3

        # S9: pin the exact commit the gate is about to validate.
        new = sh("git", "rev-parse", "HEAD", cwd=wt).stdout.strip()
        if not new:
            sys.stderr.write("land.py: cannot resolve the rebased HEAD\n")
            return 3

        g = sh(*gate, cwd=wt)
        if g.returncode != 0:
            sys.stderr.write("BOUNCE: gate red on %s. Your context is freshest.\n%s\n"
                             % (new[:12], (g.stdout + g.stderr)[-2000:]))
            return 3

        if epoch() != e0:
            sys.stderr.write("BOUNCE: target moved during the gate; re-rebase.\n")
            return 4

        # The CAS is what actually makes a concurrent land safe.
        cas = sh("git", "update-ref", q, new, old)
        if cas.returncode != 0:
            sys.stderr.write("BOUNCE: %s moved (compare-and-swap lost).\n" % q)
            return 4

        bump(e0)
        os.makedirs(STATE, exist_ok=True)
        with open(LOG, "a") as f:
            f.write(json.dumps({"at": time.time(), "branch": branch, "target": q,
                                "old": old, "new": new, "epoch": e0 + 1}) + "\n")
        print(new)
        return 0
    finally:
        if wt:
            sh("git", "worktree", "remove", "--force", wt)
            shutil.rmtree(wt, ignore_errors=True)
        fcntl.flock(fd, fcntl.LOCK_UN)
        os.close(fd)


if __name__ == "__main__":
    sys.exit(main())
