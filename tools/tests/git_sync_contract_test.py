#!/usr/bin/env python3
"""Static wiring checks for the native GitSync and AndroidKeyStore delivery path.

This is a source-contract test, not a substitute for Android runtime/network/device tests.
"""
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[2]

def read(path):
    p = ROOT / path
    if not p.is_file():
        raise AssertionError(f"missing required source: {path}")
    return p.read_text(encoding="utf-8")

git_sync = read("app/src/main/java/com/darkith/transliaison/GitSync.kt")
bridge = read("app/src/main/java/com/darkith/transliaison/HomekeeperBridge.kt")
terminal = read("app/src/main/assets/homekeeper.html")
signer = read("app/src/main/java/com/darkith/transliaison/ApkSignerRunner.kt")
chimera = read("app/src/main/java/com/darkith/transliaison/ChimeraBuilder.kt")
stage = read("tools/stage_engine_inputs.sh")
clip = read("app/src/main/java/com/darkith/transliaison/ime/ClipHistory.kt")
runner = read("tools/runner/build_from_repo.sh")

checks = {
    "GitSync uses AndroidKeyStore-encrypted credentials": "AndroidKeyStore" in git_sync and "AES/GCM/NoPadding" in git_sync,
    "GitSync uses GitHub Git Database blobs/trees/commits": all(x in git_sync for x in ("/git/blobs", "/git/trees", "/git/commits", "/git/refs/heads/")),
    "GitSync refuses force-push": '.put("force", false)' in git_sync and '.put(\"force\", true)' not in git_sync,
    "GitSync detects overlap and persists retry intent": '"CONFLICT"' in git_sync and "REPOSITORY_SNAPSHOT_RETRY" in git_sync,
    "GitSync bounds files, bytes and tree truncation": all(x in git_sync for x in ("MAX_FILE", "MAX_TOTAL", "MAX_FILES", 'optBoolean("truncated"')),
    "Homekeeper exposes native GitSync methods": all(x in bridge for x in ("gitSyncConfigure", "gitSyncSnapshot", "gitSyncStatus", "fun netRun")),
    "TermKit exposes auth, sync and status commands": all(x in terminal for x in ('def("git-auth"', 'def("git-sync"', 'def("git-sync-status"')),
    "TermKit uses bounded and incremental native execution": all(x in terminal for x in ("B_.shellExecT", "B_.execBegin", "B_.execRead")),
    "Child APK signing uses AndroidKeyStore": "AndroidKeyStore" in signer and "KeyGenParameterSpec" in signer,
    "Child APK signer never loads an asset private key": 'assets.open("engine/release_key")' not in signer,
    "Child APK packager excludes obsolete signing assets": all(x in chimera for x in ("engine/release_key", "engine/release_cert")),
    "Device staging no longer generates private-key assets": "openssl req -x509" not in stage and "AndroidKeyStore" in stage,
    "Clipboard history rejects sensitive content": "if (sensitive) return" in clip and "pinned, sensitive) VALUES(?,?,0,0)" in clip,
    "Device runner requires GitSync and AndroidKeyStore": all(x in runner for x in ("GitSync.kt", "AndroidKeyStore", "B_.netRun", "B_.shellExecT", "B_.execBegin", "B_.execRead")),
}

failed = [name for name, ok in checks.items() if not ok]
for name, ok in checks.items():
    print(("PASS " if ok else "FAIL ") + name)
if failed:
    print(f"git_sync_contract_test: FAIL ({len(failed)} checks)")
    sys.exit(1)
print(f"git_sync_contract_test: PASS ({len(checks)} static source contracts; runtime remains separately unverified)")
