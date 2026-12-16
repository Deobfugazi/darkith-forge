#!/usr/bin/env python3
"""test_lease.py — prove the lease excludes, fences generations, and survives a crash.

A lease that is only described is a note. This runs the real apparatus against real
processes and asserts the outcomes, so the property is measured, not asserted.

Run: python3 tools/orchestration/test_lease.py
"""
import json
import os
import subprocess
import sys
import tempfile
import time

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
LEASE = os.path.join(ROOT, "tools", "orchestration", "lease.py")
PY = sys.executable
RES = "selftest-" + str(os.getpid())

fails = []


def ok(cond, name, extra=""):
    print(("PASS  " if cond else "FAIL  ") + name + (("  [" + extra + "]") if extra and not cond else ""))
    if not cond:
        fails.append(name)


def run(*args, **kw):
    return subprocess.run([PY, LEASE] + list(args), capture_output=True, text=True, **kw)


# ---- 1. a single acquire succeeds and records a generation -------------------
r = run("acquire", RES, "--ttl", "60", "--note", "test")
ok(r.returncode == 0, "first acquire succeeds", r.stderr)
gen1 = int(r.stdout.strip())

st = json.loads(run("status", RES).stdout)
ok(st["generation"] == gen1, "status reports the generation just issued", str(st))
ok(st["note"] == "test", "status carries the holder's note", str(st))

# ---- 2. a second acquire with no wait is DENIED while the first is held ------
# Hold the lock in a child that sleeps, so contention is real, not simulated.
holder = subprocess.Popen(
    [PY, "-c",
     "import fcntl,os,sys,time;"
     "fd=os.open(sys.argv[1],os.O_CREAT|os.O_RDWR,0o644);"
     "fcntl.flock(fd,fcntl.LOCK_EX);"
     "sys.stderr.write('held\\n');sys.stderr.flush();"
     "time.sleep(float(sys.argv[2]))",
     os.path.join(ROOT, ".leases", RES + ".lock"), "3"],
    stderr=subprocess.PIPE, text=True)
holder.stderr.readline()  # wait until it really holds the lock

r2 = run("acquire", RES, "--ttl", "60", "--wait", "0.3", "--note", "intruder")
ok(r2.returncode == 3, "second acquire is DENIED while held (exit 3)", "rc=%d %s" % (r2.returncode, r2.stderr))
ok("DENIED" in r2.stderr, "denial names the resource and holder", r2.stderr)

# ---- 3. waiting lets it through once the holder exits ------------------------
t0 = time.time()
r3 = run("acquire", RES, "--ttl", "60", "--wait", "8", "--note", "patient")
ok(r3.returncode == 0, "acquire succeeds after the holder exits", r3.stderr)
ok(time.time() - t0 < 8, "it did not burn the whole wait window", "%.1fs" % (time.time() - t0))
gen3 = int(r3.stdout.strip())
ok(gen3 == gen1 + 1, "generation is monotonic across holders", "%d -> %d" % (gen1, gen3))
holder.wait()

# ---- 4. a stale generation cannot release --------------------------------
r4 = run("release", RES, "--gen", str(gen1))
ok(r4.returncode == 4, "a superseded generation is refused on release (exit 4)", r4.stderr)
ok("STALE" in r4.stderr, "the refusal names the generation mismatch", r4.stderr)

# ---- 5. the true holder releases cleanly --------------------------------
r5 = run("release", RES, "--gen", str(gen3))
ok(r5.returncode == 0, "the current generation releases cleanly", r5.stderr)

# ---- 6. a crashed holder does not wedge the tree ------------------------
# The kernel drops an advisory lock when the process dies; assert we rely on that.
victim = subprocess.Popen(
    [PY, LEASE, "run", RES, "--ttl", "600", "--", PY, "-c", "import time;time.sleep(30)"],
    stderr=subprocess.PIPE, text=True)
time.sleep(1.2)
victim.kill()
victim.wait()
t0 = time.time()
r6 = run("acquire", RES, "--ttl", "60", "--wait", "5", "--note", "after-crash")
ok(r6.returncode == 0, "a killed holder releases its lease to the kernel", r6.stderr)
ok(time.time() - t0 < 5, "no stale timeout had to expire", "%.1fs" % (time.time() - t0))
run("release", RES, "--gen", str(int(r6.stdout.strip() or 0)))

# ---- 7. the ledger on disk is the witness ------------------------------
ledger = os.path.join(ROOT, "proof", "orchestration_ledger.jsonl")
recs = []
if os.path.exists(ledger):
    with open(ledger, encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line:
                continue
            try:
                rec = json.loads(line)
            except ValueError:
                continue
            if rec.get("resource") == RES:
                recs.append(rec)
events = [r["event"] for r in recs]
ok("acquire" in events and "deny" in events and "stale" in events and "release" in events,
   "the ledger records acquire, deny, stale and release",
   str(sorted(set(events))))

# ---- 8. run subcommand propagates the child's exit code -----------------
r8 = run("run", RES, "--", PY, "-c", "import sys;sys.exit(7)")
ok(r8.returncode == 7, "run propagates the child exit code", "rc=%d" % r8.returncode)

# ---- 9. REGRESSION: the lock must not live inside the tree it guards -----
# Measured bug: LEASE_DIR was .forge_work/leases and build.sh opens with
# `rm -rf "$WORK"`. The wipe deleted the lock file, so a second build created a
# fresh inode, locked that, and BOTH held the lease (gen 1 and gen 2 acquired).
import lease as _lease_mod  # noqa: E402
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
ok(not os.path.abspath(_lease_mod.LEASE_DIR).startswith(
       os.path.abspath(os.path.join(ROOT, ".forge_work"))),
   "LEASE_DIR is outside .forge_work (the wipe cannot delete the lock)",
   _lease_mod.LEASE_DIR)

# and prove the property directly: wipe the guarded dir while a lock is held.
guarded = os.path.join(ROOT, ".forge_work")
subprocess.run(["bash", "-c", "mkdir -p %s && touch %s/marker" % (guarded, guarded)])
h2 = subprocess.Popen(
    [PY, LEASE, "run", RES, "--ttl", "30", "--", PY, "-c", "import time;time.sleep(4)"],
    stderr=subprocess.PIPE, text=True)
time.sleep(1.0)
subprocess.run(["bash", "-c", "rm -rf %s" % guarded])   # what build.sh does
r9 = run("acquire", RES, "--ttl", "10", "--wait", "0.3")
ok(r9.returncode == 3, "a wipe of the guarded tree does not hand the lease to a second caller",
   "rc=%d %s" % (r9.returncode, r9.stderr))
h2.wait()

print()
if fails:
    print("LEASE: %d FAILED" % len(fails))
    for f in fails:
        print("   -", f)
    sys.exit(1)
print("LEASE: ALL PASS")

# ---- 10. REGRESSION: `run` must actually execute the wrapped command -----
# Measured bug: argparse.REMAINDER swallowed the run's own options, so the command
# became ["--ttl","5","--",...] and execvp failed with 127 while the lease still
# reported success. A lease that silently does not run the build is a no-op.
marker = os.path.join(ROOT, ".leases", "ran-%d.txt" % os.getpid())
r10 = run("run", RES, "--ttl", "20", "--", PY, "-c",
          "open(%r,'w').write('executed')" % marker)
ok(r10.returncode == 0, "run exits 0 when the child succeeds", r10.stderr)
ok(os.path.exists(marker) and open(marker).read() == "executed",
   "run really executed the wrapped command (not just acquired a lock)",
   "rc=%d stderr=%s" % (r10.returncode, r10.stderr.strip()[:120]))
if os.path.exists(marker):
    os.unlink(marker)
ok(not os.path.exists(os.path.join(ROOT, ".leases", RES + ".json")) or
   json.load(open(os.path.join(ROOT, ".leases", RES + ".json"))).get("pid") is None,
   "run released the lease when the child finished")
