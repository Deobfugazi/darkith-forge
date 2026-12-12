#!/usr/bin/env bash
# Compiles the SHIPPING GitSync.kt on a plain JVM and runs clone/status/push/pull/conflict/safety checks
# against a local mock of the GitHub REST API. It does NOT talk to github.com.
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
KOTLINC="${KOTLINC:-$(command -v kotlinc || true)}"
[ -n "$KOTLINC" ] || { echo "git_sync_test: SKIP - no kotlinc (set KOTLINC=...) - the sync core was NOT run"; exit 3; }
W="$(mktemp -d)"; trap 'rm -rf "$W"' EXIT
cp "$ROOT/app/src/main/java/com/darkith/transliaison/GitSync.kt" "$ROOT/tools/git_sync_test.kt" "$W/"
( cd "$W" && "$KOTLINC" GitSync.kt git_sync_test.kt -include-runtime -d t.jar 2>&1 | grep -v '^warning:' )
[ -f "$W/t.jar" ] || { echo "git_sync_test: FAIL - did not compile"; exit 1; }
java -jar "$W/t.jar"
