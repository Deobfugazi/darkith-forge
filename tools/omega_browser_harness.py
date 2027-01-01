#!/usr/bin/env python3
"""omega_browser_harness.py — v4.41-FINAL hash-bound browser proof harness.

Executes the Darkith browser security gates and headless browser suites with:
  - Strict 4-state verdict accounting (PASS / FAIL / SKIP / INDETERMINATE).
    SKIP is NEVER counted as PASS.
  - Real mutant/negative controls (gate selftests + tampered-log rejection).
  - Full raw stdout/stderr capture under proof/receipts/omega-browser-logs/.
  - SHA-256 binding of every source file, harness file, and raw log inside
    proof/receipts/omega-browser-harness.json (schema:
    darkith.omega.browser.harness.receipt/v4.41-final).
  - Explicit honesty boundaries separating SANDBOX_RAN, COMPILED, and NOT_RUN
    (physical TECNO KM4k device verification).

Usage:
  python3 tools/omega_browser_harness.py            # run suite & write receipt
  python3 tools/omega_browser_harness.py --verify   # verify digests on disk
  python3 tools/omega_browser_harness.py --selftest # prove --verify catches 1-byte tamper
"""
from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import json
import os
import platform
import re
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RECEIPT_PATH = ROOT / "proof" / "receipts" / "omega-browser-harness.json"
LOG_DIR = ROOT / "proof" / "receipts" / "omega-browser-logs"
SCHEMA_ID = "darkith.omega.browser.harness.receipt/v4.41-final"


def _iso_utc() -> str:
    tools_dir = str(ROOT / "tools")
    if tools_dir not in sys.path:
        sys.path.insert(0, tools_dir)
    import omega_time
    return omega_time.now().astimezone(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

SOURCE_FILES = [
    "app/src/main/assets/homekeeper.html",
    "app/src/main/java/com/darkith/transliaison/WebSurfaces.kt",
    "app/src/main/java/com/darkith/transliaison/HomekeeperBridge.kt",
    "app/src/main/java/com/darkith/transliaison/HomekeeperActivity.kt",
    "tools/web_surface_gate.py",
    "tools/browser_singularity_gate.py",
    "tools/private_addr_gate.py",
    "tools/test_browser_single.js",
    "tools/test_app_windows.js",
    "tools/test_browser_gate.js",
    "tools/test_web_surfaces.js",
    "tools/lib/fakebridge.js",
    "tools/lib/fakesurface.js",
    "tools/omega_browser_harness.py",
]

PLAYWRIGHT_FALLBACKS = [
    "/ms-playwright/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell",
]


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def sha256_file(path: Path) -> str:
    return sha256_bytes(path.read_bytes())


def detect_chromium() -> tuple[str | None, str]:
    env_bin = os.environ.get("PLAYWRIGHT_CHROMIUM_EXECUTABLE")
    if env_bin and Path(env_bin).is_file():
        return env_bin, "env"
    for cand in sorted(Path("/ms-playwright").glob("chromium_headless_shell-*/chrome-headless-shell-linux64/chrome-headless-shell"), reverse=True):
        if cand.is_file():
            return str(cand), "ms-playwright-headless-shell"
    for cand in PLAYWRIGHT_FALLBACKS:
        if Path(cand).is_file():
            return cand, "fallback"
    return None, "default"


def tool_version(cmd: list[str]) -> str:
    try:
        out = subprocess.check_output(cmd, stderr=subprocess.STDOUT, timeout=10)
        return out.decode("utf-8", "replace").strip().splitlines()[0]
    except Exception:
        return "MISSING"


def playwright_node_cmd(script_rel: str, chromium_bin: str | None) -> list[str]:
    if not chromium_bin:
        return ["node", script_rel]
    # Inject executablePath without modifying the test file itself.
    wrapper = (
        "const pw = require('playwright'); "
        f"const orig = pw.chromium.launch.bind(pw.chromium); "
        f"pw.chromium.launch = (opts = {{}}) => orig({{ ...opts, executablePath: {json.dumps(chromium_bin)} }}); "
        f"require({json.dumps(str(ROOT / script_rel))});"
    )
    return ["node", "-e", wrapper]


def parse_counts(stdout_text: str) -> dict[str, int] | None:
    m = re.search(r"(\d+)\s+passed,\s*(\d+)\s+failed", stdout_text)
    if m:
        return {"passed": int(m.group(1)), "failed": int(m.group(2))}
    m = re.search(r"(\d+)\s+pass,\s*(\d+)\s+fail", stdout_text)
    if m:
        return {"passed": int(m.group(1)), "failed": int(m.group(2))}
    m = re.search(r"(\d+)\s+blocked,\s*(\d+)\s+allowed", stdout_text)
    if m:
        return {"blocked_vectors": int(m.group(1)), "allowed_vectors": int(m.group(2))}
    return None


def classify_exit(code: int) -> str:
    if code == 0:
        return "PASS"
    if code == 3:
        return "SKIP"
    return "FAIL"


def run_step(
    step_id: str,
    name: str,
    kind: str,
    cmd: list[str],
    log_dir: Path,
    require_tool: str | None = None,
) -> dict:
    if require_tool and shutil.which(require_tool) is None:
        raw_out = b""
        raw_err = f"SKIP: required tool '{require_tool}' not found on PATH\n".encode("utf-8")
        out_path = log_dir / f"{step_id}.stdout.log"
        err_path = log_dir / f"{step_id}.stderr.log"
        out_path.write_bytes(raw_out)
        err_path.write_bytes(raw_err)
        return {
            "id": step_id,
            "name": name,
            "kind": kind,
            "exit_code": 3,
            "verdict": "SKIP",
            "duration_ms": 0,
            "counts": None,
            "raw_stdout": {
                "path": str(out_path.relative_to(ROOT)),
                "bytes": len(raw_out),
                "sha256": sha256_bytes(raw_out),
            },
            "raw_stderr": {
                "path": str(err_path.relative_to(ROOT)),
                "bytes": len(raw_err),
                "sha256": sha256_bytes(raw_err),
            },
        }

    t0 = time.monotonic()
    proc = subprocess.run(cmd, cwd=ROOT, capture_output=True, timeout=180)
    ms = int((time.monotonic() - t0) * 1000)

    raw_out = proc.stdout or b""
    raw_err = proc.stderr or b""
    out_path = log_dir / f"{step_id}.stdout.log"
    err_path = log_dir / f"{step_id}.stderr.log"
    out_path.write_bytes(raw_out)
    err_path.write_bytes(raw_err)

    counts = parse_counts(raw_out.decode("utf-8", "replace"))
    verdict = classify_exit(proc.returncode)
    return {
        "id": step_id,
        "name": name,
        "kind": kind,
        "exit_code": proc.returncode,
        "verdict": verdict,
        "duration_ms": ms,
        "counts": counts,
        "raw_stdout": {
            "path": str(out_path.relative_to(ROOT)),
            "bytes": len(raw_out),
            "sha256": sha256_bytes(raw_out),
        },
        "raw_stderr": {
            "path": str(err_path.relative_to(ROOT)),
            "bytes": len(raw_err),
            "sha256": sha256_bytes(raw_err),
        },
    }


def verify_receipt(receipt_path: Path, root: Path) -> tuple[bool, list[str]]:
    errors: list[str] = []
    if not receipt_path.is_file():
        return False, [f"missing receipt: {receipt_path}"]
    try:
        data = json.loads(receipt_path.read_text(encoding="utf-8"))
    except Exception as exc:
        return False, [f"invalid receipt JSON: {exc}"]

    if data.get("schema") != SCHEMA_ID:
        errors.append(f"unexpected schema: {data.get('schema')}")

    for rel, expected in (data.get("source_digests") or {}).items():
        p = root / rel
        if not p.is_file():
            errors.append(f"source file missing: {rel}")
            continue
        actual = sha256_file(p)
        if actual != expected:
            errors.append(f"source digest mismatch: {rel} expected={expected[:12]} actual={actual[:12]}")

    for run in data.get("runs") or []:
        for stream_key in ("raw_stdout", "raw_stderr"):
            meta = run.get(stream_key) or {}
            rel = meta.get("path", "")
            p = root / rel
            if not p.is_file():
                errors.append(f"log missing for {run.get('id')}.{stream_key}: {rel}")
                continue
            raw = p.read_bytes()
            if len(raw) != meta.get("bytes"):
                errors.append(f"log size mismatch for {run.get('id')}.{stream_key}: expected={meta.get('bytes')} actual={len(raw)}")
            actual = sha256_bytes(raw)
            if actual != meta.get("sha256"):
                errors.append(f"log sha256 mismatch for {run.get('id')}.{stream_key}: expected={str(meta.get('sha256'))[:12]} actual={actual[:12]}")

    comp = data.get("completeness") or {}
    runs = data.get("runs") or []
    passed = sum(1 for r in runs if r.get("verdict") == "PASS")
    failed = sum(1 for r in runs if r.get("verdict") == "FAIL")
    skipped = sum(1 for r in runs if r.get("verdict") == "SKIP")
    if (passed, failed, skipped) != (comp.get("passed"), comp.get("failed"), comp.get("skipped")):
        errors.append("completeness counters do not match run verdicts")
    if comp.get("verdict") == "PASS" and (failed > 0 or skipped > 0 or len(runs) == 0):
        errors.append("receipt falsely claims PASS with failed/skipped/empty runs")

    return len(errors) == 0, errors


def run_selftest() -> int:
    # Negative control: copy real receipt + logs into temp dir, flip 1 byte in a log,
    # confirm verify_receipt() catches the tamper, and confirm clean copy passes.
    if not RECEIPT_PATH.is_file():
        print("FAIL: selftest requires an existing receipt at proof/receipts/omega-browser-harness.json")
        return 1
    data = json.loads(RECEIPT_PATH.read_text(encoding="utf-8"))
    with tempfile.TemporaryDirectory() as td:
        tmp = Path(td)
        # Mirror source files referenced by receipt
        for rel in (data.get("source_digests") or {}):
            dst = tmp / rel
            dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(ROOT / rel, dst)
        for run in data.get("runs") or []:
            for sk in ("raw_stdout", "raw_stderr"):
                rel = run[sk]["path"]
                dst = tmp / rel
                dst.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(ROOT / rel, dst)
        tmp_receipt = tmp / RECEIPT_PATH.relative_to(ROOT)
        tmp_receipt.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(RECEIPT_PATH, tmp_receipt)

        ok_clean, errs_clean = verify_receipt(tmp_receipt, tmp)
        if not ok_clean:
            print("FAIL: clean temp copy did not verify:", errs_clean)
            return 1

        # Mutant 1: flip 1 byte in raw stdout log
        first_log = tmp / data["runs"][0]["raw_stdout"]["path"]
        blob = bytearray(first_log.read_bytes())
        if not blob:
            blob.append(0x41)
        else:
            blob[0] ^= 0x01
        first_log.write_bytes(bytes(blob))
        ok_mut1, errs_mut1 = verify_receipt(tmp_receipt, tmp)
        if ok_mut1:
            print("FAIL: tampered log was NOT rejected")
            return 1

        # Mutant 2: falsely claim PASS with skipped=1
        bad = json.loads(tmp_receipt.read_text(encoding="utf-8"))
        bad["completeness"]["skipped"] = 1
        bad["completeness"]["verdict"] = "PASS"
        bad_receipt = tmp / "bad.json"
        bad_receipt.write_text(json.dumps(bad), encoding="utf-8")
        ok_mut2, errs_mut2 = verify_receipt(bad_receipt, tmp)
        if ok_mut2:
            print("FAIL: false-green receipt (PASS with skipped=1) was NOT rejected")
            return 1

    print(f"PASS: omega_browser_harness selftest (clean=OK, log_tamper_rejected={len(errs_mut1)}, false_green_rejected={len(errs_mut2)})")
    return 0


def run_harness() -> int:
    LOG_DIR.mkdir(parents=True, exist_ok=True)
    # Remove stale logs from previous runs so directory matches receipt exactly.
    for old in LOG_DIR.glob("*.log"):
        old.unlink()

    chromium_bin, chromium_src = detect_chromium()
    source_digests: dict[str, str] = {}
    for rel in SOURCE_FILES:
        p = ROOT / rel
        if not p.is_file():
            print(f"FAIL: missing required source file: {rel}", file=sys.stderr)
            return 1
        source_digests[rel] = sha256_file(p)

    steps = [
        ("BSG-MUT", "browser_singularity_gate selftest (mutant duplicate/policy rejected)", "MUTANT_CONTROL", ["python3", "tools/browser_singularity_gate.py", "--selftest"], "python3"),
        ("BSG-LIVE", "browser_singularity_gate (real homekeeper.html: 1 policy, 1 mount, 2 entries)", "STATIC_GATE", ["python3", "tools/browser_singularity_gate.py"], "python3"),
        ("WSG-MUT", "web_surface_gate selftest (bridged/unsafe WebView mutants rejected)", "MUTANT_CONTROL", ["python3", "tools/web_surface_gate.py", "--selftest"], "python3"),
        ("WSG-LIVE", "web_surface_gate (WebSurfaces.kt + 11-method bridge parity + S10 security)", "STATIC_GATE", ["python3", "tools/web_surface_gate.py"], "python3"),
        ("LAN-SHIELD", "private_addr_gate (loopback/RFC1918/CGNAT/IPv6 blocked, public allowed)", "SECURITY_GATE", ["python3", "tools/private_addr_gate.py"], "python3"),
        ("PW-SINGLE", "test_browser_single.js (canonical URL dedupe, launcher, hostile refusal)", "SANDBOX_RAN", playwright_node_cmd("tools/test_browser_single.js", chromium_bin), "node"),
        ("PW-WINDOWS", "test_app_windows.js (window chrome, minimize/restore, task strip)", "SANDBOX_RAN", playwright_node_cmd("tools/test_app_windows.js", chromium_bin), "node"),
        ("PW-GATE", "test_browser_gate.js (sandbox policy, bridge isolation, nav guards)", "SANDBOX_RAN", playwright_node_cmd("tools/test_browser_gate.js", chromium_bin), "node"),
        ("PW-SURFACES", "test_web_surfaces.js (floating mode, pill, permissions, downloads, data: sandbox)", "SANDBOX_RAN", playwright_node_cmd("tools/test_web_surfaces.js", chromium_bin), "node"),
    ]

    runs = []
    for step_id, name, kind, cmd, req in steps:
        r = run_step(step_id, name, kind, cmd, LOG_DIR, require_tool=req)
        runs.append(r)
        cnt = ""
        if r["counts"]:
            cnt = " " + json.dumps(r["counts"])
        print(f"{r['verdict']:<4} {step_id:<12} ({r['duration_ms']}ms){cnt} — {name}")

    passed = sum(1 for r in runs if r["verdict"] == "PASS")
    failed = sum(1 for r in runs if r["verdict"] == "FAIL")
    skipped = sum(1 for r in runs if r["verdict"] == "SKIP")
    if failed > 0:
        overall = "FAIL"
        exit_code = 1
    elif skipped > 0:
        overall = "INDETERMINATE"
        exit_code = 3
    else:
        overall = "PASS"
        exit_code = 0

    receipt = {
        "schema": SCHEMA_ID,
        "standard_ids": ["DK-SG-4.41", "DK-OMEGA-ENDPOINT-FINAL"],
        "timestamp": {
            "iso_utc": _iso_utc(),
            "trust_state": "LOCAL_CLOCK_UNVERIFIED",
        },
        "environment": {
            "os": platform.system(),
            "release": platform.release(),
            "machine": platform.machine(),
            "python": tool_version(["python3", "--version"]),
            "node": tool_version(["node", "--version"]),
            "chromium_executable": chromium_bin or "playwright-default",
            "chromium_source": chromium_src,
            "physical_device_tecno_km4k": False,
        },
        "source_digests": source_digests,
        "runs": runs,
        "completeness": {
            "total": len(runs),
            "passed": passed,
            "failed": failed,
            "skipped": skipped,
            "all_mandatory_passed": overall == "PASS",
            "verdict": overall,
        },
        "honest_boundaries": {
            "SANDBOX_RAN": "Chromium headless + fake Android bridge + static & mutant source gates executed in Linux container.",
            "COMPILED_CI_REFERENCE": "GitHub Actions build-apk run 51392753000 compiled commit 2fcd1666f9590a19cbd4c515f11394b06452bfb8 (Homekeeper_OMEGA.apk, sha256 64ffd06aeb156e765ab5d877b13ce7060352bd0730f30420640fe91ecf6fb94a).",
            "NOT_RUN": [
                "DEVICE_RAN on physical TECNO KM4k (Android 15, 4 GB RAM): real camera/mic/geo runtime prompts.",
                "DEVICE_RAN native onShowFileChooser document/image upload picker inside live Android WebView.",
                "DEVICE_RAN DownloadManager disk write, notification, and Android 15 Doze behavior.",
                "Cross-engine Firefox and WebKit Playwright runs (only Chromium installed in this sandbox).",
            ],
            "stand_c_boundary": "Software executes checks and hashes logs; only physical-device receipts and Owner decision close P12/P15.",
        },
    }

    RECEIPT_PATH.parent.mkdir(parents=True, exist_ok=True)
    RECEIPT_PATH.write_text(json.dumps(receipt, indent=2) + "\n", encoding="utf-8")
    rec_sha = sha256_file(RECEIPT_PATH)
    print(f"\nOMEGA_BROWSER_HARNESS: {overall} ({passed}/{len(runs)} PASS, {failed} FAIL, {skipped} SKIP)")
    print(f"RECEIPT: {RECEIPT_PATH.relative_to(ROOT)} sha256={rec_sha}")
    return exit_code


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--verify", action="store_true", help="verify digests and completeness of existing receipt")
    ap.add_argument("--selftest", action="store_true", help="negative controls: reject tampered log and false-green receipt")
    args = ap.parse_args()
    if args.selftest:
        return run_selftest()
    if args.verify:
        ok, errs = verify_receipt(RECEIPT_PATH, ROOT)
        if ok:
            print(f"PASS: receipt verified ({RECEIPT_PATH.relative_to(ROOT)}) sha256={sha256_file(RECEIPT_PATH)}")
            return 0
        for e in errs:
            print("FAIL:", e, file=sys.stderr)
        return 1
    return run_harness()


if __name__ == "__main__":
    raise SystemExit(main())
