#!/usr/bin/env python3
"""Evidence word: a claim may be asserted only if every bit it REQUIRES is PROVEN.
    allowed(claim, proof)  <=>  required[claim] & ~proof == 0
A "started" line, a terminal UI, a green banner each set at most SOURCE; none can set a RAN bit.
Ledger: tools/evidence_ledger.json  {subject: {"proof": ["SOURCE", ...]}}. Exit 1 if any subject is
CLAIMED (in "claims") beyond its proof. Self-test: python3 tools/evidence_word.py --selftest"""
import json, os, sys
BITS = ["SOURCE", "COMPILED", "SANDBOX_RAN", "DIFFERENTIAL", "GATED", "DEVICE_RAN", "DEVICE_RECORDED", "REPRODUCIBLE"]
B = {n: 1 << i for i, n in enumerate(BITS)}
def word(names): 
    w = 0
    for n in names: w |= B[n]
    return w
REQ = {  # vocabulary: what each sentence is allowed to mean
    "exists":            word(["SOURCE"]),
    "builds":            word(["SOURCE", "COMPILED"]),
    "runs-in-sandbox":   word(["SOURCE", "COMPILED", "SANDBOX_RAN"]),
    "matches-reference": word(["SOURCE", "COMPILED", "SANDBOX_RAN", "DIFFERENTIAL"]),
    "gated":             word(["SOURCE", "COMPILED", "SANDBOX_RAN", "GATED"]),
    "works-on-device":   word(["SOURCE", "COMPILED", "DEVICE_RAN", "DEVICE_RECORDED"]),
    "shipped":           word(["SOURCE", "COMPILED", "GATED", "DEVICE_RAN", "DEVICE_RECORDED", "REPRODUCIBLE"]),
}
def allowed(claim, proof): return REQ[claim] & ~proof == 0
def missing(claim, proof): m = REQ[claim] & ~proof; return [n for n in BITS if m & B[n]]
def selftest():
    for c in REQ: assert allowed(c, REQ[c]) and (REQ[c] == 1 or not allowed(c, 0))
    assert not allowed("works-on-device", word(["SOURCE", "COMPILED", "SANDBOX_RAN", "DIFFERENTIAL", "GATED"]))  # sandbox never stands in for the phone
    assert allowed("exists", word(BITS)) and not allowed("shipped", word(["SOURCE", "COMPILED", "GATED", "DEVICE_RAN", "REPRODUCIBLE"]))  # no DEVICE_RECORDED
    print("evidence_word selftest: PASS"); return 0
def main():
    if "--selftest" in sys.argv: return selftest()
    L = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "evidence_ledger.json")))
    bad = 0
    for subj, e in sorted(L.items()):
        p = word(e["proof"])
        for c in e.get("claims", []):
            ok = allowed(c, p); bad += not ok
            print(("OK   " if ok else "OVER ") + f"{subj}: '{c}'" + ("" if ok else "  missing " + ",".join(missing(c, p))))
    return 1 if bad else 0
if __name__ == "__main__":
    sys.exit(main())
