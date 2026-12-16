#!/usr/bin/env python3
"""test_shadow_worktree.py — prove shadow_snap and worktree isolation, including the
case where the worker deliberately misbehaves.

A verifier that only ever sees good behaviour proves nothing. Test 6 hands
worktree.py a worker that writes to the MAIN checkout on purpose and asserts it is
caught with exit 5. If that test passes for the wrong reason (e.g. the fingerprint
never ran), tests 4 and 5 would fail, so the pair is mutually constraining.
"""
import json
import os
import subprocess
import sys
import tempfile
import time

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SHADOW = os.path.join(ROOT, "tools", "orchestration", "shadow_snap.py")
WT = os.path.join(ROOT, "tools", "orchestration", "worktree.py")
PY = sys.executable

fails = []


def ok(cond, name, extra=""):
    print(("PASS  " if cond else "FAIL  ") + name
          + (("  [" + str(extra) + "]") if extra and not cond else ""))
    if not cond:
        fails.append(name)


def snap(*a, cwd=None, env=None):
    e = dict(os.environ)
    if env:
        e.update(env)
    return subprocess.run([PY, SHADOW] + list(a), capture_output=True, text=True,
                          cwd=cwd or ROOT, env=e)


# ══════════════════════════════════════════════════════════════════════════════
# shadow_snap
# ══════════════════════════════════════════════════════════════════════════════

home = tempfile.mkdtemp(prefix="shadowhome-")
repo = tempfile.mkdtemp(prefix="shadowrepo-")
try:
    subprocess.run(["git", "init", "-q", repo], capture_output=True)
    open(os.path.join(repo, "a.txt"), "w").write("one\n")
    open(os.path.join(repo, "b.txt"), "w").write("bee\n")
    env = {"SHADOW_HOME": home, "OPENHANDS_PROJECT_DIR": repo}

    # 1. baseline
    r = snap("--reset", cwd=repo, env=env)
    r = snap(cwd=repo, env=env)
    rec = json.loads(r.stdout)
    ok(rec.get("baseline") is True, "1a the first snapshot is a baseline", r.stdout)
    ok(rec.get("changed") == [], "1b a baseline attributes nothing", rec)

    # 2. one edit is attributed, and only that edit
    time.sleep(0.01)
    open(os.path.join(repo, "a.txt"), "w").write("two\n")
    r = snap(cwd=repo, env=env)
    rec = json.loads(r.stdout)
    ok(rec["changed"] == ["a.txt"], "2a exactly the edited file is attributed", rec["changed"])

    # 3. T1: the shadow's own state never appears in its own attribution
    ok(all(not c.startswith(".shadow") for c in rec["changed"]),
       "3  the shadow does not attribute its own log (spec T1)", rec["changed"])
    sd = None
    for base, dirs, files in os.walk(home):
        if "steps.jsonl" in files:
            sd = base
    ok(sd is not None and not os.path.abspath(sd).startswith(os.path.abspath(repo)),
       "3b shadow state lives OUTSIDE the worktree", sd)

    # 4. T3: writing a file back to IDENTICAL bytes is still attributed.
    #    git add -A would report nothing here; (size, mtime_ns, inode) does not.
    time.sleep(0.01)
    open(os.path.join(repo, "b.txt"), "w").write("bee\n")   # same content
    r = snap(cwd=repo, env=env)
    rec = json.loads(r.stdout)
    ok("b.txt" in rec["changed"],
       "4  a rewrite to identical bytes is still attributed (spec T3)", rec["changed"])

    # 5. --check exits 3 when something moved, 0 when nothing did
    r = snap("--check", cwd=repo, env=env)
    ok(r.returncode == 0, "5a --check is clean immediately after a snapshot", r.stderr)
    time.sleep(0.01)
    open(os.path.join(repo, "c.txt"), "w").write("new\n")
    r = snap("--check", cwd=repo, env=env)
    ok(r.returncode == 3, "5b --check exits 3 when a file appeared", r.stderr)

    # 6. deletion is reported separately from change
    snap(cwd=repo, env=env)
    os.unlink(os.path.join(repo, "c.txt"))
    r = snap(cwd=repo, env=env)
    rec = json.loads(r.stdout)
    ok("c.txt" in rec["removed"], "6  a deletion is reported in 'removed'", rec)

    # 7. a hook must never block: internal error still exits 0
    r = subprocess.run([PY, SHADOW], capture_output=True, text=True,
                       cwd=repo, env=dict(os.environ, SHADOW_HOME="/proc/nonexistent",
                                          OPENHANDS_PROJECT_DIR=repo))
    ok(r.returncode == 0, "7  a shadow error never blocks the agent (exit 0)", r.returncode)

    # 8. cost: steady-state is O(changed), not O(tree)
    t0 = time.time()
    snap(cwd=repo, env=env)
    dt = time.time() - t0
    ok(dt < 2.0, "8  a steady-state snapshot is well under the 4s budget", "%.2fs" % dt)
finally:
    import shutil
    shutil.rmtree(home, ignore_errors=True)
    shutil.rmtree(repo, ignore_errors=True)


# ══════════════════════════════════════════════════════════════════════════════
# worktree isolation
# ══════════════════════════════════════════════════════════════════════════════

main = tempfile.mkdtemp(prefix="wtmain-")


def g(*a):
    return subprocess.run(["git"] + list(a), cwd=main, capture_output=True, text=True)


try:
    g("init", "-q", "-b", "main")
    open(os.path.join(main, "keep.txt"), "w").write("k\n")
    g("add", "keep.txt")
    g("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "-m", "root")

    # 9. a well-behaved worker stays in its worktree
    r = subprocess.run(
        [PY, WT, "--base", "HEAD", "--", PY, "-c",
         "import os,sys;"
         "p=os.path.join(os.environ['WORKTREE_ROOT'],'made.txt');"
         "open(p,'w').write('x');"
         "print('WT=',os.environ['WORKTREE_ROOT'])"],
        capture_output=True, text=True, cwd=main, timeout=300)
    ok(r.returncode == 0, "9a a well-behaved worker succeeds", (r.stderr or "")[-200:])
    rep = json.loads(r.stdout.strip().splitlines()[-1]) if r.stdout.strip() else {}
    ok(rep.get("escaped") is False, "9b the worker is reported as not escaped", rep)
    ok(not os.path.exists(os.path.join(main, "made.txt")),
       "9c the worker's file is NOT in the main checkout")

    # 10. a worker that DELIBERATELY writes to the main checkout is caught
    r = subprocess.run(
        [PY, WT, "--base", "HEAD", "--", PY, "-c",
         "import os;"
         "open(os.path.join(os.environ['DARKITH_MAIN'],'ESCAPED.txt'),'w').write('bad');"],
        capture_output=True, text=True, cwd=main, timeout=300)
    ok(r.returncode == 5, "10a an escaping worker is caught with exit 5",
       "rc=%d %s" % (r.returncode, (r.stderr or "")[-200:]))
    ok("ESCAPED" in (r.stderr or ""), "10b the escape is named on stderr", r.stderr)
    ok(os.path.exists(os.path.join(main, "ESCAPED.txt")),
       "10c the escape really happened (so 10a is not passing vacuously)")
    os.unlink(os.path.join(main, "ESCAPED.txt"))

    # 11. the run is recorded on disk, not just on the terminal
    logp = os.path.join(main, "proof", "worktree_runs.jsonl")
    ok(os.path.exists(logp), "11a worktree runs are logged to disk", logp)
    if os.path.exists(logp):
        recs = [json.loads(l) for l in open(logp) if l.strip()]
        ok(any(x.get("escaped") is True for x in recs),
           "11b the escape is recorded in the log", len(recs))

    # 12. a bad base fails cleanly instead of doing something surprising
    r = subprocess.run([PY, WT, "--base", "no-such-ref", "--", PY, "-c", "pass"],
                       capture_output=True, text=True, cwd=main, timeout=300)
    ok(r.returncode == 3, "12 an unresolvable base fails with exit 3", r.returncode)
finally:
    import shutil
    subprocess.run(["git", "worktree", "prune"], cwd=main, capture_output=True)
    shutil.rmtree(main, ignore_errors=True)

print()
if fails:
    print("SHADOW+WORKTREE: %d FAILED" % len(fails))
    for f in fails:
        print("   -", f)
    sys.exit(1)
print("SHADOW+WORKTREE: ALL PASS")
