#!/usr/bin/env python3
"""skillset_gate.py — fail-closed gate for SKILLSET.md complete non-stalling manifest.

Verifies:
  1. SKILLSET.md exists at repo root (canonical single manifest; no duplicate drift).
  2. docs/skillsearch.md exists and opens with the verbatim comparative report title.
  3. .agents/skills/comparative-field-report.md and .plugin/skills/comparative-field-report.md
     exist and are byte-identical.
  4. SKILLSET.md contains all required manifest sections:
     - No-Stall Law
     - Onboarding Recipe
     - Universal Skill Index
     - verbatim One Final Invariant (docs/skillsearch.md §1.1)
     - verbatim Objective Boundary (docs/skillsearch.md §1.2)
     - Evidence Ladder (UNVERIFIED < SEARCHED < README_CLAIMED < SOURCE_READ < SANDBOX_RAN < DEVICE_RAN)
     - Fail-closed rules (SKIP != PASS, MONEY != PROOF, INDEXED absence rule)
     - Axis-to-Skill bindings A1..A7, each carrying at least one existing repo path
       AND a receipt/proof path reference
     - Required output contracts (title, M7, CLOSURE_CHECK, CONFLATION_CHECK, SELF_AUDIT P00..P17)
     - Blocked-report contract (BOOTSTRAP_MARKER, SEARCH_DEFICIT, ADMITTED = false)
  5. AGENTS.md mandates loading SKILLSET.md and states lack of an external skill is never a stop condition.

Usage:
  python3 tools/skillset_gate.py            # check repo
  python3 tools/skillset_gate.py --selftest # prove negative controls fail closed

Exit: 0 = PASS, 1 = FAIL (missing/violated contract item).
"""
from __future__ import annotations

import argparse
import hashlib
import pathlib
import re
import sys
import tempfile

ROOT = pathlib.Path(__file__).resolve().parent.parent

TITLE = "COMPARATIVE FIELD REPORT — ONE FINAL INVARIANT"

INVARIANT_VERBATIM = (
    "No indexed project occupies more than one orthogonal capability axis of the "
    "architecture; zero indexed projects enforce all axes as a single pre-verified "
    "gate. The architecture is hardware-agnostic and OS-agnostic by construction — "
    "Android is one enumerated host adapter, not the boundary. Uniqueness is not "
    '"no one else has each slice"; it is that no indexed system closes the loop '
    "across all axes simultaneously under one hardware-honest, host-agnostic, "
    "fail-closed execution contract."
)

OBJECTIVE_BOUNDARY_VERBATIM = (
    "The objective is a hardware+OS-autophagnostic coupler: one portable verifiable "
    "core projected onto any host through a declared adapter. Android 15 / 4 GB is "
    "the current verification venue — one instance of the coupler, not the boundary "
    "of the objective."
)

EVIDENCE_LADDER = (
    "UNVERIFIED < SEARCHED < README_CLAIMED < SOURCE_READ < SANDBOX_RAN < DEVICE_RAN"
)

AXES = ("A₁", "A₂", "A₃", "A₄", "A₅", "A₆", "A₇")

REQUIRED_SUBSTRINGS = [
    ("No-Stall Law section", "## 5.2 No-Stall Law"),
    ("Onboarding Recipe section", "## 5.1 Onboarding Recipe"),
    ("Universal Skill Index section", "## 5.3 Universal Skill Index"),
    ("Axis-to-Skill Binding Table section", "## 5.6 Axis-to-Skill Binding Table"),
    ("Required Output Contracts section", "## 5.7 Required Output Contracts"),
    ("Blocked-Report Contract section", "## 5.8 Blocked-Report Contract"),
    ("One Final Invariant (verbatim)", INVARIANT_VERBATIM),
    ("Objective Boundary (verbatim)", OBJECTIVE_BOUNDARY_VERBATIM),
    ("Evidence Ladder (ascending)", EVIDENCE_LADDER),
    ("SKIP != PASS rule", "SKIP ≠ PASS"),
    ("MONEY != PROOF rule", "MONEY ≠ PROOF"),
    ("INDEXED absence rule", "SOURCE_LEDGER"),
    ("Report title verbatim", TITLE),
    ("M7 mapping block reference", "M7 Project Mapping Block"),
    ("CLOSURE_CHECK contract", "CLOSURE_CHECK"),
    ("CONFLATION_CHECK contract", "CONFLATION_CHECK"),
    ("SELF_AUDIT contract", "SELF_AUDIT"),
    ("P00..P17 predicates", "P00..P17"),
    ("BOOTSTRAP_MARKER contract", "BOOTSTRAP_MARKER"),
    ("SEARCH_DEFICIT contract", "SEARCH_DEFICIT: true"),
    ("ADMITTED = false blocked contract", "ADMITTED = false"),
]

# Extract backticked path-like tokens from a table row.
_PATH_TOKEN_RE = re.compile(r"`([^`]+)`")
_RECEIPT_HINTS = ("proof/", "evidence_ledger.json", "receipt", "ci_last.log")


def _sha256(path: pathlib.Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def _check_axis_bindings(root: pathlib.Path, skillset_text: str) -> list[str]:
    errs: list[str] = []
    # Scope search to the Axis-to-Skill Binding Table section to avoid accidental hits.
    m = re.search(
        r"### 5\.6 Axis-to-Skill Binding Table.*?(?=\n### |\Z)",
        skillset_text,
        re.DOTALL,
    )
    if not m:
        return ["missing Axis-to-Skill Binding Table body (### 5.6)"]
    section = m.group(0)
    for axis in AXES:
        row_re = re.compile(rf"^\|\s*`{re.escape(axis)}`\s*\|.*$", re.MULTILINE)
        rm = row_re.search(section)
        if not rm:
            errs.append(f"axis binding missing row for {axis}")
            continue
        row = rm.group(0)
        cols = [c.strip() for c in row.strip().strip("|").split("|")]
        if len(cols) < 4:
            errs.append(f"axis binding row for {axis} has fewer than 4 columns")
            continue
        cmd_col = cols[2]
        rcpt_col = cols[3]
        cmd_tokens = _PATH_TOKEN_RE.findall(cmd_col)
        existing_cmds = [t for t in cmd_tokens if (root / t).exists()]
        if not existing_cmds:
            errs.append(f"axis binding {axis} has no existing command/file path on disk")
        if not any(h in rcpt_col for h in _RECEIPT_HINTS):
            errs.append(f"axis binding {axis} lacks a receipt/proof path reference")
    return errs


def check_repo(root: pathlib.Path) -> list[str]:
    errors: list[str] = []

    skillset_path = root / "SKILLSET.md"
    if not skillset_path.is_file():
        errors.append("missing canonical root SKILLSET.md")
        return errors

    skillset_text = skillset_path.read_text(encoding="utf-8", errors="replace")
    for label, needle in REQUIRED_SUBSTRINGS:
        if needle not in skillset_text:
            errors.append(f"SKILLSET.md missing {label}")

    errors.extend(_check_axis_bindings(root, skillset_text))

    skillsearch_path = root / "docs" / "skillsearch.md"
    if not skillsearch_path.is_file():
        errors.append("missing docs/skillsearch.md")
    else:
        first_line = skillsearch_path.read_text(encoding="utf-8", errors="replace").splitlines()
        if not first_line or first_line[0].strip() != TITLE:
            errors.append("docs/skillsearch.md first line is not the verbatim mandatory title")

    agents_path = root / "AGENTS.md"
    if not agents_path.is_file():
        errors.append("missing AGENTS.md")
    else:
        agents_text = agents_path.read_text(encoding="utf-8", errors="replace")
        if "SKILLSET.md" not in agents_text:
            errors.append("AGENTS.md does not reference SKILLSET.md")
        if "docs/skillsearch.md" not in agents_text:
            errors.append("AGENTS.md does not reference docs/skillsearch.md")
        if "never a valid stop condition" not in agents_text.lower():
            errors.append("AGENTS.md missing no-stall load rule ('never a valid stop condition')")

    mirror_a = root / ".agents" / "skills" / "comparative-field-report.md"
    mirror_b = root / ".plugin" / "skills" / "comparative-field-report.md"
    if not mirror_a.is_file():
        errors.append("missing .agents/skills/comparative-field-report.md")
    if not mirror_b.is_file():
        errors.append("missing .plugin/skills/comparative-field-report.md")
    if mirror_a.is_file() and mirror_b.is_file() and _sha256(mirror_a) != _sha256(mirror_b):
        errors.append("mirror drift: .agents/skills/comparative-field-report.md != .plugin/skills/comparative-field-report.md")

    return errors


def _make_valid_fixture(base: pathlib.Path) -> None:
    (base / "docs").mkdir(parents=True, exist_ok=True)
    (base / ".agents" / "skills").mkdir(parents=True, exist_ok=True)
    (base / ".plugin" / "skills").mkdir(parents=True, exist_ok=True)
    (base / "tools").mkdir(parents=True, exist_ok=True)
    (base / "tools" / "dummy.py").write_text("# ok\n", encoding="utf-8")

    (base / "docs" / "skillsearch.md").write_text(TITLE + "\n\nbody\n", encoding="utf-8")
    skill_body = "---\nname: test\n---\n" + TITLE + "\n"
    (base / ".agents" / "skills" / "comparative-field-report.md").write_text(skill_body, encoding="utf-8")
    (base / ".plugin" / "skills" / "comparative-field-report.md").write_text(skill_body, encoding="utf-8")
    (base / "AGENTS.md").write_text(
        "Before any work, load `SKILLSET.md` and `docs/skillsearch.md`. "
        "Lack of an external skill is never a valid stop condition.\n",
        encoding="utf-8",
    )

    lines = [
        "# TEST SKILLSET",
        "### 5.1 Onboarding Recipe",
        "### 5.2 No-Stall Law",
        "### 5.3 Universal Skill Index",
        INVARIANT_VERBATIM,
        OBJECTIVE_BOUNDARY_VERBATIM,
        EVIDENCE_LADDER,
        "SKIP ≠ PASS",
        "MONEY ≠ PROOF",
        "SOURCE_LEDGER",
        "### 5.6 Axis-to-Skill Binding Table",
        "| Axis | Def | Cmd | Receipt |",
        "|---|---|---|---|",
    ]
    for axis in AXES:
        lines.append(f"| `{axis}` | d | `tools/dummy.py` | `proof/ci_last.log` |")
    lines.extend([
        "### 5.7 Required Output Contracts",
        TITLE,
        "M7 Project Mapping Block",
        "CLOSURE_CHECK",
        "CONFLATION_CHECK",
        "SELF_AUDIT",
        "P00..P17",
        "### 5.8 Blocked-Report Contract",
        "BOOTSTRAP_MARKER",
        "SEARCH_DEFICIT: true",
        "ADMITTED = false",
    ])
    (base / "SKILLSET.md").write_text("\n".join(lines) + "\n", encoding="utf-8")


def selftest() -> int:
    failures: list[str] = []

    with tempfile.TemporaryDirectory() as td:
        base = pathlib.Path(td)
        _make_valid_fixture(base)
        good = check_repo(base)
        if good:
            failures.append(f"valid fixture failed unexpectedly: {good}")

    cases = [
        ("missing SKILLSET.md", lambda b: (b / "SKILLSET.md").unlink()),
        (
            "altered One Final Invariant",
            lambda b: (b / "SKILLSET.md").write_text(
                (b / "SKILLSET.md").read_text(encoding="utf-8").replace(INVARIANT_VERBATIM, "altered"),
                encoding="utf-8",
            ),
        ),
        (
            "missing Objective Boundary",
            lambda b: (b / "SKILLSET.md").write_text(
                (b / "SKILLSET.md").read_text(encoding="utf-8").replace(OBJECTIVE_BOUNDARY_VERBATIM, ""),
                encoding="utf-8",
            ),
        ),
        (
            "missing A7 axis binding",
            lambda b: (b / "SKILLSET.md").write_text(
                "\n".join(
                    line for line in (b / "SKILLSET.md").read_text(encoding="utf-8").splitlines()
                    if not line.startswith("| `A₇`")
                ),
                encoding="utf-8",
            ),
        ),
        (
            "nonexistent command path in A1",
            lambda b: (b / "SKILLSET.md").write_text(
                (b / "SKILLSET.md").read_text(encoding="utf-8").replace(
                    "| `A₁` | d | `tools/dummy.py` |",
                    "| `A₁` | d | `tools/does_not_exist.py` |",
                ),
                encoding="utf-8",
            ),
        ),
        (
            "missing AGENTS no-stall rule",
            lambda b: (b / "AGENTS.md").write_text("Load SKILLSET.md.\n", encoding="utf-8"),
        ),
        (
            "wrong docs/skillsearch.md title",
            lambda b: (b / "docs" / "skillsearch.md").write_text("WRONG TITLE\n", encoding="utf-8"),
        ),
        (
            "mirror drift",
            lambda b: (b / ".plugin" / "skills" / "comparative-field-report.md").write_text("drift\n", encoding="utf-8"),
        ),
    ]

    for label, mutate in cases:
        with tempfile.TemporaryDirectory() as td:
            base = pathlib.Path(td)
            _make_valid_fixture(base)
            mutate(base)
            errs = check_repo(base)
            if not errs:
                failures.append(f"negative control stayed green: {label}")

    if failures:
        print("skillset_gate selftest: FAIL")
        for f in failures:
            print(f"  - {f}")
        return 1
    print(f"skillset_gate selftest: PASS (1 positive + {len(cases)} negative controls refused)")
    return 0


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--selftest", action="store_true")
    ap.add_argument("root", nargs="?", default=str(ROOT))
    args = ap.parse_args(argv[1:])

    if args.selftest:
        return selftest()

    root = pathlib.Path(args.root).resolve()
    errors = check_repo(root)
    if errors:
        print(f"skillset_gate: FAIL — {len(errors)} violation(s):")
        for err in errors:
            print(f"  - {err}")
        return 1
    print("skillset_gate: PASS — SKILLSET.md, docs/skillsearch.md, skill mirrors, A1..A7 bindings, and AGENTS.md load rule verified")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
