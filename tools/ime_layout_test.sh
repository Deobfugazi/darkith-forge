#!/usr/bin/env bash
# Compiles the SHIPPING KeyLayout.kt on a plain JVM and tests the keyboard's geometry and state machines.
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
KOTLINC="${KOTLINC:-$(command -v kotlinc || true)}"
[ -n "$KOTLINC" ] || { echo "ime_layout_test: SKIP - no kotlinc (set KOTLINC=...) - the layout was NOT run"; exit 3; }
W="$(mktemp -d)"; trap 'rm -rf "$W"' EXIT
cp "$ROOT/app/src/main/java/com/darkith/transliaison/ime/KeyLayout.kt" "$ROOT/tools/ime_layout_test.kt" "$W/"
( cd "$W" && "$KOTLINC" KeyLayout.kt ime_layout_test.kt -include-runtime -d t.jar 2>&1 | grep -v '^warning:' )
[ -f "$W/t.jar" ] || { echo "ime_layout_test: FAIL - did not compile"; exit 1; }
java -jar "$W/t.jar"
