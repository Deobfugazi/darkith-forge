#!/usr/bin/env bash
# gate.sh — the orchestration apparatus proves itself, or CI goes red.
#
# Every component here exists because a specific defect shipped. A gate that is not
# run is a note (SPI-15), so this script runs each apparatus against real processes and
# fails closed. Wire it into tools/ci.sh; do not add an apparatus without a line here.
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT" || exit 1
fail=0
run() {
  printf '\n== %s ==\n' "$1"; shift
  if "$@"; then :; else printf 'GATE FAILED: %s\n' "$*"; fail=1; fi
}

run "lease: exclusion, fencing, crash release" python3 tools/orchestration/test_lease.py
run "claim gate: refuses an unevidenced PASS" python3 tools/orchestration/test_claim_gate.py
run "hooks.json is valid and references real scripts" python3 tools/orchestration/test_hooks.py
run "kernel: claims, liveness, fencing, guard, wombat, receipt, land" \
  python3 tools/orchestration/test_kernel.py
run "shadow attribution + verified worktree isolation" \
  python3 tools/orchestration/test_shadow_worktree.py
run "fanout: bounded concurrency, TIMEOUT is never PASS" \
  python3 tools/orchestration/test_fanout.py

if [ -f app-signed.apk ]; then
  run "apk parity: the artifact matches the source" \
    python3 tools/orchestration/apk_parity.py app-signed.apk \
      --require fileList --require shellExecT --require HkFileProvider
else
  printf '\n== apk parity ==\n  SKIP: no app-signed.apk on disk (SKIP is not PASS)\n'
fi

printf '\n'
if [ "$fail" -ne 0 ]; then echo "ORCHESTRATION GATE: FAIL"; exit 1; fi
echo "ORCHESTRATION GATE: PASS"
