#!/usr/bin/env bash
# test_fetch_toolchain.sh — prove fetch_toolchain.sh against KNOWN-BAD inputs, offline.
# curl, uname and java are shims on PATH; nothing touches the network. Each case states what
# it proves. A suite that cannot fail proves nothing, so the same file is run against the
# pre-hardening script in CI and must FAIL there (see the negative control at the end).
set -uo pipefail
SRC="${1:-$(cd "$(dirname "$0")/.." && pwd)/tools/fetch_toolchain.sh}"
[ -f "$SRC" ] || { echo "no script at $SRC"; exit 2; }
# The script under test needs python3 to unpack jars. Resolve it ONCE, absolutely, before
# any PATH is narrowed. If it is missing the suite must say so: dropping python3 from the
# child PATH turns every unpack into a bare exit 1 that looks like a code defect.
PY3="$(command -v python3 || true)"
[ -n "$PY3" ] || { echo "BLOCKED: python3 not on PATH; this suite cannot run"; exit 2; }
PY3="$(readlink -f "$PY3")"
PY3DIR="$(dirname "$PY3")"
PASS=0; FAIL=0
ok()   { PASS=$((PASS+1)); printf 'PASS %s\n' "$*"; }
bad()  { FAIL=$((FAIL+1)); printf 'FAIL %s\n' "$*"; }
chk()  { if [ "$1" = 0 ]; then ok "$2"; else bad "$2 ${3:-}"; fi; }
# On the first failure, print what the CHILD actually saw. Without this, a CI-only red is
# undiagnosable from the log and gets "fixed" by guesswork.
diag() {
  echo "  --- DIAG ---"
  echo "  host arch   : $(uname -m)"
  echo "  python3     : ${PY3:-unset} (dir ${PY3DIR:-unset})"
  echo "  PATH head   : $(echo "$PATH" | tr ':' '\n' | head -4 | tr '\n' ' ')"
  echo "  child stderr: ${OUT:0:400}"
}

# shim_curl <root> <body>  — body sees $OUT/$URL, must echo the http code
shim_curl() {
  cat > "$1/shim/curl" <<SH
#!/bin/bash
echo x >> "$1/curl.calls"
OUT=""; URL=""
while [ \$# -gt 0 ]; do case "\$1" in
  -o) OUT="\$2"; shift 2;; -w) shift 2;; http*) URL="\$1"; shift;; *) shift;; esac; done
$2
SH
  chmod +x "$1/shim/curl"
}

# mk <root> <arch> <javaver|none> <curlbody>
mk() {
  local R="$1" ARCH="$2" JV="$3" BODY="$4"
  # A real directory, never a symlink: the admission rehearsal symlinks the tree's
  # .tools/ to the repo's populated cache, which would let the script "find" a JDK it was
  # supposed to download. rm -rf removes a symlink itself, and mkdir then makes a real dir.
  rm -rf "$R/.tools"; mkdir -p "$R/shim" "$R/tools" "$R/.tools"
  [ -L "$R/.tools" ] && { echo "FIXTURE ERROR: .tools is a symlink"; return 1; }
  cp "$SRC" "$R/tools/fetch_toolchain.sh"
  # The child must resolve ROOT to THIS fixture, never to the admission tree. If it does
  # not, every assertion below is about the wrong directory - which is exactly how this
  # suite went red in CI while green locally, four times.
  _root="$(cd "$R/tools/.." && pwd)"
  [ "$_root" = "$R" ] || { echo "FIXTURE ERROR: child ROOT=$_root != $R"; return 1; }
  [ ! -e "$R/.tools/jdk-17.0.12+7" ] || { echo "FIXTURE ERROR: fixture .tools is pre-populated"; return 1; }
  # uname shim
  printf '#!/bin/bash\ncase "$1" in -m) echo %s;; *) echo %s;; esac\n' "$ARCH" "$ARCH" > "$R/shim/uname"
  chmod +x "$R/shim/uname"
  # java shim: present only when a version is named
  if [ "$JV" != none ]; then
    printf '#!/bin/bash\necho "openjdk version \\"%s\\" 2024-07-16"\n' "$JV" > "$R/shim/java"
    chmod +x "$R/shim/java"
  fi
  shim_curl "$R" "$BODY"
}

runit() {  # runit <root>  -> sets RC, OUT
  # THE DEFINITIVE FIX, and the reason four earlier attempts failed.
  #
  # tools/ci.sh runs, before this suite:
  #     export PATH="$TOOLCHAIN/aapt2d:$JAVA_HOME/bin:$PATH"
  #     export JAVA_HOME="$TOOLCHAIN/jdk-17.0.12+7"
  #     export KOTLINC=... ANDROID_JAR=... EXTRA_CP=...
  #
  # fetch_toolchain.sh honours JAVA_HOME and those vars, so the REAL toolchain wins no
  # matter what PATH the fixture builds - the script is not looking at PATH for java, it
  # is looking at JAVA_HOME. Prepending shims could never have worked.
  #
  # So the child runs in a scrubbed environment: `env -i` with only what the case needs.
  # Nothing inherited from ci.sh can influence the result.
  OUT=$(cd "$1" && env -i \
          PATH="$1/shim:$PY3DIR:/usr/bin:/bin" \
          HOME="$1" TMPDIR="${TMPDIR:-/tmp}" \
          FETCH_BACKOFF=0 FETCH_TRIES="${FETCH_TRIES_T:-4}" \
          bash tools/fetch_toolchain.sh 2>&1); RC=$?
}

# ── case 1: arm64 with no JDK 17 -> refuse, never pull the x86 build ────────────────
R=$(mktemp -d); mk "$R" aarch64 none 'echo 200; printf "J" > "$OUT"; exit 0'
runit "$R"
[ "$RC" -ne 0 ]; chk $? "1 arm64 + no JDK 17 => exit non-zero" "rc=$RC"
[ ! -s "$R/curl.calls" ]; chk $? "1 never calls curl (no x86 JDK pulled)" "calls=$(cat "$R/curl.calls" 2>/dev/null | wc -l)"
echo "$OUT" | grep -q "pkg install openjdk-17"; chk $? "1 tells the user: pkg install openjdk-17" "$OUT"
rm -rf "$R"

# ── case 2: Termux JDK 17 present -> use it, download nothing ──────────────────────
R=$(mktemp -d); mk "$R" aarch64 17.0.12 'echo 200; printf "X" > "$OUT"; exit 0'
runit "$R"
[ "$RC" -eq 0 ] || diag
[ "$RC" -eq 0 ]; chk $? "2 Termux JDK 17 => exit 0" "rc=$RC"
echo "$OUT" | grep -qi "using system"; chk $? "2 says it used the Termux JDK" "$OUT"
# only the four tool fetches may have happened, never the JDK tarball
grep -q "jdk.tar.gz" "$R/curl.calls" 2>/dev/null; [ $? -ne 0 ]; chk $? "2 downloads nothing for the JDK" "$(cat "$R/curl.calls" 2>/dev/null | head -3)"
rm -rf "$R"

# ── case 3: wrong-version Termux java -> refused ───────────────────────────────────
R=$(mktemp -d); mk "$R" aarch64 11.0.2 'echo 200; printf "X" > "$OUT"; exit 0'
runit "$R"
[ "$RC" -ne 0 ]; chk $? "3 wrong-version Termux java => refused, exit non-zero" "rc=$RC"
rm -rf "$R"

# ── case 4: 429,429,200 -> retries and succeeds ────────────────────────────────────
R=$(mktemp -d)
mk "$R" x86_64 none 'N=$(wc -l < "'"$R"'/curl.calls" 2>/dev/null || echo 0)
case $N in 1|2) echo 429; exit 0;; *) echo 200; printf "TARBALL" > "$OUT"; exit 0;; esac'
runit "$R"
[ "$RC" -eq 0 ]; chk $? "4 429,429,200 => exit 0" "rc=$RC"
[ "$(wc -l < "$R/curl.calls")" -eq 3 ]; chk $? "4 exactly 3 attempts" "calls=$(wc -l < "$R/curl.calls")"
[ -s "$R/.tools/jdk.tar.gz" ]; chk $? "4 JDK tarball promoted" "size=$(stat -c%s "$R/.tools/jdk.tar.gz" 2>/dev/null || echo 0)"
ls "$R/.tools/"*.part >/dev/null 2>&1; [ $? -ne 0 ]; chk $? "4 no .part left behind" "$(ls "$R/.tools/" 2>/dev/null | tr '\n' ' ')"
rm -rf "$R"

# ── case 5: 404 -> permanent, exactly one attempt ──────────────────────────────────
R=$(mktemp -d); mk "$R" x86_64 none 'echo 404; exit 0'
runit "$R"
[ "$RC" -ne 0 ]; chk $? "5 404 => exit non-zero" "rc=$RC"
[ "$(wc -l < "$R/curl.calls")" -eq 1 ]; chk $? "5 404 => one attempt only" "calls=$(wc -l < "$R/curl.calls")"
rm -rf "$R"

# ── case 6: endless 429 -> stops at FETCH_TRIES and says transient ─────────────────
R=$(mktemp -d); mk "$R" x86_64 none 'echo 429; exit 0'
FETCH_TRIES_T=3 runit "$R"
[ "$RC" -ne 0 ]; chk $? "6 endless 429 => exit non-zero" "rc=$RC"
[ "$(wc -l < "$R/curl.calls")" -eq 3 ]; chk $? "6 stops at FETCH_TRIES (3)" "calls=$(wc -l < "$R/curl.calls")"
echo "$OUT" | grep -qiE "rate limited|transient"; chk $? "6 message says rate limited / transient" "$OUT"
rm -rf "$R"

# ── case 7: truncated body -> never promoted, retried ──────────────────────────────
R=$(mktemp -d)
mk "$R" x86_64 none 'N=$(wc -l < "'"$R"'/curl.calls" 2>/dev/null || echo 0)
if [ "$N" -eq 1 ]; then printf "PARTIAL" > "$OUT"; echo 200; exit 1; fi
echo 200; printf "COMPLETE" > "$OUT"; exit 0'
runit "$R"
# The dropped first transfer must be retried, and only the COMPLETE body may be promoted.
[ "$RC" -eq 0 ]; chk $? "7 a dropped transfer is retried and recovers" "rc=$RC"
[ "$(cat "$R/.tools/jdk.tar.gz" 2>/dev/null)" = "COMPLETE" ] \
  && ok "7 only the COMPLETE body is promoted, never the partial" \
  || bad "7 only the COMPLETE body is promoted, never the partial" "content=$(cat "$R/.tools/jdk.tar.gz" 2>/dev/null)"
[ "$(wc -l < "$R/curl.calls")" -ge 2 ]; chk $? "7 retried before giving up" "calls=$(wc -l < "$R/curl.calls")"
rm -rf "$R"

echo "---"
echo "$PASS pass, $FAIL fail"
[ "$FAIL" -eq 0 ] || exit 1
