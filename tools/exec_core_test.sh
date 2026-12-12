#!/usr/bin/env bash
# Compiles the SHIPPING ExecCore.kt on a plain JVM and exercises it against real processes.
# Needs kotlinc + java (the same toolchain the build uses). Exit 0 = every check passed.
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
KOTLINC="${KOTLINC:-$(command -v kotlinc || true)}"
[ -n "$KOTLINC" ] || { echo "exec_core_test: SKIP - no kotlinc (set KOTLINC=/path/to/kotlinc) - the exec engine was NOT run"; exit 3; }
W="$(mktemp -d)"; trap 'rm -rf "$W"' EXIT
cp "$ROOT/app/src/main/java/com/darkith/transliaison/ExecCore.kt" "$ROOT/app/src/main/java/com/darkith/transliaison/BoundedExec.kt" "$W/"
cp "$ROOT/tools/exec_core_test.kt" "$W/"
( cd "$W" && "$KOTLINC" ExecCore.kt BoundedExec.kt exec_core_test.kt -include-runtime -d t.jar 2>&1 | grep -v '^warning:' ) 
[ -f "$W/t.jar" ] || { echo "exec_core_test: FAIL - did not compile"; exit 1; }
java -jar "$W/t.jar"
