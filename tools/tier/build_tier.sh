#!/usr/bin/env bash
# Rebuild the Tier 1/2 launchers as static linux/arm64 executables and write tools/tier/MANIFEST.json.
# Output lands in app/src/main/jniLibs/arm64-v8a/lib*.so (Android only execs from nativeLibraryDir; W^X).
# Needs Go >= 1.22 and module access (GOPROXY). Build is reproducible: -trimpath, no buildid, no cgo.
set -euo pipefail
cd "$(dirname "$0")"
OUT="${OUT:-../../app/src/main/jniLibs/arm64-v8a}"
mkdir -p "$OUT"
export CGO_ENABLED=0 GOOS=linux GOARCH=arm64 GOFLAGS=-mod=mod
for t in js:libgoja lua:liblua wasm:libwazero; do
  go build -trimpath -ldflags="-s -w -buildid=" -o "$OUT/${t##*:}.so" "./${t%%:*}"
done
python3 ../tier_gate.py --write-manifest
echo "tier build: ok"; python3 ../tier_gate.py
