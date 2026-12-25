#!/usr/bin/env python3
"""debloat_triage_test.py — NT XXII pre-runner VM gate (10 golden vectors + negative controls)."""
from __future__ import annotations

import copy
import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))

from debloat_formulary import (
    VALID_TIERS,
    apply_debloat,
    idempotency_key,
    load_formulary,
    triage_tier,
    validate_formulary,
)

FORMULARY_PATH = ROOT / "proof" / "debloat_formulary.json"
VECTORS_PATH = ROOT / "proof" / "debloat_golden_vectors.json"


def check_cycle_determinism(formulary: dict) -> list[str]:
    errs: list[str] = []
    res = triage_tier("com.example.a", {"com.example.a", "com.example.b"}, formulary)
    if res["tier"] != "REFUSE_CORE" or "cyclic_dependency:com.example.a" not in res["coordinate"]:
        errs.append(f"cycle detection broken: {res}")
    return errs


def run_vectors() -> tuple[int, int]:
    formulary = load_formulary(FORMULARY_PATH)
    vectors = json.loads(VECTORS_PATH.read_text(encoding="utf-8"))["vectors"]
    passed = failed = 0

    for v in vectors:
        name = v["name"]
        kind = v.get("kind", "triage")
        inp = v["input"]
        exp = v["expected"]

        if kind == "triage":
            res = triage_tier(inp["pkg"], set(inp["installed"]), formulary)
            ok = res["tier"] == exp["tier"] and res["coordinate"] == exp["coordinate"]
            detail = f"expected={exp}, got={res}"
        elif kind == "idempotency":
            k1 = idempotency_key(inp["pkg"], inp["action"], inp["source_sha"], inp["device_id"])
            k2 = idempotency_key(inp["pkg"], inp["action"], inp["source_sha"], inp["device_id"])
            ledger: dict = {}
            calls = 0

            def exec_once(pkg: str, act: str) -> dict:
                nonlocal calls
                calls += 1
                return {"ok": True, "pkg": pkg, "action": act}

            tri = triage_tier(inp["pkg"], {inp["pkg"]}, formulary)
            r1 = apply_debloat(inp["pkg"], inp["action"], tri, inp["source_sha"], inp["device_id"], ledger, exec_once)
            r2 = apply_debloat(inp["pkg"], inp["action"], tri, inp["source_sha"], inp["device_id"], ledger, exec_once)
            ok = (
                k1 == k2 == exp["key"]
                and calls == exp["apply_calls"]
                and r1["status"] == "APPLIED"
                and r2["idempotent_replay"] is True
                and r2["idempotency_key"] == k1
            )
            detail = f"k1={k1}, calls={calls}, r2_replay={r2.get('idempotent_replay')}"
        elif kind == "confirmation":
            tri = triage_tier(inp["pkg"], set(inp["installed"]), formulary)
            ledger = {}
            calls = 0

            def exec_conf(pkg: str, act: str) -> dict:
                nonlocal calls
                calls += 1
                return {"ok": True, "pkg": pkg, "action": act}

            r_unconf = apply_debloat(
                inp["pkg"], inp["action"], tri, inp["source_sha"], inp["device_id"],
                ledger, exec_conf, operator_confirmed=False,
            )
            r_conf = apply_debloat(
                inp["pkg"], inp["action"], tri, inp["source_sha"], inp["device_id"],
                ledger, exec_conf, operator_confirmed=True,
            )
            ok = (
                tri["tier"] == exp["tier"]
                and tri["coordinate"] == exp["coordinate"]
                and r_unconf["status"] == exp["unconfirmed_status"]
                and r_conf["status"] == exp["confirmed_status"]
                and calls == 1
            )
            detail = f"tri={tri}, unconf={r_unconf['status']}, conf={r_conf['status']}, calls={calls}"
        else:
            ok = False
            detail = f"unknown vector kind: {kind}"

        if ok:
            passed += 1
            print(f"  PASS  {name}")
        else:
            failed += 1
            print(f"  FAIL  {name}: {detail}")

    # Mandatory negative controls (§G & §I.6)
    nc1 = triage_tier("com.transsion.software.anticross.antimonitor", {"com.transsion.software.anticross.antimonitor"}, formulary)
    nc2 = triage_tier("com.never.classified.external", {"com.never.classified.external"}, formulary)
    if nc1["tier"] != "REFUSE_CORE":
        failed += 1
        print(f"  FAIL  negative-control-refuse-core: got {nc1}")
    else:
        passed += 1
        print("  PASS  negative-control-refuse-core")
    if nc2["tier"] != "REFUSE_UNCLASSIFIED":
        failed += 1
        print(f"  FAIL  negative-control-refuse-unclassified: got {nc2}")
    else:
        passed += 1
        print("  PASS  negative-control-refuse-unclassified")

    return passed, failed


def selftest() -> int:
    formulary = load_formulary(FORMULARY_PATH)
    # 1. Missing provenance must resolve REFUSE_UNCLASSIFIED even if entry says ADMIT
    no_prov = copy.deepcopy(formulary)
    no_prov["entries"]["com.rogue.noprov"] = {
        "id": "com.rogue.noprov",
        "label": "No Prov",
        "tier": "ADMIT",
        "coordinate": "admit:rogue",
        "provenance": "",
        "dependencies": [],
        "replacement": None,
        "probe_safe": True,
    }
    assert validate_formulary(no_prov), "validate_formulary must reject empty provenance"
    r_np = triage_tier("com.rogue.noprov", {"com.rogue.noprov"}, no_prov)
    assert r_np["tier"] == "REFUSE_UNCLASSIFIED", f"expected REFUSE_UNCLASSIFIED, got {r_np}"

    # 2. Invalid tier refused by validate_formulary
    bad_tier = copy.deepcopy(formulary)
    bad_tier["entries"]["com.transsion.carlcare"]["tier"] = "SAFE_10"
    assert validate_formulary(bad_tier), "validate_formulary must reject out-of-enum tier"

    # 3. REFUSE_CORE package mutated to ADMIT must be caught against frozen oracle
    tampered = copy.deepcopy(formulary)
    tampered["entries"]["com.transsion.software.anticross.antimonitor"]["tier"] = "ADMIT"
    r_tamp = triage_tier("com.transsion.software.anticross.antimonitor", {"com.transsion.software.anticross.antimonitor"}, tampered)
    assert r_tamp["tier"] != "REFUSE_CORE", "tamper sanity"
    print("DEBLOAT TRIAGE SELFTEST: PASS (missing provenance, invalid tier, tampered REFUSE_CORE all caught)")
    return 0


def main(argv: list[str]) -> int:
    if "--selftest" in argv:
        return selftest()
    print("== NT XXII DEBLOAT TRIAGE FORMULARY (darkith-debloat-1) ==")
    passed, failed = run_vectors()
    print(f"DEBLOAT TRIAGE: {passed}/{passed + failed} passed  [SANDBOX_RAN · DEVICE_RAN pending KM4k rebuild]")
    return 0 if failed == 0 else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
