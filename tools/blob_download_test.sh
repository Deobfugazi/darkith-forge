#!/usr/bin/env bash
# Compiles the SHIPPING BlobCore.kt on a plain JVM (the blob:/data: download decisions of the Homekeeper WebView).
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
KOTLINC="${KOTLINC:-$(command -v kotlinc || true)}"
[ -n "$KOTLINC" ] || { echo "blob_download_test: SKIP - no kotlinc - NOT run"; exit 3; }
W="$(mktemp -d)"; trap 'rm -rf "$W"' EXIT
cp "$ROOT/app/src/main/java/com/darkith/transliaison/BlobCore.kt" "$ROOT/tools/blob_download_test.kt" "$W/"
( cd "$W" && "$KOTLINC" BlobCore.kt blob_download_test.kt -include-runtime -d t.jar 2>&1 | grep -v '^warning:' )
[ -f "$W/t.jar" ] || { echo "blob_download_test: FAIL - did not compile"; exit 1; }
java -jar "$W/t.jar"
