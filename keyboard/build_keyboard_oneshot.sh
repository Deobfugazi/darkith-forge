#!/bin/sh
# Darkith Keyboard one-shot build: parse -> compile -> dex -> package ->
# zipalign -p 4 -> apksigner -> verify -> optional install + set default.
# Fail-closed. No Gradle, no Maven, no AndroidX, no silent fallback.

set -u
fail() { echo "DEFICIT: $1" >&2; exit 1; }

ROOT="$(pwd)"
OUT="$ROOT/out"

# ---- 0. inputs ----
[ -f "$ROOT/AndroidManifest.xml" ]            || fail "AndroidManifest.xml missing"
[ -f "$ROOT/res/xml/method.xml" ]             || fail "res/xml/method.xml missing"
[ -f "$ROOT/res/xml/qwerty.xml" ]             || fail "res/xml/qwerty.xml missing"
[ -f "$ROOT/res/xml/symbols.xml" ]            || fail "res/xml/symbols.xml missing"
[ -f "$ROOT/assets/elrp/en_lexicon_freq.txt" ] || fail "assets/elrp/en_lexicon_freq.txt missing"
KT_COUNT=$(find "$ROOT/src/darkith/keyboard" -name '*.kt' 2>/dev/null | wc -l)
[ "$KT_COUNT" -ge 6 ] || fail "expected 6 Kotlin sources in src/darkith/keyboard, found $KT_COUNT"

# ---- 1. tools: every one is mandatory, absence is a named deficit ----
for t in aapt2 d8 zipalign apksigner kotlinc java keytool zip; do
  command -v "$t" >/dev/null 2>&1 || fail "missing required tool: $t"
done

SDK="${ANDROID_SDK:-$HOME/Android/Sdk}"
ANDROID_JAR="${ANDROID_JAR:-}"
[ -n "$ANDROID_JAR" ] || ANDROID_JAR=$(find "$SDK/platforms" -name android.jar -path '*android-34*' 2>/dev/null | head -n 1)
[ -f "$ANDROID_JAR" ] || fail "android.jar (API 34) not found; set ANDROID_JAR=/path/to/android.jar"

KOTLIN_STDLIB="${KOTLIN_STDLIB:-}"
[ -n "$KOTLIN_STDLIB" ] || KOTLIN_STDLIB="$(dirname "$(command -v kotlinc)")/../lib/kotlin-stdlib.jar"
[ -f "$KOTLIN_STDLIB" ] || fail "kotlin-stdlib.jar not found; set KOTLIN_STDLIB=/path/to/kotlin-stdlib.jar"

# ---- 2. parse + link resources (generates R.java) ----
rm -rf "$OUT"
mkdir -p "$OUT/gen" "$OUT/classes" "$OUT/dex" || fail "cannot create out/"
aapt2 compile --dir "$ROOT/res" -o "$OUT/res.zip" || fail "aapt2 compile failed"
aapt2 link -o "$OUT/unsigned.apk" -I "$ANDROID_JAR" \
  --manifest "$ROOT/AndroidManifest.xml" \
  -A "$ROOT/assets" \
  --java "$OUT/gen" \
  --min-sdk-version 21 --target-sdk-version 34 \
  "$OUT/res.zip" || fail "aapt2 link failed"

# ---- 3. compile Kotlin against android.jar ----
SRC_ARGS=""
for f in $(find "$ROOT/src" -name '*.kt'); do SRC_ARGS="$SRC_ARGS $f"; done
for f in $(find "$OUT/gen" -name '*.java'); do SRC_ARGS="$SRC_ARGS $f"; done
[ -n "$SRC_ARGS" ] || fail "no sources collected"
kotlinc -cp "$ANDROID_JAR" -d "$OUT/classes" $SRC_ARGS || fail "kotlinc failed"
find "$OUT/classes" -name '*.class' | grep -q . || fail "kotlinc produced no classes"

# ---- 4. dex (Kotlin stdlib runtime included) ----
CLASSES=$(find "$OUT/classes" -name '*.class' | tr '\n' ' ')
d8 --release --min-api 21 --lib "$ANDROID_JAR" --lib "$KOTLIN_STDLIB" \
  --output "$OUT/dex" $CLASSES || fail "d8 failed"
[ -f "$OUT/dex/classes.dex" ] || fail "d8 produced no classes.dex"
(cd "$OUT/dex" && zip -q "$OUT/unsigned.apk" classes.dex) || fail "adding classes.dex failed"

# ---- 5. MANDATORY order: align BEFORE sign ----
zipalign -p 4 "$OUT/unsigned.apk" "$OUT/aligned.apk" || fail "zipalign failed"

# ---- 6. sign + verify ----
KS="${KEYSTORE:-$ROOT/darkith-keyboard.keystore}"
if [ ! -f "$KS" ]; then
  keytool -genkeypair -keystore "$KS" -alias darkith -keyalg RSA -keysize 2048 \
    -validity 10000 -storepass darkithkb -keypass darkithkb \
    -dname "CN=Darkith Keyboard, O=Darkith, C=PH" >/dev/null 2>&1 \
    || fail "keytool keystore generation failed"
  echo "NOTE: generated new keystore at $KS (storepass darkithkb)."
  echo "KEEP IT: losing it means uninstall/reinstall instead of upgrade."
fi
apksigner sign --ks "$KS" --ks-pass pass:darkithkb --ks-key-alias darkith \
  --out "$OUT/darkith-keyboard.apk" "$OUT/aligned.apk" || fail "apksigner sign failed"
apksigner verify "$OUT/darkith-keyboard.apk" || fail "signature verification failed"

echo "BUILD OK: $OUT/darkith-keyboard.apk"
echo "Bits earned: SOURCE, COMPILED (this artifact only). Nothing ran yet."

# ---- 7. optional install + set default ----
# ON_DEVICE=1 : running in the Homekeeper terminal on the phone itself
# INSTALL=1   : running on a machine with adb attached to the phone
if [ "${ON_DEVICE:-0}" = "1" ]; then
  pm install -r "$OUT/darkith-keyboard.apk" || fail "pm install failed (unprivileged shell; use the file manager package installer instead)"
  ime enable darkith.keyboard/.DarkithImeService || echo "DEFICIT: ime enable failed; enable manually in Settings > System > On-screen keyboard"
  ime set darkith.keyboard/.DarkithImeService && echo "DEFAULT KEYBOARD SET"
elif [ "${INSTALL:-0}" = "1" ]; then
  adb install -r "$OUT/darkith-keyboard.apk" || fail "adb install failed"
  adb shell ime enable darkith.keyboard/.DarkithImeService || fail "ime enable failed"
  adb shell ime set darkith.keyboard/.DarkithImeService && echo "DEFAULT KEYBOARD SET"
fi
