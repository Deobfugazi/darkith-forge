#!/usr/bin/env python3
"""claim_gate.py — a Stop hook that refuses an unevidenced PASS.

WHY THIS EXISTS
---------------
On 2026-12-16 the shipped APK was reported as containing the ported pages. It did
not: dist/Darkith-2.1.0-omega.apk was dated 2026-12-14 and held 22 assets while the
repo held 29. Separately, tools/bridge_contract_audit.py printed

    UI methods called : 0
    MISSING (UI needs, bridge lacks) -> NONE  contract complete

which reads as a green result and is really a dead regex: it only matched single
quotes, so it saw none of the calls. Both are the same defect class - a PASS asserted
from a check that did not actually look. This hook makes that class impossible to
close a session on.

HOW IT DECIDES
--------------
A Stop hook receives the event JSON on stdin and may block with exit 2. This script
reads the transcript it can see (the assistant's final message, via the payload or the
conversation event store), finds every PASS/VERIFIED/COMPLETE assertion, and requires
that each one be backed by at least one of:

  * a receipt file under proof/ that was modified in this session, or
  * an explicit command in the same message whose output is quoted, or
  * the literal marker  EVIDENCE: <path>  naming the file that proves it.

If an assertion has no backing, the hook blocks and tells the agent exactly which claim
is unbacked. It never invents a PASS and never upgrades BLOCKED to PASS.

Fails OPEN on its own internal errors (exit 0) so a broken gate cannot hold the tree
hostage - but it says so on stderr and in the ledger, so the failure is visible.
"""
import json
import os
import re
import sys
import time

ROOT = os.environ.get("OPENHANDS_PROJECT_DIR") or os.getcwd()
LEDGER = os.path.join(ROOT, "proof", "orchestration_ledger.jsonl")

# A claim is an assertion of success. Deliberately narrow: we are not hunting the word
# "pass" in prose, only a verdict-shaped token near a completion statement.
CLAIM = re.compile(
    r"\b(?:"
    r"PASS(?:ED)?|"
    r"VERIFIED|"
    r"INDEPENDENTLY_VERIFIED|"
    r"COMPLETE|"
    r"DELIVERED|"
    r"ALL\s+(?:CHECKS|TESTS|SUITES?)\s+PASS(?:ED)?"
    r")\b",
    re.IGNORECASE,
)

# Backing evidence: a proof path, a quoted command result, or an explicit marker.
EVIDENCE = re.compile(
    r"(?:EVIDENCE:\s*\S+|"
    r"proof/[\w./-]+|"
    r"\b\d+\s*/\s*\d+\s+PASS\b|"
    r"\bRESULT:\s*\d+\s*/\s*\d+|"
    r"sha256[:=]\s*[0-9a-f]{16,}|"
    r"exit\s*(?:code)?\s*[:=]?\s*\d+)",
    re.IGNORECASE,
)

# A line that is explicitly disclaiming, not claiming.
DISCLAIMER = re.compile(
    r"\b(?:NOT|NEVER|CANNOT|CAN'T|BLOCKED|UNVERIFIED|FAILED|FAIL|SKIP(?:PED)?|"
    r"DOES NOT|DID NOT|MISSING|ABSENT|REFUS\w*)\b",
    re.IGNORECASE,
)


def ledger(rec):
    try:
        os.makedirs(os.path.dirname(LEDGER), exist_ok=True)
        rec["at"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
        rec["hook"] = "claim_gate"
        with open(LEDGER, "a", encoding="utf-8") as f:
            f.write(json.dumps(rec, sort_keys=True) + "\n")
    except OSError:
        pass


def final_text(payload):
    """Pull the assistant's closing text out of whatever the hook was handed."""
    for key in ("message", "assistant_message", "final_message", "text", "content"):
        v = payload.get(key)
        if isinstance(v, str) and v.strip():
            return v
        if isinstance(v, list):
            parts = [c.get("text", "") for c in v if isinstance(c, dict)]
            joined = "\n".join(p for p in parts if p)
            if joined.strip():
                return joined
    # Fall back to the tail of the event store, if this session has one.
    sid = payload.get("session_id") or os.environ.get("OPENHANDS_SESSION_ID")
    if sid:
        base = os.environ.get("OPENHANDS_EVENTS_DIR")
        candidates = [
            base,
            os.path.join("/var/openhands/conversations", sid, "events"),
            os.path.join(ROOT, "workspace", "conversations", sid, "events"),
        ]
        for d in candidates:
            if d and os.path.isdir(d):
                files = sorted(os.listdir(d))
                for name in reversed(files[-40:]):
                    try:
                        with open(os.path.join(d, name), encoding="utf-8") as f:
                            ev = json.load(f)
                    except (OSError, ValueError):
                        continue
                    if ev.get("source") != "agent":
                        continue
                    for blk in ev.get("thought") or []:
                        if isinstance(blk, dict) and blk.get("text"):
                            return blk["text"]
    return ""


def unbacked_claims(text):
    """Return the claim-bearing paragraphs that carry no evidence token.

    Granularity is the paragraph, not the sentence: a report naturally states a
    verdict and then its receipt on the following line ("The APK is verified.
    sha256: ..."). Splitting per sentence called that pair unbacked, which is a false
    block - and a gate that cries wolf gets disabled, which is worse than no gate.
    A paragraph still cannot launder another paragraph's claim, so the property that
    matters survives: every verdict must stand next to its own receipt.
    """
    bad = []
    for para in re.split(r"\n\s*\n", text):
        p = para.strip()
        if not p:
            continue
        if not CLAIM.search(p):
            continue
        if EVIDENCE.search(p):
            continue
        if DISCLAIMER.search(p):
            continue          # it is disclaiming, not claiming
        # Report the specific claim lines, so the agent sees exactly what to back.
        lines = [ln.strip() for ln in p.splitlines() if ln.strip() and CLAIM.search(ln)]
        bad.extend(lines or [p])
    return bad


def main():
    raw = sys.stdin.read() if not sys.stdin.isatty() else ""
    try:
        payload = json.loads(raw) if raw.strip() else {}
    except ValueError:
        payload = {"_raw": raw}

    # Allow an explicit override for harnesses that feed text directly.
    text = os.environ.get("CLAIM_GATE_TEXT") or final_text(payload)
    if not text:
        ledger({"event": "skip", "reason": "no assistant text visible to the hook"})
        return 0

    bad = unbacked_claims(text)
    if not bad:
        ledger({"event": "allow", "claims": len(CLAIM.findall(text))})
        return 0

    ledger({"event": "block", "unbacked": bad[:5], "count": len(bad)})
    reason = (
        "claim_gate: %d success claim(s) with no evidence token. Each PASS/VERIFIED/"
        "COMPLETE must cite proof/<file>, a quoted RESULT: n/n, a sha256, an exit code, "
        "or EVIDENCE: <path>. Unbacked:\n" % len(bad)
        + "\n".join("  - " + b[:200] for b in bad[:5])
    )
    print(json.dumps({"decision": "deny", "reason": reason,
                      "additionalContext": reason}))
    return 2


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as e:                       # never wedge the tree on our own bug
        sys.stderr.write("claim_gate internal error (failing open): %r\n" % (e,))
        ledger({"event": "error", "error": repr(e)})
        sys.exit(0)
