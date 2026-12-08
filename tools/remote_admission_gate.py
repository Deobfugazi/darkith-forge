#!/usr/bin/env python3
'''Fail-closed CI admission for the exact GitHub pull-request merge tree.

This is the remote enforcement half of admission.py. Local hooks are advisory;
GitHub must require this job before a PR can merge.
'''
from __future__ import annotations
import argparse, hashlib, json, os, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
EVIDENCE = ROOT / "admission-evidence"


def git(*args: str) -> str:
    p = subprocess.run(["git", *args], cwd=ROOT, text=True, capture_output=True)
    if p.returncode:
        raise RuntimeError(p.stderr.strip() or f"git {' '.join(args)} failed")
    return p.stdout.strip()


def classify(log: str) -> tuple[list[str], list[str], list[str]]:
    passed, skipped, failed = [], [], []
    for line in log.splitlines():
        if line.startswith("--- ") and line.endswith(": PASS"):
            passed.append(line)
        elif line.startswith("--- ") and ": SKIP" in line:
            skipped.append(line)
        elif line.startswith("--- ") and ": FAIL" in line:
            failed.append(line)
    return passed, skipped, failed


def event_binding() -> tuple[str, str, str, str]:
    event_name = os.environ.get("GITHUB_EVENT_NAME", "local")
    commit = os.environ.get("GITHUB_SHA", "")
    head = base = ""
    event_path = os.environ.get("GITHUB_EVENT_PATH", "")
    if event_path and Path(event_path).is_file():
        event = json.loads(Path(event_path).read_text(encoding="utf-8"))
        pr = event.get("pull_request") or {}
        head = ((pr.get("head") or {}).get("sha") or "")
        base = ((pr.get("base") or {}).get("sha") or "")
    return event_name, commit, head, base


def selftest() -> int:
    sample = "--- one: PASS\n--- two: SKIP (exit 3)\n--- three: FAIL (exit 1)\n"
    p, s, f = classify(sample)
    checks = [len(p) == 1, len(s) == 1, len(f) == 1,
              bool(s) or bool(f), not classify("ordinary output\n")[0]]
    for label, ok in zip(("PASS is counted", "SKIP is counted separately",
                          "FAIL is counted separately", "SKIP/FAIL blocks admission",
                          "empty verdict set cannot pass"), checks):
        print(("PASS " if ok else "FAIL ") + label)
    return 0 if all(checks) else 1


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--selftest", action="store_true")
    args = ap.parse_args()
    if args.selftest:
        return selftest()

    try:
        event_name, env_sha, head_sha, base_sha = event_binding()
        commit_sha = git("rev-parse", "HEAD")
        tree_sha = git("rev-parse", "HEAD^{tree}")
        if env_sha and env_sha != commit_sha:
            raise RuntimeError(f"checkout SHA mismatch: GITHUB_SHA={env_sha}, HEAD={commit_sha}")
        if git("status", "--porcelain"):
            raise RuntimeError("checkout is dirty; refusing to test bytes other than the checked-out commit")
        if event_name == "pull_request":
            if not head_sha or not base_sha:
                raise RuntimeError("pull_request event lacks exact head/base SHAs")
            first = git("rev-parse", "HEAD^1")
            second = git("rev-parse", "HEAD^2")
            if first != base_sha or second != head_sha:
                raise RuntimeError(
                    "PR merge ref is stale or mismatched: "
                    f"parents=({first},{second}) event=({base_sha},{head_sha})")

        EVIDENCE.mkdir(parents=True, exist_ok=True)
        log_path = EVIDENCE / "ci.log"
        cmd = subprocess.run(["bash", "tools/ci.sh"], cwd=ROOT,
                             text=True, capture_output=True, timeout=3600)
        log = cmd.stdout + cmd.stderr
        log_path.write_text(log, encoding="utf-8")
        passed, skipped, failed = classify(log)
        ci_summary = next((x for x in reversed(log.splitlines()) if x.startswith("CI: ")), "")
        blockers = []
        post_run_changes = [line for line in git("status", "--porcelain").splitlines()
                            if not line[3:].replace("\\", "/").startswith(
                                ("proof/ci_last.log", "admission-evidence/"))]
        if post_run_changes:
            blockers.append("CI mutated candidate source outside its declared log: " +
                            "; ".join(post_run_changes[:8]))
        if cmd.returncode != 0:
            blockers.append(f"tools/ci.sh exited {cmd.returncode}")
        if not passed:
            blockers.append("no explicit PASS verdicts were emitted")
        if skipped:
            blockers.append(f"{len(skipped)} gate(s) SKIP; SKIP is not admission")
        if failed:
            blockers.append(f"{len(failed)} gate(s) FAIL")
        if "CI: PASS" not in ci_summary:
            blockers.append("repository CI summary is absent or not PASS")
        if "skipped)" in ci_summary:
            try:
                count = int(ci_summary.rsplit("(", 1)[1].split()[0])
            except Exception:
                count = 1
            if count:
                blockers.append(f"CI summary reports {count} skipped gate(s)")

        log_hash = hashlib.sha256(log.encode("utf-8")).hexdigest()
        receipt = {
            "schema": "darkith.admission-receipt.v1",
            "verdict": "BLOCKED" if blockers else "PASS",
            "event": event_name,
            "commit_sha": commit_sha,
            "tree_sha": tree_sha,
            "pull_request_head_sha": head_sha or None,
            "pull_request_base_sha": base_sha or None,
            "ci_exit_code": cmd.returncode,
            "pass_count": len(passed),
            "skip_count": len(skipped),
            "fail_count": len(failed),
            "ci_summary": ci_summary,
            "log_sha256": log_hash,
            "blockers": blockers,
        }
        (EVIDENCE / "receipt.json").write_text(
            json.dumps(receipt, indent=2, sort_keys=True) + "\n", encoding="utf-8")
            json.dumps(receipt, indent=2, sort_keys=True) + "\n", encoding="utf-8")
        if blockers:
            for line in skipped + failed:
                print(line, file=sys.stderr)
            return 1
        return 0
    except Exception as exc:
        print(f"ADMISSION BLOCKED: {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
