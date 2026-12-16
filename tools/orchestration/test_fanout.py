#!/usr/bin/env python3
"""test_fanout.py — bounded concurrency must not turn a hang or an error into a PASS."""
import json, os, subprocess, sys, tempfile, time

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
FAN = os.path.join(ROOT, "tools", "orchestration", "fanout.py")
PY = sys.executable
fails = []


def ok(c, n, x=""):
    print(("PASS  " if c else "FAIL  ") + n + (("  [" + str(x) + "]") if x and not c else ""))
    if not c:
        fails.append(n)


def jobs(lst):
    p = tempfile.mktemp(suffix=".json")
    json.dump(lst, open(p, "w"))
    return p


# 1. all green -> 0
r = subprocess.run([PY, FAN, "--jobs", jobs([{"name": "a", "command": "true"},
                                             {"name": "b", "command": "true"}]),
                    "--parallel", "2"], capture_output=True, text=True, timeout=120)
ok(r.returncode == 0, "1 all-green fanout exits 0", r.returncode)

# 2. a timeout is TIMEOUT, never PASS, and fails the run
r = subprocess.run([PY, FAN, "--jobs", jobs([{"name": "hang", "command": "sleep 20", "timeout": 1},
                                             {"name": "ok", "command": "true"}]),
                    "--parallel", "2"], capture_output=True, text=True, timeout=120)
ok(r.returncode == 1, "2a a timeout fails the run", r.returncode)
ok("TIMEOUT" in r.stdout, "2b the timeout is labelled TIMEOUT, not FAIL or PASS", r.stdout[-300:])
ok("hang" in r.stdout, "2c the hung job is named", r.stdout[-300:])

# 3. a non-zero exit is FAIL
r = subprocess.run([PY, FAN, "--jobs", jobs([{"name": "bad", "command": "exit 9"}]),
                    "--parallel", "1"], capture_output=True, text=True, timeout=120)
ok(r.returncode == 1 and "FAIL" in r.stdout, "3 a non-zero exit is FAIL", r.stdout[-200:])

# 4. reduce is deterministic: same job set -> same order, twice
j = jobs([{"name": "z", "command": "true"}, {"name": "a", "command": "true"},
          {"name": "m", "command": "true"}])
o1 = subprocess.run([PY, FAN, "--jobs", j, "--parallel", "3"],
                    capture_output=True, text=True, timeout=120).stdout
o2 = subprocess.run([PY, FAN, "--jobs", j, "--parallel", "3"],
                    capture_output=True, text=True, timeout=120).stdout
lines1 = [l.split()[1] for l in o1.splitlines() if l.strip().startswith(("PASS", "FAIL"))]
lines2 = [l.split()[1] for l in o2.splitlines() if l.strip().startswith(("PASS", "FAIL"))]
ok(lines1 == lines2 == ["a", "m", "z"], "4 the reduce order is deterministic", (lines1, lines2))

# 5. concurrency is actually bounded and actually parallel
t0 = time.time()
subprocess.run([PY, FAN, "--jobs", jobs([{"name": "s%d" % i, "command": "sleep 1"}
                                         for i in range(6)]), "--parallel", "6"],
               capture_output=True, timeout=120)
par = time.time() - t0
t0 = time.time()
subprocess.run([PY, FAN, "--jobs", jobs([{"name": "s%d" % i, "command": "sleep 1"}
                                         for i in range(6)]), "--parallel", "1"],
               capture_output=True, timeout=120)
ser = time.time() - t0
ok(par < ser * 0.6, "5 parallel is materially faster than serial",
   "parallel %.1fs vs serial %.1fs" % (par, ser))

# 6. results are written to disk, not only to the terminal
log = os.path.join(ROOT, "proof", "fanout.jsonl")
ok(os.path.exists(log), "6 fanout results are logged to disk", log)

print()
if fails:
    print("FANOUT HARNESS: %d FAILED" % len(fails))
    sys.exit(1)
print("FANOUT HARNESS: ALL PASS")
