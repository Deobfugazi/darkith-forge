#!/usr/bin/env python3
"""Admission gate for DK-DHIG-005. Read-only; no repository mutation."""
from __future__ import annotations
import hashlib
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
DOC = ROOT / ".github/blueprints/DK-DHIG-005-CANONICAL.md"
EXPECTED_VECTOR = ["00002d00", "00000000", "005a7080", "04389d80", "79199d9b", "61963b24", "4cb9b57a", "de9d7431"]
MODES = ["Garden — Genesis On-Ramp", "Stack — Universal Builder", "Care — Universal Empathy", "Duel — Universal Strategist", "Salvage — Universal Mechanic", "Audit — Universal Auditor", "Territory — Universal Sovereign"]

def prng_vector():
    mask = 0xFFFFFFFF
    s0, s1, s2, s3 = 1, 2, 3, 4
    out = []
    def rotl(x, k):
        return ((x << k) | (x >> (32 - k))) & mask
    for _ in range(8):
        result = (rotl((s1 * 5) & mask, 7) * 9) & mask
        t = (s1 << 9) & mask
        s2 ^= s0
        s3 ^= s1
        s1 ^= s2
        s0 ^= s3
        s2 ^= t
        s3 = rotl(s3, 11)
        out.append(f"{result:08x}")
    return out

def check_text(text):
    failures = []
    lines = text.splitlines()
    if not lines or lines[0] != "# DARKITH INVARIANT GAMEPLAY — CANONICAL MASTER BLUEPRINT":
        failures.append("canonical title missing or displaced")
    if text.count(chr(96) * 3) % 2:
        failures.append("unbalanced fenced code blocks")
    for n in range(28):
        if not any(line.startswith(f"## {n}.") for line in lines):
            failures.append(f"canonical section {n} missing")
    for n in range(1, 9):
        if f"**I{n} —" not in text:
            failures.append(f"frozen invariant I{n} missing")
    for n in range(1, 14):
        if f"**P{n} —" not in text:
            failures.append(f"protocol rule P{n} missing")
    for mode in MODES:
        if mode not in text:
            failures.append(f"game mode missing: {mode}")
    if "xoshiro128**/1" not in text:
        failures.append("versioned deterministic PRNG declaration missing")
    if ", ".join(EXPECTED_VECTOR) not in text:
        failures.append("normative PRNG vector missing or altered")
    if prng_vector() != EXPECTED_VECTOR:
        failures.append("gate implementation disagrees with normative PRNG vector")
    if "Current GitHub" not in text or "gameplay state | UNVERIFIED" not in text:
        failures.append("current-main gameplay status must remain explicitly UNVERIFIED")
    if "recursive gameplay path inventory" not in text:
        failures.append("current-main inventory limitation is not stated")
    if "app/src/main/assets/games/" not in text or "or gameplay core was present" not in text:
        failures.append("archive-specific missing-gameplay finding is absent")
    if "MISSING in reviewed archive" not in text:
        failures.append("gameplay implementation status was promoted without evidence")
    if "No document, founder, client, host, renderer, or platform can declare a capability complete on its own." not in text:
        failures.append("independent completion condition missing")
    return failures

def selftest(text):
    failures = check_text(text)
    if failures:
        print("gameplay_blueprint_gate selftest: FAIL — source document does not satisfy the gate")
        for failure in failures:
            print("  " + failure)
        return 1
    mutated = text.replace("**P13 —", "**P13 REMOVED —", 1)
    if mutated == text or not check_text(mutated):
        print("gameplay_blueprint_gate selftest: FAIL — mutation was not detected")
        return 1
    if prng_vector() != EXPECTED_VECTOR:
        print("gameplay_blueprint_gate selftest: FAIL — PRNG test vector mismatch")
        return 1
    print("gameplay_blueprint_gate selftest: PASS — canonical structure, doctrine, modes, PRNG vector, and mutation rejection")
    return 0

def main(argv):
    if not DOC.is_file():
        print(f"gameplay_blueprint_gate: FAIL — missing {DOC.relative_to(ROOT)}")
        return 1
    raw = DOC.read_bytes()
    try:
        text = raw.decode("utf-8")
    except UnicodeDecodeError as exc:
        print(f"gameplay_blueprint_gate: FAIL — document is not UTF-8: {exc}")
        return 1
    if "--selftest" in argv:
        return selftest(text)
    failures = check_text(text)
    if failures:
        print(f"gameplay_blueprint_gate: FAIL — {len(failures)} defect(s)")
        for failure in failures:
            print("  " + failure)
        return 1
    print(f"gameplay_blueprint_gate: PASS — {len(raw)} bytes sha256={hashlib.sha256(raw).hexdigest()}")
    return 0

if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
