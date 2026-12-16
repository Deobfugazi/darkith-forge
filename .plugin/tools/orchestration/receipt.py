#!/usr/bin/env python3
"""receipt.py — a content-bound receipt whose author is never its verifier.

Two defects in the spec's version, both fixed here:

  S3  it hardcoded `"gate_exit": 0` without running any gate. A receipt asserting a
      green gate it never ran is exactly the defect class this apparatus exists to
      kill, so this runs the gate it is told to run and records the real exit code.
  S4  it used `assert author != verifier`, which `python -O` deletes. A security
      check that a flag removes is not a check. This uses an explicit exit.

USAGE
    CLAIM_OWNER=alice VERIFIER=bob EVIDENCE=proof/gate.log \\
      receipt.py --gate "bash tools/orchestration/gate.sh"

EXIT  0 receipt written · 5 gate red (nothing written) · 6 self-certification refused
"""
import argparse
import hashlib
import json
import os
import subprocess
import sys
import time

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, ".claims", "receipts")


def git(*a):
    try:
        return subprocess.run(["git"] + list(a), cwd=ROOT, capture_output=True,
                              text=True, timeout=60).stdout.strip()
    except (OSError, subprocess.SubprocessError):
        return ""


def main():
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--gate", required=True,
                    help="the command that proves the claim; its real exit code is recorded")
    ap.add_argument("--evidence", default=os.environ.get("EVIDENCE", ""),
                    help="path to the log this receipt cites")
    args = ap.parse_args()

    author = os.environ.get("CLAIM_OWNER", "").strip()
    verifier = os.environ.get("VERIFIER", "").strip()

    # S4: an explicit refusal, not an assert.
    if not author or not verifier:
        sys.stderr.write("receipt: CLAIM_OWNER and VERIFIER must both be set "
                         "(unset author/verifier is not a verification)\n")
        return 6
    if author == verifier:
        sys.stderr.write("receipt: author %r cannot certify their own work (φ4). "
                         "A second, independent verifier is required.\n" % author)
        return 6

    # S3: run the gate, record what actually happened.
    t0 = time.time()
    try:
        r = subprocess.run(args.gate, shell=True, cwd=ROOT, capture_output=True,
                           text=True, timeout=3600)
        gate_exit, tail = r.returncode, (r.stdout + r.stderr)[-4000:]
    except subprocess.TimeoutExpired:
        gate_exit, tail = 124, "gate timed out"
    except OSError as e:
        gate_exit, tail = 127, "gate could not run: %r" % (e,)

    if gate_exit != 0:
        sys.stderr.write("receipt: gate exited %d — refusing to write a receipt for "
                         "a red gate.\n%s\n" % (gate_exit, tail[-1200:]))
        return 5

    commit = git("rev-parse", "HEAD")
    tree = git("rev-parse", "HEAD^{tree}")
    evidence_sha = ""
    if args.evidence:
        p = args.evidence if os.path.isabs(args.evidence) else os.path.join(ROOT, args.evidence)
        try:
            with open(p, "rb") as f:
                evidence_sha = hashlib.sha256(f.read()).hexdigest()
        except OSError:
            sys.stderr.write("receipt: evidence %r named but unreadable — refusing "
                             "to cite a file that does not exist\n" % args.evidence)
            return 5

    rec = {
        "at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "commit": commit,
        "tree": tree,
        "author": author,
        "verifier": verifier,
        "gate": args.gate,
        "gate_exit": gate_exit,
        "gate_seconds": round(time.time() - t0, 2),
        "evidence": args.evidence,
        "evidence_sha256": evidence_sha,
        "gate_output_tail": tail[-1500:],
    }
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, (commit or "unknown") + ".json")
    with open(path, "w") as f:
        json.dump(rec, f, indent=2, sort_keys=True)
    print(path)
    return 0


if __name__ == "__main__":
    sys.exit(main())
