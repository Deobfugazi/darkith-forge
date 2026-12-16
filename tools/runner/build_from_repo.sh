#!/data/data/com.termux/files/usr/bin/bash
# Darkith canonical device build runner. User entrypoint:
#   bash /sdcard/Download/build_from_repo.sh
# Fail-closed: no destructive reset, no blind patch application, no APK signing-key assets.

# This script needs bash. `source`d into Android's /system/bin/sh (mksh) it dies at
# `set -E` with "unknown option", which reads like a build failure but is a wrong-shell
# error. Re-exec under bash when one is reachable, and say so plainly when it is not.
if [ -z "${BASH_VERSION:-}" ]; then
  for b in /data/data/com.termux/files/usr/bin/bash /system/bin/bash bash; do
    if command -v "$b" >/dev/null 2>&1; then exec "$b" "$0" "$@"; fi
  done
  printf '%s\n' "NOT DELIVERED: this script needs bash, and no bash was found." \
    "  Run it as: bash $0" \
    "  Sourced into sh it cannot work: 'set -Eeuo pipefail' is bash-only." >&2
  return 1 2>/dev/null || exit 1
fi

set -Eeuo pipefail
IFS=$'\n\t'
umask 077
say(){ printf '[darkith-delivery] %s\n' "$*"; }
die(){ printf '[darkith-delivery] NOT DELIVERED: %s\n' "$*" >&2; exit 1; }

URL="${OMEGA_URL:-https://github.com/Deobfugazi/darkith-forge.git}"
OLD="${OMEGA_REPO:-$HOME/darkith-forge}"
HERE="$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" && pwd)"
BUNDLE="${OMEGA_BUNDLE:-}"
if [ -z "$BUNDLE" ]; then
  for p in "$HERE/omega-device-fixes.bundle" /sdcard/Download/omega-device-fixes.bundle; do
    [ -r "$p" ] && { BUNDLE="$p"; break; }
  done
fi
REPO=""
for p in "$OLD" "${OLD}-git" "$HOME/darkith-forge-git" /sdcard/Darkith/repos/darkith-forge; do
  if [ -d "$p/.git" ]; then REPO="$p"; break; fi
done
if [ -z "$REPO" ]; then
  TARGET="${OLD}-git"
  [ ! -e "$TARGET" ] || [ -d "$TARGET/.git" ] || die "$TARGET exists but is not a Git checkout; left untouched"
  command -v git >/dev/null 2>&1 || die "git is not installed"
  say "no local checkout; attempting a separate clone at $TARGET"
  if [ -n "$BUNDLE" ]; then
    git clone "$BUNDLE" "$TARGET" || die "offline bundle is not self-contained; an existing base checkout is required"
  else
    git clone --filter=blob:none "$URL" "$TARGET" || die "no checkout and remote clone failed; offline mode requires an existing checkout or verified bundle"
  fi
  REPO="$TARGET"
fi

BASE="$(git -C "$REPO" rev-parse --verify HEAD)" || die "checkout has no valid HEAD"
REF="$BASE"; ONLINE=0
if git -C "$REPO" fetch --no-tags --quiet origin main 2>/dev/null; then
  REF="$(git -C "$REPO" rev-parse --verify FETCH_HEAD)"
  ONLINE=1
  say "remote main fetched: $(git -C "$REPO" rev-parse --short "$REF")"
else
  say "OFFLINE/REMOTE-UNREACHABLE: using local committed HEAD $(git -C "$REPO" rev-parse --short "$BASE"); no remote sync claimed"
fi

if [ -n "$BUNDLE" ]; then
  git -C "$REPO" bundle verify "$BUNDLE" >/dev/null 2>&1 || die "bundle invalid, incomplete, or missing prerequisites"
  BREF="$(git bundle list-heads "$BUNDLE" | awk '$2 ~ /omega-device-fixes|delivery/ {print $2; exit}')"
  [ -n "$BREF" ] || die "bundle has no named delivery ref"
  git -C "$REPO" update-ref -d refs/darkith/delivery >/dev/null 2>&1 || true   # a prior run left a sibling commit here; a non-forced fetch would refuse it
git -C "$REPO" fetch --quiet "$BUNDLE" "+$BREF:refs/darkith/delivery" || die "bundle fetch failed"
  git -C "$REPO" merge-base --is-ancestor "$REF" refs/darkith/delivery || die "bundle is stale against selected main/local base"
  REF=refs/darkith/delivery
fi

TMPROOT="${TMPDIR:-/tmp}"; [ -d "$TMPROOT" ] || TMPROOT=/tmp
TMP="$(mktemp -d "$TMPROOT/darkith-delivery.XXXXXX")"
WORK="$TMP/tree"
cleanup(){ git -C "$REPO" worktree remove --force "$WORK" >/dev/null 2>&1 || true; rm -rf "$TMP"; }
trap cleanup EXIT INT TERM
git -C "$REPO" worktree add --detach "$WORK" "$REF" >/dev/null
# Reuse only the checkout's ignored toolchain cache; source remains isolated.
if [ -d "$REPO/.tools" ] && [ ! -e "$WORK/.tools" ]; then ln -s "$REPO/.tools" "$WORK/.tools"; fi
cd "$WORK"
COMMIT="$(git rev-parse HEAD)"
say "isolated source commit=$COMMIT"

SYNC=app/src/main/java/com/darkith/transliaison/GitSync.kt
BRIDGE=app/src/main/java/com/darkith/transliaison/HomekeeperBridge.kt
SIGNER=app/src/main/java/com/darkith/transliaison/ApkSignerRunner.kt
[ -s "$SYNC" ] || die "native GitSync.kt is absent; repository sync is not implemented on this source tree"
grep -q 'netRun' "$BRIDGE" && grep -q 'GitSync' "$BRIDGE" || die "bridge does not expose/delegate native repository operations"
grep -q 'AndroidKeyStore' "$SIGNER" || die "child signing key is not protected by Android Keystore"
if grep -RIlE 'assets\.open\("engine/release_key"\)|assets/engine/release_key' app/src/main/java app/src/main/assets tools/stage_engine_inputs.sh 2>/dev/null | grep -q .; then
  die "private signing key is still loaded or packaged from APK assets"
fi
for marker in 'B_.netRun' 'B_.shellExecT' 'B_.execBegin' 'B_.execRead'; do
  grep -qF "$marker" app/src/main/assets/homekeeper.html || die "terminal does not call $marker"
done

bash "build&install.sh" --build
APK="$WORK/app-signed.apk"
[ -s "$APK" ] || die "build produced no app-signed.apk"
# Extract first: `unzip | grep -q` under pipefail false-fails (grep exits early, unzip gets SIGPIPE).
DEXCHK="$TMP/classes.dex.chk"
unzip -p "$APK" classes.dex > "$DEXCHK" || die "cannot read classes.dex from the APK"
grep -aq 'Lkotlin/jvm/internal/Intrinsics;' "$DEXCHK" || die "Kotlin runtime absent from classes.dex"
rm -f "$DEXCHK"
APKLIST="$TMP/apk.list"; unzip -l "$APK" > "$APKLIST" || die "cannot list the APK"
if grep -Eiq 'assets/engine/(release_key|release_cert)$' "$APKLIST"; then die "APK contains signing secret material"; fi
PATH="$WORK/.tools:$PATH"; export PATH
if command -v zipalign >/dev/null 2>&1; then
  zipalign -c -p 4 "$APK" || die "zipalign verification failed"
elif [ -r "$WORK/zipalign.py" ] && command -v python3 >/dev/null 2>&1; then
  python3 "$WORK/zipalign.py" -c 4 "$APK" || die "Python zipalign verification failed"
else
  die "no zipalign verifier available"
fi
APKSIGNER="$(command -v apksigner || true)"
if [ -z "$APKSIGNER" ] && [ -d "$WORK/.tools" ]; then
  APKSIGNER="$(find "$WORK/.tools" -type f -name apksigner -perm -u+x 2>/dev/null | head -n1)"
fi
[ -n "$APKSIGNER" ] || die "apksigner verifier unavailable after build"
"$APKSIGNER" verify --verbose "$APK" || die "APK signature verification failed"

OUT=/sdcard/Download/Homekeeper_OMEGA_repo.apk
mkdir -p /sdcard/Download /sdcard/Darkith/results
cp "$APK" "$OUT.tmp"; mv -f "$OUT.tmp" "$OUT"
SHA="$(sha256sum "$OUT" | awk '{print $1}')"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
printf '{"kind":"BUILD_ARTIFACT","commit":"%s","apk":"%s","sha256":"%s","network":"%s","device_run":false}\n' "$COMMIT" "$OUT" "$SHA" "$([ "$ONLINE" = 1 ] && echo ONLINE || echo OFFLINE)" > "/sdcard/Darkith/results/build-$STAMP.json"
say "ARTIFACT READY: $OUT"
say "sha256=$SHA"
say "install/runtime remains unverified until a target-device receipt exists"
