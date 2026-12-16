#!/usr/bin/env python3
"""test_claim_gate.py — the Stop hook must block unevidenced PASS and allow honesty.

The gate exists because a PASS was shipped from a check that never looked. A gate that
cries wolf is just as bad - it gets disabled - so both directions are asserted here.
"""
import os, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
HOOK = os.path.join(ROOT, ".openhands", "hooks", "claim_gate.py")
fails = []


def case(name, text, want):
    env = dict(os.environ, CLAIM_GATE_TEXT=text, OPENHANDS_PROJECT_DIR=ROOT)
    r = subprocess.run([sys.executable, HOOK], capture_output=True, text=True, env=env,
                       input="")
    got = r.returncode
    ok = got == want
    print(("PASS  " if ok else "FAIL  ") + name + ("" if ok else "  [want %d got %d]" % (want, got)))
    if not ok:
        fails.append(name)


case("an unbacked PASS is blocked",
     "I delivered everything. All tests pass. The APK is complete and verified.", 2)
case("a backed claim is allowed",
     "Harness PASS: RESULT: 28/28 PASS. EVIDENCE: proof/hkb_harness.log", 0)
case("an honest disclaimer is allowed",
     "This is NOT complete. The push is BLOCKED and the device run is UNVERIFIED.", 0)
case("a sha256 receipt is allowed",
     "The APK is verified. sha256: 2f7d46903ca2e50c679fe721f1a858262d59a6c2bc17daff82f64147fce5fb43", 0)
case("an exit code receipt is allowed",
     "The build passed. exit code 0", 0)
case("a false PASS inside a proven report is still caught",
     "Suite green: RESULT: 24/24 PASS.\n\nEverything else is complete and verified.", 2)

# an empty payload must never block: a gate that wedges the tree gets removed
r = subprocess.run([sys.executable, HOOK], capture_output=True, text=True,
                   env=dict(os.environ, OPENHANDS_PROJECT_DIR=ROOT), input="{}")
ok = r.returncode == 0
print(("PASS  " if ok else "FAIL  ") + "an empty payload never blocks")
if not ok:
    fails.append("empty payload")

print()
if fails:
    print("CLAIM GATE: %d FAILED" % len(fails))
    sys.exit(1)
print("CLAIM GATE: ALL PASS")
