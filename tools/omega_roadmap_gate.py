#!/usr/bin/env python3
"""Fail-closed consistency gate for the Omega blueprint roadmap."""
from __future__ import annotations

import copy
import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
ROADMAP_JSON = ROOT / "docs" / "OMEGA-BLUEPRINT-ROADMAP.json"
ROADMAP_MD = ROOT / "docs" / "OMEGA-BLUEPRINT-ROADMAP.md"
EXECUTION_VALUES = {
    "PASS", "FAIL", "SKIP", "INACTIVE", "TIMEOUT", "NOT_RUN",
    "BLOCKED", "ERROR", "NOT_READY",
}


def load(path: pathlib.Path) -> dict:
    with path.open("r", encoding="utf-8") as handle:
        return json.load(handle)


def validate(model: dict) -> list[str]:
    errors: list[str] = []
    if model.get("schema") != "darkith.omega.blueprint-roadmap/v1":
        errors.append("schema is not darkith.omega.blueprint-roadmap/v1")

    expected_phases = [f"T{i:02d}" for i in range(11)]
    phases = model.get("phases")
    if not isinstance(phases, list):
        return errors + ["phases is not a list"]
    phase_ids = [row.get("id") for row in phases]
    if phase_ids != expected_phases:
        errors.append(f"phase sequence is {phase_ids!r}, expected {expected_phases!r}")

    for row in phases:
        status = row.get("status")
        if status not in EXECUTION_VALUES:
            errors.append(f"{row.get('id')} has invalid status {status!r}")
        if status in {"PASS", "INDEPENDENTLY_VERIFIED", "ADMITTED"}:
            evidence = row.get("evidence") or []
            if not evidence:
                errors.append(f"{row.get('id')} cannot {status} without evidence")
        for ref in row.get("evidence") or []:
            path = ROOT / ref
            if not path.exists():
                errors.append(f"{row.get('id')} evidence does not exist: {ref}")

    predicates = model.get("predicates")
    if not isinstance(predicates, list):
        return errors + ["predicates is not a list"]
    predicate_ids = [row.get("id") for row in predicates]
    expected_predicates = [f"P{i:02d}" for i in range(1, 16)]
    if predicate_ids != expected_predicates:
        errors.append(
            f"predicate sequence is {predicate_ids!r}, expected {expected_predicates!r}"
        )
    for row in predicates:
        status = row.get("status")
        if status not in EXECUTION_VALUES | {"INDEPENDENTLY_VERIFIED", "ADMITTED"}:
            errors.append(f"{row.get('id')} has invalid status {status!r}")
        for ref in row.get("evidence") or []:
            path = ROOT / ref
            if not path.exists():
                errors.append(f"{row.get('id')} evidence does not exist: {ref}")

    dimensions = model.get("dimensions")
    if not isinstance(dimensions, dict):
        errors.append("dimensions is not an object")
    elif set(dimensions) != {"ZD", "ZS", "ZR"}:
        errors.append("dimensions must contain exactly ZD, ZS, ZR")

    if model.get("owner_admission") not in EXECUTION_VALUES | {"ADMITTED"}:
        errors.append("owner_admission has an invalid status")
    if model.get("candidate_source_sha") is not None:
        sha = str(model["candidate_source_sha"])
        if len(sha) != 40:
            errors.append("candidate_source_sha must be a 40-character SHA or null")
    if model.get("candidate_artifact_sha256") is not None:
        sha = str(model["candidate_artifact_sha256"])
        if len(sha) != 64:
            errors.append("candidate_artifact_sha256 must be a 64-character SHA or null")
    spine = model.get("savf_spine")
    if not isinstance(spine, dict):
        errors.append("savf_spine is missing (NEVER #35 / MUST #54 / FM-13)")
    else:
        for key in ("engine", "browser_surface", "runner", "claims", "reconciliation", "invariant_artifact"):
            val = spine.get(key)
            if not val or not (ROOT / val).exists():
                errors.append(f"savf_spine.{key} missing or absent on disk: {val!r}")
    if not ROADMAP_MD.exists():
        errors.append("human-readable roadmap is missing")
    else:
        md = ROADMAP_MD.read_text(encoding="utf-8")
        for token in ("savf.py", "NEVER #35", "DARKITH-OMEGA-INVARIANT-ARTIFACT.md"):
            if token not in md:
                errors.append(f"human-readable roadmap missing SAVF-spine anchor: {token}")
    return errors


def main(argv: list[str]) -> int:
    if "--selftest" in argv:
        model = load(ROADMAP_JSON)
        broken_phase = copy.deepcopy(model)
        broken_phase["phases"] = [row for row in broken_phase["phases"] if row["id"] != "T10"]
        if not validate(broken_phase):
            print("omega roadmap gate selftest: FAIL — incomplete model was accepted")
            return 1
        broken_spine = copy.deepcopy(model)
        broken_spine.pop("savf_spine", None)
        if not any("savf_spine" in e for e in validate(broken_spine)):
            print("omega roadmap gate selftest: FAIL — missing savf_spine was accepted")
            return 1
        print("omega roadmap gate selftest: PASS — incomplete phase sequence and missing savf_spine rejected")
        return 0

    model = load(ROADMAP_JSON)
    errors = validate(model)
    if errors:
        print("omega roadmap gate: FAIL")
        for error in errors:
            print(f"  - {error}")
        return 1
    print(
        "omega roadmap gate: PASS — "
        f"{len(model['phases'])} phases, "
        f"{len(model['predicates'])} predicates, "
        f"{len(model['residuals'])} residuals"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
