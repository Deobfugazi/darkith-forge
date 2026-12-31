#!/usr/bin/env python3
"""prime_directive_gate.py — spine-integrated gate for The Prime Directive Blueprint.

Implements (inside the existing SAVF spine, never as a standalone dashboard silo):
  1. Workflow bypass seal verification (D-29, D-29b, D-30) against .github/workflows/*.yml
  2. F10 timestamp & ratchet integrity (stall_onset / closure_receipt / receipt_sha)
  3. Constraint ontology (given-enforced / given-contested / assumed-by-convention / assumed-by-habit)
     and R1-R4 reclassification coding validation
  4. Hardware venue honesty (ZR V01 residuals cannot close without DEVICE_RAN receipt)
  5. Owner decision gate integrity (P15 and lambda_weighted weights stay OWNER_DECISION_PENDING)
  6. ZS-10 timestamped sub-defect episode enumeration check
  7. Censored survival lambda_forge hazard calculator, separate gate-failure rate,
     R4 grinding tripwire, stationarity check, and MUST #92 trend test across dated runs

Read-only by default so CI never dirties the tree.
Usage:
  python3 tools/prime_directive_gate.py            # run all checks (read-only)
  python3 tools/prime_directive_gate.py --report   # emit JSON report
  python3 tools/prime_directive_gate.py --selftest # prove positive + negative controls
"""
from __future__ import annotations

import copy
import datetime as dt
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
LEDGER_PATH = ROOT / "proof" / "prime_directive_ledger.json"
AUTO_MERGE_PATH = ROOT / ".github" / "workflows" / "auto-merge.yml"
BUILD_APK_PATH = ROOT / ".github" / "workflows" / "build-apk.yml"

VALID_STATUS = {"OPEN", "PATCHED-UNVERIFIED", "CLOSED"}
VALID_CONSTRAINT_CLASS = {
    "given-enforced",
    "given-contested",
    "assumed-by-convention",
    "assumed-by-habit",
}
VALID_RECLASS = {"R1", "R2", "R3", "R4"}
ISO_UTC_RE = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$")


def parse_ts(val: object) -> dt.datetime | None:
    if not isinstance(val, str) or not ISO_UTC_RE.match(val):
        return None
    try:
        return dt.datetime.strptime(val, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=dt.timezone.utc)
    except ValueError:
        return None


def _yaml_job_block(text: str, job_name: str) -> str:
    """Extract a top-level job block under `jobs:` without external YAML deps."""
    lines = text.splitlines()
    in_jobs = False
    in_target = False
    buf: list[str] = []
    for line in lines:
        if re.match(r"^jobs:\s*$", line):
            in_jobs = True
            continue
        if in_jobs and re.match(r"^[A-Za-z0-9_-]+:", line):
            break
        if not in_jobs:
            continue
        m = re.match(r"^  ([A-Za-z0-9_-]+):\s*$", line)
        if m:
            if in_target:
                break
            if m.group(1) == job_name:
                in_target = True
                buf.append(line)
            continue
        if in_target:
            buf.append(line)
    return "\n".join(buf)


def check_workflows(auto_merge_text: str, build_apk_text: str) -> list[str]:
    errs: list[str] = []
    tests_job = _yaml_job_block(auto_merge_text, "tests")
    if not tests_job:
        errs.append("D-29: auto-merge.yml missing jobs.tests")
    else:
        if "fetch-depth: 0" not in tests_job:
            errs.append("D-29: auto-merge.yml tests job missing fetch-depth: 0")
        has_npm = ("npm ci" in tests_job) or ("npm install" in tests_job)
        if not has_npm:
            errs.append("D-29: auto-merge.yml tests job missing npm ci / npm install")

    bp_job = _yaml_job_block(auto_merge_text, "gameplay_blueprint_delivery")
    if not bp_job:
        errs.append("D-29b: auto-merge.yml missing jobs.gameplay_blueprint_delivery")
    else:
        needs_ok = bool(re.search(r"^\s{4}needs:\s*(tests|\[\s*tests\s*\]|-\s*tests)", bp_job, re.M))
        if not needs_ok:
            errs.append("D-29b: auto-merge.yml gameplay_blueprint_delivery missing needs: tests")

    if not re.search(r"^\s{2}actions:\s*read\b", build_apk_text, re.M):
        errs.append("D-30: build-apk.yml missing permissions.actions: read")
    m_build = re.search(r'^\s*bash\s+["\']?build&install\.sh', build_apk_text, re.M)
    m_ci = re.search(r"^\s*[^#\n]*\bgh\s+run\s+list\b", build_apk_text, re.M)
    if m_ci is None:
        errs.append("D-30: build-apk.yml missing same-commit gh run list CI-success gate")
    elif m_build is not None and m_ci.start() > m_build.start():
        errs.append("D-30: build-apk.yml runs build before same-commit CI-success gate")
    if "--commit" not in build_apk_text or "conclusion" not in build_apk_text:
        errs.append("D-30: build-apk.yml CI gate must bind exact commit SHA and check conclusion")
    return errs


def validate_ledger(data: dict) -> list[str]:
    errs: list[str] = []
    as_of = parse_ts(data.get("as_of"))
    if as_of is None:
        errs.append("F10: ledger missing valid ISO-8601 UTC as_of timestamp")

    entries = data.get("entries")
    if not isinstance(entries, list) or not entries:
        errs.append("schema: entries must be a non-empty list")
        return errs

    seen_ids: set[str] = set()
    for e in entries:
        eid = e.get("id", "<missing>")
        if eid in seen_ids:
            errs.append(f"schema: duplicate entry id {eid}")
        seen_ids.add(eid)

        status = e.get("status")
        if status not in VALID_STATUS:
            errs.append(f"schema: {eid} invalid status {status!r}")
        cc = e.get("constraint_class")
        if cc not in VALID_CONSTRAINT_CLASS:
            errs.append(f"ontology: {eid} invalid constraint_class {cc!r}")
        rc = e.get("reclass_code")
        if rc not in VALID_RECLASS:
            errs.append(f"ontology: {eid} invalid reclass_code {rc!r}")

        onset = parse_ts(e.get("stall_onset"))
        if onset is None:
            errs.append(f"F10: {eid} missing valid ISO-8601 UTC stall_onset")
            continue

        closed_raw = e.get("closure_receipt")
        closed_ts = parse_ts(closed_raw) if closed_raw is not None else None
        if closed_raw is not None and closed_ts is None:
            errs.append(f"F10: {eid} invalid ISO-8601 UTC closure_receipt")
        if closed_ts is not None and closed_ts < onset:
            errs.append(f"F10: {eid} closure_receipt precedes stall_onset")

        sha = e.get("receipt_sha")
        gate = e.get("gate")
        if status == "CLOSED":
            if closed_ts is None or not (isinstance(sha, str) and len(sha.strip()) >= 7):
                errs.append(f"clause4: {eid} marked CLOSED without closure_receipt and receipt_sha")
            if not (isinstance(gate, str) and gate.strip()):
                errs.append(f"clause3: {eid} marked CLOSED without gate")
            if e.get("venue") == "V01" and e.get("venue_evidence") != "DEVICE_RAN":
                errs.append(f"NEVER#18: {eid} V01 hardware residual CLOSED without DEVICE_RAN evidence")
        elif status == "OPEN":
            if closed_raw is not None or sha is not None:
                errs.append(f"F10: {eid} marked OPEN must not carry closure_receipt/receipt_sha")
        elif status == "PATCHED-UNVERIFIED":
            if closed_raw is not None or sha is not None:
                errs.append(f"clause4: {eid} PATCHED-UNVERIFIED must not carry closure_receipt/receipt_sha")

    owner = data.get("owner_decision_gate") or {}
    lw = owner.get("lambda_weighted") or {}
    if lw.get("weights") is not None and not lw.get("owner_signed"):
        errs.append("MUST#56: lambda_weighted weights computed without owner_signed=true")
    if owner.get("p15_status") == "ADMITTED" and not owner.get("p15_owner_signed"):
        errs.append("P15: self-issued admission without p15_owner_signed=true")

    zs = data.get("zs_10_umbrella") or {}
    sub = zs.get("sub_defects")
    if not isinstance(sub, list) or not sub:
        errs.append("ZS-10: sub_defects enumeration must be a non-empty list")
    else:
        for s in sub:
            if parse_ts(s.get("stall_onset")) is None:
                errs.append(f"ZS-10/F10: sub-defect {s.get('id', '?')} missing valid stall_onset")
            if s.get("status") not in VALID_STATUS:
                errs.append(f"ZS-10: sub-defect {s.get('id', '?')} invalid status")
        if zs.get("status") == "CLOSED" and any(s.get("status") != "CLOSED" for s in sub):
            errs.append("ZS-10: umbrella marked CLOSED while sub-defects remain unclosed")

    return errs


def compute_metrics(data: dict) -> dict:
    as_of = parse_ts(data["as_of"])
    assert as_of is not None
    entries = data["entries"]

    events = 0
    censored = 0
    open_count = 0
    stalled_hours = 0.0
    closed_durations: list[tuple[dt.datetime, float]] = []
    reclass_counts = {"R1": 0, "R2": 0, "R3": 0, "R4": 0}
    zr_open = 0

    for e in entries:
        onset = parse_ts(e["stall_onset"])
        assert onset is not None
        status = e["status"]
        reclass_counts[e["reclass_code"]] += 1
        if e.get("venue") == "V01" and status != "CLOSED":
            zr_open += 1
        if status == "CLOSED":
            end_ts = parse_ts(e["closure_receipt"])
            assert end_ts is not None
            dur = max(0.0, (end_ts - onset).total_seconds() / 3600.0)
            events += 1
            stalled_hours += dur
            closed_durations.append((end_ts, dur))
        elif status == "PATCHED-UNVERIFIED":
            dur = max(0.0, (as_of - onset).total_seconds() / 3600.0)
            censored += 1
            stalled_hours += dur
        else:
            dur = max(0.0, (as_of - onset).total_seconds() / 3600.0)
            open_count += 1
            stalled_hours += dur

    lambda_forge = (events / stalled_hours) if stalled_hours > 0 else None

    gate_failures = data.get("gate_failures") or []
    gate_failure_rate = (len(gate_failures) / stalled_hours) if stalled_hours > 0 else None

    grinding_alerts: list[str] = []
    for g in data.get("grinding_history") or []:
        if int(g.get("d_count_delta", 0)) > 0 and int(g.get("receipt_delta", 0)) == 0:
            grinding_alerts.append(str(g.get("pass_id", "unknown")))

    stat_cfg = data.get("stationarity") or {}
    min_ev = int(stat_cfg.get("min_closed_events", 4))
    if len(closed_durations) < min_ev:
        stationarity_state = "PATCHED-UNVERIFIED"
        stationarity_reason = f"insufficient closed events ({len(closed_durations)}/{min_ev}); tier C/D"
    else:
        closed_durations.sort(key=lambda x: x[0])
        mid = len(closed_durations) // 2
        early_mean = sum(d for _, d in closed_durations[:mid]) / max(1, mid)
        late_mean = sum(d for _, d in closed_durations[mid:]) / max(1, len(closed_durations) - mid)
        ratio = (late_mean / early_mean) if early_mean > 0 else 1.0
        if 0.5 <= ratio <= 2.0:
            stationarity_state = "STATIONARY"
            stationarity_reason = f"early/late mean ratio={ratio:.2f}"
        else:
            stationarity_state = "NON-STATIONARY"
            stationarity_reason = f"early/late mean ratio={ratio:.2f} outside [0.5, 2.0]"

    trend_cfg = data.get("must_92_trend") or {}
    green_runs = [
        r for r in (trend_cfg.get("runs") or [])
        if r.get("status") == "PASS" and isinstance(r.get("median_stall_to_receipt_hours"), (int, float))
    ]
    green_runs.sort(key=lambda r: str(r.get("date", "")))
    if len(green_runs) < int(trend_cfg.get("min_green_runs", 2)):
        trend_state = "PATCHED-UNVERIFIED"
        trend_detail = f"insufficient green dated runs ({len(green_runs)}/{trend_cfg.get('min_green_runs', 2)})"
    else:
        first_m = float(green_runs[0]["median_stall_to_receipt_hours"])
        last_m = float(green_runs[-1]["median_stall_to_receipt_hours"])
        if last_m < first_m:
            trend_state = "CONFIRMED"
            trend_detail = f"median stall-to-receipt shrank {first_m:.2f}h -> {last_m:.2f}h"
        else:
            trend_state = "FALSIFIED"
            trend_detail = f"median stall-to-receipt did not shrink ({first_m:.2f}h -> {last_m:.2f}h)"

    zs = data.get("zs_10_umbrella") or {}
    sub = zs.get("sub_defects") or []

    return {
        "events_closed": events,
        "censored_patched_unverified": censored,
        "open_no_event": open_count,
        "total_stalled_hours": round(stalled_hours, 4),
        "lambda_forge_per_hour": round(lambda_forge, 8) if lambda_forge is not None else None,
        "gate_failures_count": len(gate_failures),
        "gate_failure_rate_per_hour": round(gate_failure_rate, 8) if gate_failure_rate is not None else None,
        "reclass_counts": reclass_counts,
        "grinding_alerts": grinding_alerts,
        "stationarity_state": stationarity_state,
        "stationarity_reason": stationarity_reason,
        "must_92_trend_state": trend_state,
        "must_92_trend_detail": trend_detail,
        "zr_v01_open": zr_open,
        "zs_enumerated_sub_defects": len(sub),
        "zs_status": zs.get("status"),
        "owner_p15_status": (data.get("owner_decision_gate") or {}).get("p15_status"),
        "lambda_weighted_status": ((data.get("owner_decision_gate") or {}).get("lambda_weighted") or {}).get("status"),
    }


def selftest() -> int:
    ok_all = True

    def check(name: str, cond: bool, detail: str = "") -> None:
        nonlocal ok_all
        if not cond:
            ok_all = False
        mark = "ok  " if cond else "FAIL"
        suffix = f" ({detail})" if detail else ""
        print(f"  {mark} {name}{suffix}")

    base = json.loads(LEDGER_PATH.read_text(encoding="utf-8"))
    auto_txt = AUTO_MERGE_PATH.read_text(encoding="utf-8")
    apk_txt = BUILD_APK_PATH.read_text(encoding="utf-8")

    # Positive control: live workflows + ledger pass validation
    check("live workflows sealed (D-29/D-29b/D-30)", not check_workflows(auto_txt, apk_txt))
    check("live ledger schema + F10 valid", not validate_ledger(base))

    # Negative 1: missing stall_onset timestamp
    m1 = copy.deepcopy(base)
    m1["entries"][0]["stall_onset"] = None
    check("NC1 missing stall_onset refused (F10)", any("F10" in e for e in validate_ledger(m1)))

    # Negative 2: counterfeit CLOSED without receipt_sha
    m2 = copy.deepcopy(base)
    m2["entries"][0]["status"] = "CLOSED"
    m2["entries"][0]["closure_receipt"] = "2026-12-31T19:00:00Z"
    m2["entries"][0]["receipt_sha"] = None
    check("NC2 counterfeit CLOSED without receipt_sha refused", any("clause4" in e for e in validate_ledger(m2)))

    # Negative 3: closure_receipt precedes stall_onset
    m3 = copy.deepcopy(base)
    m3["entries"][0]["status"] = "CLOSED"
    m3["entries"][0]["closure_receipt"] = "2020-01-01T00:00:00Z"
    m3["entries"][0]["receipt_sha"] = "deadbeef"
    check("NC3 backward closure_receipt refused (F10)", any("precedes" in e for e in validate_ledger(m3)))

    # Negative 4: R4 grinding fixture detected
    m4 = copy.deepcopy(base)
    m4["grinding_history"].append({"pass_id": "SYNTH-GRIND", "d_count_delta": 3, "receipt_delta": 0})
    r4 = compute_metrics(m4)
    check("NC4 R4 grinding tripwire fires", "SYNTH-GRIND" in r4["grinding_alerts"])

    # Negative 5: gate_failures never inflate lambda_forge events
    m5 = copy.deepcopy(base)
    m5["gate_failures"].append({"id": "GF-TEST", "defect_id": "D-12", "recorded_at": "2026-12-31T19:50:00Z", "reason": "x", "status": "LOGGED"})
    r_base = compute_metrics(base)
    r5 = compute_metrics(m5)
    check("NC5 gate_failures logged apart from lambda_forge", r5["events_closed"] == r_base["events_closed"] and r5["gate_failures_count"] == r_base["gate_failures_count"] + 1)

    # Negative 6: tampered auto-merge missing needs: tests
    bad_am = auto_txt.replace("    needs: tests\n", "")
    check("NC6 auto-merge missing needs: tests refused (D-29b)", any("D-29b" in e for e in check_workflows(bad_am, apk_txt)))

    # Negative 7: tampered build-apk missing gh run list
    bad_apk = apk_txt.replace("gh run list", "echo skipped")
    check("NC7 build-apk missing CI admission gate refused (D-30)", any("D-30" in e for e in check_workflows(auto_txt, bad_apk)))

    # Negative 8: MUST #92 trend distinguishes shrinking vs growing vs insufficient
    m8_shrink = copy.deepcopy(base)
    m8_shrink["must_92_trend"]["runs"] = [
        {"date": "2026-12-01", "status": "PASS", "median_stall_to_receipt_hours": 10.0},
        {"date": "2026-12-02", "status": "PASS", "median_stall_to_receipt_hours": 4.0},
    ]
    m8_grow = copy.deepcopy(base)
    m8_grow["must_92_trend"]["runs"] = [
        {"date": "2026-12-01", "status": "PASS", "median_stall_to_receipt_hours": 4.0},
        {"date": "2026-12-02", "status": "PASS", "median_stall_to_receipt_hours": 8.0},
    ]
    check(
        "NC8 MUST #92 trend test shrinking/growing/insufficient",
        r_base["must_92_trend_state"] == "PATCHED-UNVERIFIED"
        and compute_metrics(m8_shrink)["must_92_trend_state"] == "CONFIRMED"
        and compute_metrics(m8_grow)["must_92_trend_state"] == "FALSIFIED",
    )

    # Negative 9: V01 hardware residual CLOSED without DEVICE_RAN refused
    m9 = copy.deepcopy(base)
    zr = next(e for e in m9["entries"] if e["id"] == "ZR-1")
    zr["status"] = "CLOSED"
    zr["closure_receipt"] = "2026-12-31T19:00:00Z"
    zr["receipt_sha"] = "abc1234"
    zr["venue_evidence"] = "SANDBOX_RAN"
    check("NC9 V01 CLOSED without DEVICE_RAN refused (NEVER#18)", any("NEVER#18" in e for e in validate_ledger(m9)))

    print("PRIME_DIRECTIVE_GATE SELFTEST: " + ("PASS (2 positive + 9 negative controls)" if ok_all else "FAIL"))
    return 0 if ok_all else 1


def main(argv: list[str]) -> int:
    if "--selftest" in argv:
        return selftest()

    if not LEDGER_PATH.is_file():
        print(f"PRIME_DIRECTIVE_GATE: FAIL — missing {LEDGER_PATH}")
        return 1
    if not AUTO_MERGE_PATH.is_file() or not BUILD_APK_PATH.is_file():
        print("PRIME_DIRECTIVE_GATE: SKIP — workflow files missing")
        return 3

    auto_txt = AUTO_MERGE_PATH.read_text(encoding="utf-8")
    apk_txt = BUILD_APK_PATH.read_text(encoding="utf-8")
    data = json.loads(LEDGER_PATH.read_text(encoding="utf-8"))

    errs = check_workflows(auto_txt, apk_txt) + validate_ledger(data)
    if errs:
        print(f"PRIME_DIRECTIVE_GATE: FAIL ({len(errs)} defect(s)):")
        for err in errs:
            print("  - " + err)
        return 1

    metrics = compute_metrics(data)
    if "--report" in argv:
        print(json.dumps(metrics, indent=2))
        return 0

    print(
        "PRIME_DIRECTIVE_GATE: PASS — "
        f"workflows=SEALED(D-29,D-29b,D-30) "
        f"events={metrics['events_closed']} "
        f"censored={metrics['censored_patched_unverified']} "
        f"open={metrics['open_no_event']} "
        f"stalled_h={metrics['total_stalled_hours']} "
        f"lambda_forge={metrics['lambda_forge_per_hour']} "
        f"gate_failures={metrics['gate_failures_count']} "
        f"grinding_alerts={len(metrics['grinding_alerts'])} "
        f"stationarity={metrics['stationarity_state']} "
        f"must92={metrics['must_92_trend_state']} "
        f"zs_enum={metrics['zs_enumerated_sub_defects']}({metrics['zs_status']}) "
        f"zr_v01_open={metrics['zr_v01_open']} "
        f"p15={metrics['owner_p15_status']} "
        f"lambda_weighted={metrics['lambda_weighted_status']}"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
