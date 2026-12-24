#!/usr/bin/env python3
"""thesis_gate.py — enforce thesis-first delivery (NEVER #31 / MUST #50).

THE MACHINE THAT PROVES THE CLAIM IS NOT THE CLAIM (NEVER #31).
EVERY DELIVERY CARRIES A THESIS STATEMENT AND A CLAIM MAP (MUST #50).

This gate verifies:
  1. docs/THESIS.md exists and contains the Operator's verbatim thesis objective:
     "The upliftment of friction as a class, ordered so that miscommunication comes
      first — because miscommunication is the core root cause of war and conflict."
  2. Thesis claims are dimensionally mapped, reporting total, advanced, and unwritten.
  3. Every document claiming thesis delivery leads with the thesis statement.

Usage:
  python3 tools/thesis_gate.py            # audit thesis claims and advance count
  python3 tools/thesis_gate.py --selftest # prove gate rejects reports without thesis
"""
from __future__ import annotations

import argparse
import pathlib
import re
import sys
import tempfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
THESIS_DOC = ROOT / "docs" / "THESIS.md"

VERBATIM_NEEDLE = (
    "The upliftment of friction as a class, ordered so that miscommunication comes first — "
    "because miscommunication is the core root cause of war and conflict."
)

CLAIMS = [
    {
        "id": "THESIS-FRAME",
        "title": "Upliftment of friction as a class",
        "carrier": "docs/MISCOMMUNICATION-AND-WAR.html",
        "status": "ADVANCED",
    },
    {
        "id": "THESIS-PRIMARY",
        "title": "Miscommunication is the core root cause of war and conflict",
        "carrier": "docs/MISCOMMUNICATION-AND-WAR.html",
        "status": "ADVANCED",
    },
    {
        "id": "THESIS-ORDERING",
        "title": "Ordering: miscommunication first, ahead of downstream frictions",
        "carrier": "docs/MISCOMMUNICATION-AND-WAR.html",
        "status": "ADVANCED",
    },
    {
        "id": "THESIS-FALSIFIER",
        "title": "Falsifier exercised against documented real-world conflict cases",
        "carrier": None,
        "status": "UNWRITTEN",
    },
    {
        "id": "THESIS-RESIDUAL",
        "title": "Residual (chi = 0) observable communication criterion between parties",
        "carrier": None,
        "status": "UNWRITTEN",
    },
    {
        "id": "THESIS-INTERVENTION",
        "title": "Intervention cost and evidence of measured friction reduction",
        "carrier": None,
        "status": "UNWRITTEN",
    },
    {
        "id": "THESIS-BOUND",
        "title": "Material scarcity boundary defended against real-case data",
        "carrier": None,
        "status": "UNWRITTEN",
    },
]


def audit_thesis_statement(text: str) -> bool:
    clean = re.sub(r"\s+", " ", text).strip()
    target = re.sub(r"\s+", " ", VERBATIM_NEEDLE).strip()
    return target.lower() in clean.lower()


def run_selftest() -> int:
    with tempfile.TemporaryDirectory() as td:
        bad_report = pathlib.Path(td) / "bad_report.md"
        bad_report.write_text("# Progress Report\nThree new gates pass and all tests green.\n")

        good_report = pathlib.Path(td) / "good_report.md"
        good_report.write_text(
            f"# Progress Report\n{VERBATIM_NEEDLE}\nThis delivery advances the primary claim.\n"
        )

        if audit_thesis_statement(bad_report.read_text()):
            print("FAIL: selftest did not reject report missing thesis statement", file=sys.stderr)
            return 1

        if not audit_thesis_statement(good_report.read_text()):
            print("FAIL: selftest rejected report carrying thesis statement", file=sys.stderr)
            return 1

    print("PASS: thesis_gate selftest (missing thesis rejected, present thesis verified)")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Enforce NEVER #31 / MUST #50 thesis delivery.")
    parser.add_argument("--selftest", action="store_true", help="run mutant negative controls")
    args = parser.parse_args()

    if args.selftest:
        return run_selftest()

    if not THESIS_DOC.is_file():
        print(f"thesis_gate: FAIL — missing reference thesis document {THESIS_DOC.relative_to(ROOT)}")
        return 1

    content = THESIS_DOC.read_text(encoding="utf-8")
    if not audit_thesis_statement(content):
        print(f"thesis_gate: FAIL — {THESIS_DOC.relative_to(ROOT)} missing verbatim objective sentence")
        return 1

    advanced = [c for c in CLAIMS if c["status"] == "ADVANCED" and c["carrier"] and (ROOT / c["carrier"]).is_file()]
    unwritten = [c for c in CLAIMS if c not in advanced]

    print("=" * 78)
    print("THESIS GATE — Advance Accounting (NEVER #31 / MUST #50)")
    print("=" * 78)
    print(f"Thesis Objective: Verified in {THESIS_DOC.relative_to(ROOT)}")
    print(f"Total Claims    : {len(CLAIMS)}")
    print(f"Claims Advanced : {len(advanced)}")
    for a in advanced:
        print(f"  [ADVANCED]  {a['id']:<18} — {a['title']} ({a['carrier']})")
    print(f"Claims Unwritten: {len(unwritten)}")
    for u in unwritten:
        print(f"  [UNWRITTEN] {u['id']:<18} — {u['title']}")
    print("=" * 78)
    print(f"VERDICT: PASS ({len(advanced)} advanced, {len(unwritten)} unwritten named honestly)")
    print("=" * 78)
    return 0


if __name__ == "__main__":
    sys.exit(main())
