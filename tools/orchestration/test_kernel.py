#!/usr/bin/env python3
"""test_kernel.py — the kernel proves itself, or this exits non-zero.

Part 1 asserts the ten properties the spec asked for.
Part 2 asserts that every defect found in the spec stays fixed (S1-S10,
see proof/SPEC_DEFECTS_FOUND.md). A defect with no assertion comes back.

Nothing here is mocked. Real processes, real SIGKILL, real git, real files.
"""
import importlib.util
import json
import os
import shutil
import signal
import subprocess
import sys
import tempfile
import time

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
CLAIM = os.path.join(ROOT, "tools", "orchestration", "claim.py")
GUARD = os.path.join(ROOT, "tools", "orchestration", "guard.py")
RECEIPT = os.path.join(ROOT, "tools", "orchestration", "receipt.py")
WOMBAT = os.path.join(ROOT, "tools", "orchestration", "wombat")
PY = sys.executable

fails = []


def ok(cond, name, extra=""):
    print(("PASS  " if cond else "FAIL  ") + name
          + (("  [" + str(extra) + "]") if extra and not cond else ""))
    if not cond:
        fails.append(name)


def claim(*a, env=None):
    e = dict(os.environ)
    if env:
        e.update(env)
    return subprocess.run([PY, CLAIM] + [str(x) for x in a],
                          capture_output=True, text=True, cwd=ROOT, env=e)


def guard(payload):
    return subprocess.run([PY, GUARD], input=json.dumps(payload),
                          capture_output=True, text=True, cwd=ROOT,
                          env=dict(os.environ, OPENHANDS_PROJECT_DIR=ROOT))


def _claim_mod():
    spec = importlib.util.spec_from_file_location("_c", CLAIM)
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


RES = "kernel-%d" % os.getpid()

# ══════════════════════════════════════════════════════════════════════════════
# PART 1 — the ten properties the spec asked for
# ══════════════════════════════════════════════════════════════════════════════

# 1. overlapping scopes are refused, holder named
r = claim("acquire", RES + "-A", "src/**", "--why", "first")
ok(r.returncode == 0, "1a acquire on src/** succeeds", r.stderr)
r = claim("acquire", RES + "-B", "src/app.py", "--why", "second")
ok(r.returncode == 3, "1b a glob-overlapping acquire is DENIED (exit 3)", r.stderr)
ok("DENIED" in r.stderr and "holds" in r.stderr, "1c the denial names the holder and scope", r.stderr)
_st = json.loads(claim("status").stdout)
_a = next((l["generation"] for l in _st["leases"] if l["resource"] == RES + "-A"), None)
if _a:
    claim("release", RES + "-A", _a)

# 2. concurrent acquires: exactly one wins
procs = [subprocess.Popen([PY, CLAIM, "acquire", RES + "-C", "docs/race.md",
                           "--why", "racer %d" % i],
                          stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, cwd=ROOT)
         for i in range(16)]
rcs = [p.wait() for p in procs]
wins = rcs.count(0)
ok(wins == 1, "2 sixteen concurrent acquires on one path -> exactly one wins",
   "wins=%d rcs=%s" % (wins, sorted(set(rcs))))
st = json.loads(claim("status").stdout)
winner = next((l for l in st["leases"] if l["resource"] == RES + "-C"), None)
if winner:
    claim("release", RES + "-C", winner["generation"])

# 3. SIGKILL a holder -> next acquire succeeds without waiting for the TTL
holder = subprocess.Popen(
    [PY, CLAIM, "run", RES + "-D", "docs/kill.md", "--ttl", "600", "--why", "victim",
     "--", PY, "-c", "import time;time.sleep(60)"],
    stderr=subprocess.PIPE, text=True, cwd=ROOT)
time.sleep(1.5)
holder.send_signal(signal.SIGKILL)
holder.wait()
t0 = time.time()
r = claim("acquire", RES + "-E", "docs/kill.md", "--why", "survivor")
ok(r.returncode == 0, "3a a killed holder frees its claim at once", r.stderr)
ok(time.time() - t0 < 5, "3b no TTL had to expire", "%.1fs" % (time.time() - t0))
st = json.loads(claim("status").stdout)
w = next((l for l in st["leases"] if l["resource"] == RES + "-E"), None)
if w:
    claim("release", RES + "-E", w["generation"])

# 4. wiping the guarded tree does not hand the claim to a second caller
guarded = os.path.join(ROOT, ".forge_work")
os.makedirs(guarded, exist_ok=True)
h2 = subprocess.Popen(
    [PY, CLAIM, "run", RES + "-F", "docs/wipe.md", "--ttl", "60", "--why", "holder",
     "--", PY, "-c", "import time;time.sleep(5)"],
    stderr=subprocess.PIPE, text=True, cwd=ROOT)
time.sleep(1.5)
subprocess.run(["bash", "-c", "rm -rf %s" % guarded])
r = claim("acquire", RES + "-G", "docs/wipe.md", "--why", "intruder")
ok(r.returncode == 3, "4 wiping .forge_work does not free a held claim", r.stderr)
h2.wait()

# 5. wombat refuses whole-tree staging
r = subprocess.run([WOMBAT, "add", "-A"], capture_output=True, text=True, cwd=ROOT)
ok(r.returncode == 2, "5a wombat add -A is refused (exit 2)", r.stderr)
r = subprocess.run([WOMBAT, "commit", "-a", "-m", "x"], capture_output=True, text=True, cwd=ROOT)
ok(r.returncode == 2, "5b wombat commit -a is refused (exit 2)", r.stderr)

# 6. guard refuses gradle
r = guard({"tool_name": "terminal", "tool_input": {"command": "gradle assemble"}})
ok(r.returncode == 2, "6a guard refuses gradle (exit 2)", r.stderr)
ok("SPI-1" in r.stderr, "6b the refusal cites SPI-1", r.stderr)

# 7. guard refuses deleting the lock directory
r = guard({"tool_name": "terminal", "tool_input": {"command": "rm -rf .leases"}})
ok(r.returncode == 2, "7 guard refuses rm -rf .leases (exit 2)", r.stderr)

# 8. receipt refuses self-certification
r = subprocess.run([PY, RECEIPT, "--gate", "true"], capture_output=True, text=True,
                   cwd=ROOT, env=dict(os.environ, CLAIM_OWNER="alice", VERIFIER="alice"))
ok(r.returncode == 6, "8a receipt refuses author == verifier (exit 6)", r.stderr)
r = subprocess.run([PY, RECEIPT, "--gate", "true"], capture_output=True, text=True,
                   cwd=ROOT, env=dict(os.environ, CLAIM_OWNER="", VERIFIER="bob"))
ok(r.returncode == 6, "8b receipt refuses an empty author (exit 6)", r.stderr)

# 9. receipt refuses a red gate
r = subprocess.run([PY, RECEIPT, "--gate", "exit 9"], capture_output=True, text=True,
                   cwd=ROOT, env=dict(os.environ, CLAIM_OWNER="alice", VERIFIER="bob"))
ok(r.returncode == 5, "9a receipt refuses to write for a red gate (exit 5)", r.stderr)
r = subprocess.run([PY, RECEIPT, "--gate", "true"], capture_output=True, text=True,
                   cwd=ROOT, env=dict(os.environ, CLAIM_OWNER="alice", VERIFIER="bob"))
ok(r.returncode == 0, "9b receipt writes for a green gate", r.stderr)
if r.returncode == 0 and r.stdout.strip():
    rec = json.load(open(r.stdout.strip()))
    ok(rec["gate_exit"] == 0 and rec["author"] != rec["verifier"],
       "9c the receipt records the real gate exit and a distinct verifier", rec)

# 10. verify fences a superseded generation
r = claim("acquire", RES + "-H", "docs/fence.md", "--why", "gen owner")
gen = int(r.stdout.strip() or 0)
claim("release", RES + "-H", gen)
r = claim("acquire", RES + "-H", "docs/fence.md", "--why", "newer")
gen2 = int(r.stdout.strip() or 0)
r = claim("verify", RES + "-H", gen)
ok(r.returncode == 4, "10 an older generation is FENCED (exit 4)", r.stderr)
r = claim("verify", RES + "-H", gen2)
ok(r.returncode == 0, "10b the current generation verifies", r.stderr)
claim("release", RES + "-H", gen2)

# ══════════════════════════════════════════════════════════════════════════════
# PART 2 — regressions for every spec defect found (proof/SPEC_DEFECTS_FOUND.md)
# ══════════════════════════════════════════════════════════════════════════════

# S1: the spec's filter dropped same-resource holders, so a second acquire of the
# SAME resource always succeeded. Mutual exclusion was imaginary.
r1 = claim("acquire", RES + "-S1", "docs/s1.md", "--ttl", "60", "--why", "first")
r2 = claim("acquire", RES + "-S1", "docs/s1.md", "--ttl", "60", "--why", "second")
ok(r1.returncode == 0, "S1a first acquire of a resource succeeds", r1.stderr)
ok(r2.returncode == 3, "S1b a second acquire of the SAME resource is DENIED (the spec allowed it)",
   "rc=%d %s" % (r2.returncode, r2.stderr))
st = json.loads(claim("status").stdout)
s1 = next((l for l in st["leases"] if l["resource"] == RES + "-S1"), None)
if s1:
    claim("release", RES + "-S1", s1["generation"])

# S2: the spec's build.sh shape passed "." as the wrapped command and exec'd a
# directory. It must be reported as a failure, not swallowed.
r = claim("run", RES + "-S2", "--", ".", "x")
ok(r.returncode == 127, "S2 running a directory is reported as 127, not success",
   "rc=%d %s" % (r.returncode, r.stderr))
st = json.loads(claim("status").stdout)
if any(l["resource"] == RES + "-S2" for l in st["leases"]):
    ok(False, "S2b a failed run leaves no dangling claim")
else:
    ok(True, "S2b a failed run leaves no dangling claim")

# S3: the spec hardcoded gate_exit 0 without running a gate.
r = subprocess.run([PY, RECEIPT, "--gate", "exit 3"], capture_output=True, text=True,
                   cwd=ROOT, env=dict(os.environ, CLAIM_OWNER="a", VERIFIER="b"))
ok(r.returncode == 5, "S3 a red gate produces NO receipt (the spec wrote gate_exit 0 anyway)",
   r.stderr)

# S4: the spec used `assert`, which python -O deletes.
r = subprocess.run([PY, "-O", RECEIPT, "--gate", "true"], capture_output=True, text=True,
                   cwd=ROOT, env=dict(os.environ, CLAIM_OWNER="same", VERIFIER="same"))
ok(r.returncode == 6, "S4 self-certification is refused even under python -O",
   "rc=%d %s" % (r.returncode, r.stderr))

# S5: glob.fnmatch is an undocumented side effect; claim.py must import fnmatch.
src = open(CLAIM, encoding="utf-8").read()
ok("\nimport fnmatch" in src, "S5 claim.py imports fnmatch explicitly")

# S6: the spec's over-broad patterns false-blocked legitimate commands.
for cmd, want in [
    ("grep -n zip build.sh", 0),
    ("git stash list", 0),
    ("python3 -m zipfile -l x.zip", 0),
    ("git log --oneline -5", 0),
    ("bash build.sh . Darkith com.darkith.transliaison", 0),
    ("unzip -l app.apk", 2),
    ("gradle assemble", 2),
    ("git add -A", 2),
    ("git reset --hard HEAD~3", 2),
    ("rm -rf .claims", 2),
]:
    r = guard({"tool_name": "terminal", "tool_input": {"command": cmd}})
    ok(r.returncode == want,
       "S6 guard on %r -> %d" % (cmd, want),
       "rc=%d stderr=%s" % (r.returncode, r.stderr.strip()[:120]))

# S7: a glob scope must authorise a file beneath it. The spec's startswith() on
# realpath("src/**") could never match src/app.py.
m = _claim_mod()
ok(m._covers("src/**", "src/app.py") is True,
   "S7a a glob scope authorises a file beneath it")
ok(m._covers("src/**", "other/app.py") is False,
   "S7b a glob scope does not authorise an unrelated path")
ok(m._covers("app/src/main/assets", "app/src/main/assets/x.html") is True,
   "S7c a directory scope authorises a file beneath it")

# S8/S9: land.py must not gate the pre-rebase tree, and must pin the rebased SHA.
# Behavioural: build a throwaway repo whose branch conflicts, and prove land.py
# bounces (exit 3) WITHOUT running the gate on the pre-rebase tree.
_tmp = tempfile.mkdtemp(prefix="land-test-")
try:
    def g(*a, cwd=_tmp):
        return subprocess.run(["git"] + list(a), cwd=cwd, capture_output=True, text=True)
    g("init", "-q", "-b", "main")
    g("config", "user.name", "t")
    g("config", "user.email", "t@t")
    g("commit", "-q", "--allow-empty", "-m", "root")
    open(os.path.join(_tmp, "f.txt"), "w").write("base\n")
    g("add", "f.txt"); g("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "-m", "base")
    g("checkout", "-q", "-b", "side")
    open(os.path.join(_tmp, "f.txt"), "w").write("side\n")
    g("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qam", "side")
    g("checkout", "-q", "main")
    open(os.path.join(_tmp, "f.txt"), "w").write("main\n")
    g("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qam", "main-moves")
    # land.py resolves ROOT from its own location, so drive it with a gate that would
    # record having run. If the gate runs at all on a conflict, the bug is back.
    sentinel = os.path.join(_tmp, "GATE_RAN")
    r = subprocess.run([PY, os.path.join(ROOT, "tools", "orchestration", "land.py"),
                        "side", "main", "--", "bash", "-c", "touch %s" % sentinel],
                       capture_output=True, text=True, cwd=_tmp, timeout=180)
    bounced = r.returncode == 3
    gate_ran = os.path.exists(sentinel)
    ok(bounced and not gate_ran,
       "S8 land.py bounces on a rebase conflict WITHOUT gating the pre-rebase tree",
       "rc=%d gate_ran=%s %s" % (r.returncode, gate_ran, (r.stderr or "")[-200:]))
finally:
    shutil.rmtree(_tmp, ignore_errors=True)
# Behavioural: a CLEAN rebase must land and the printed SHA must be the rebased
# commit that the gate validated - not the pre-rebase base.
_tmp2 = tempfile.mkdtemp(prefix="land-ok-")
try:
    def g2(*a):
        return subprocess.run(["git"] + list(a), cwd=_tmp2, capture_output=True, text=True)
    g2("init", "-q", "-b", "main")
    # land.py runs `git rebase` internally; a throwaway repo has no identity and the
    # rebase aborts with "unable to auto-detect email address". Pin it in the repo so
    # the test measures land.py, not the ambient environment.
    g2("config", "user.name", "t")
    g2("config", "user.email", "t@t")
    open(os.path.join(_tmp2, "a.txt"), "w").write("a\n")
    g2("add", "a.txt")
    g2("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "-m", "root")
    g2("checkout", "-q", "-b", "feat")
    open(os.path.join(_tmp2, "b.txt"), "w").write("b\n")
    g2("add", "b.txt")
    g2("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "-m", "feat")
    g2("checkout", "-q", "main")
    open(os.path.join(_tmp2, "c.txt"), "w").write("c\n")
    g2("add", "c.txt")
    g2("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "-m", "main-moves")
    g2("branch", "staging", "HEAD")
    r = subprocess.run([PY, os.path.join(ROOT, "tools", "orchestration", "land.py"),
                        "feat", "staging", "--", "true"],
                       capture_output=True, text=True, cwd=_tmp2, timeout=180)
    new_sha = (r.stdout or "").strip().splitlines()[-1] if r.stdout.strip() else ""
    landed = subprocess.run(["git", "rev-parse", "staging"], cwd=_tmp2,
                            capture_output=True, text=True).stdout.strip()
    has_b = subprocess.run(["git", "cat-file", "-e", "staging:b.txt"], cwd=_tmp2,
                           capture_output=True).returncode == 0
    ok(r.returncode == 0 and new_sha == landed and has_b,
       "S9 land.py lands the rebased commit and prints the SHA it validated",
       "rc=%d printed=%r landed=%r has_b=%s %s"
       % (r.returncode, new_sha[:12], landed[:12], has_b, (r.stderr or "")[-200:]))
finally:
    shutil.rmtree(_tmp2, ignore_errors=True)

# S10: batch_gate must distinguish a merge conflict from a gate failure.
bsrc = open(os.path.join(ROOT, "tools", "orchestration", "batch_gate.py"), encoding="utf-8").read()
ok("CONFLICT" in bsrc and "GATE_FAIL" in bsrc,
   "S10 batch_gate distinguishes CONFLICT from GATE_FAIL")

print()
if fails:
    print("KERNEL: %d FAILED" % len(fails))
    for f in fails:
        print("   -", f)
    sys.exit(1)
print("KERNEL: ALL PASS")
