#!/usr/bin/env bash
# Compiles the SHIPPING keyboard logic (Elrp.kt + ImeLogic.kt) on a plain JVM and tests its decisions.
# Needs kotlinc + java + an android.jar (compile-time constants only; no Android runtime is used).
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
KOTLINC="${KOTLINC:-$(command -v kotlinc || true)}"
[ -n "$KOTLINC" ] || { echo "ime_logic_test: SKIP - no kotlinc (set KOTLINC=...) - the keyboard logic was NOT run"; exit 3; }
AJ="${ANDROID_JAR:-}"
for c in "$AJ" "${PREFIX:-/usr}/opt/android-sdk/platforms/android-34/android.jar" "$HOME/android.jar" /tmp/kt/android.jar; do
  [ -n "$c" ] && [ -r "$c" ] && { AJ="$c"; break; }
done
[ -r "${AJ:-}" ] || { echo "ime_logic_test: SKIP - no android.jar (set ANDROID_JAR=...) - the keyboard logic was NOT run"; exit 3; }
W="$(mktemp -d)"; trap 'rm -rf "$W"' EXIT
D="$ROOT/app/src/main/java/com/darkith/transliaison/ime"
cp "$D/Elrp.kt" "$D/ImeLogic.kt" "$ROOT/tools/ime_logic_test.kt" "$W/"
( cd "$W" && "$KOTLINC" -cp "$AJ" Elrp.kt ImeLogic.kt ime_logic_test.kt -include-runtime -d t.jar 2>&1 | grep -v '^warning:' )
[ -f "$W/t.jar" ] || { echo "ime_logic_test: FAIL - did not compile"; exit 1; }
java -jar "$W/t.jar"
