#!/bin/sh
# RUN-ME-ONCE.sh — the real one shot.
# Fetches the keyboard bundle from the branch, finds the Forge toolchain on the
# device, wires PATH/ANDROID_JAR, then runs build_keyboard_oneshot.sh with
# ON_DEVICE=1: parse -> compile -> dex -> package -> zipalign -> sign -> verify
# -> install -> set default keyboard. Fail-closed at every step.

set -u
fail() { echo "DEFICIT: $1" >&2; exit 1; }

BASE=/sdcard/Download/darkith-kb
BRANCH=darkith-keyboard-mvp
ZIP="https://codeload.github.com/Deobfugazi/darkith-forge/zip/$BRANCH"

# ---- 1. fetch + extract (only once; rerun reuses the bundle) ----
mkdir -p "$BASE" || fail "cannot create $BASE"
cd "$BASE" || fail "cannot cd $BASE"

if [ ! -d "$BASE/bundle" ] || [ -z "$(find "$BASE/bundle" -maxdepth 3 -type d -name keyboard 2>/dev/null | head -n 1)" ]; then
  echo "[1/4] downloading bundle..."
  rm -rf bundle; mkdir bundle || fail "cannot create bundle dir"
  if command -v curl >/dev/null 2>&1; then
    curl -fsSL -o kb.zip "$ZIP" || fail "curl download failed"
  elif command -v wget >/dev/null 2>&1; then
    wget -q -O kb.zip "$ZIP" || fail "wget download failed"
  elif command -v busybox >/dev/null 2>&1 && busybox wget -O kb.zip "$ZIP" 2>/dev/null; then
    :
  else
    fail "no downloader (curl/wget/busybox). Download $ZIP in the browser, place at $BASE/kb.zip, rerun."
  fi
  [ -s kb.zip ] || fail "download produced an empty kb.zip"
  echo "[2/4] extracting..."
  if command -v unzip >/dev/null 2>&1; then
    (cd bundle && unzip -q ../kb.zip) || fail "unzip failed"
  elif command -v busybox >/dev/null 2>&1; then
    (cd bundle && busybox unzip -q ../kb.zip) || fail "busybox unzip failed"
  elif command -v jar >/dev/null 2>&1; then
    (cd bundle && jar xf ../kb.zip) || fail "jar extract failed"
  else
    fail "no extractor (unzip/busybox/jar)"
  fi
  find "$BASE/bundle" -maxdepth 3 -type d -name keyboard | grep -q . || fail "keyboard/ not found in archive"
else
  echo "[1/4] bundle already present, reusing"
fi

KB=$(find "$BASE/bundle" -maxdepth 3 -type d -name keyboard 2>/dev/null | head -n 1)
[ -n "$KB" ] || fail "keyboard/ directory not found under $BASE/bundle"

# ---- 2. toolchain discovery: find every required binary on the device ----
echo "[3/4] locating toolchain..."
for t in aapt2 kotlinc d8 zipalign apksigner java keytool zip; do
  if ! command -v "$t" >/dev/null 2>&1; then
    HIT=$(find /sdcard /data/local/tmp "$HOME" -maxdepth 5 -type f -name "$t" 2>/dev/null | head -n 1)
    [ -n "$HIT" ] || fail "required tool '$t' is neither on PATH nor on this device"
    chmod +x "$HIT" 2>/dev/null
    export PATH="$PATH:$(dirname "$HIT")"
    echo "  found $t -> $HIT"
  fi
done

AJ="${ANDROID_JAR:-}"
[ -n "$AJ" ] || AJ=$(find /sdcard /data/local/tmp "$HOME" -maxdepth 7 -name android.jar -path '*android-34*' 2>/dev/null | head -n 1)
[ -n "$AJ" ] && [ -f "$AJ" ] || fail "android.jar (API 34) not found on this device; export ANDROID_JAR"
export ANDROID_JAR="$AJ"

KS="${KOTLIN_STDLIB:-}"
[ -n "$KS" ] || KS=$(find "$(dirname "$(command -v kotlinc)")/.." -name kotlin-stdlib.jar 2>/dev/null | head -n 1)
[ -n "$KS" ] && [ -f "$KS" ] && export KOTLIN_STDLIB="$KS"

# ---- 3. build + install + set default ----
echo "[4/4] building, signing, installing..."
cd "$KB" || fail "cannot cd $KB"
ON_DEVICE=1 sh build_keyboard_oneshot.sh
