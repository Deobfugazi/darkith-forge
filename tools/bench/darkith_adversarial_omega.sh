#!/bin/sh
# darkith_adversarial_omega.sh — Dual-Mode Sovereign Adversarial Benchmark
# Compatible with:
#   1) Android TermKit (/system/bin/sh mksh, 32-bit int32 + native pipes/tools)
#   2) Homekeeper DarkTerm built-in shell (64-bit BigInt VFS + `sh`/`savf` bridge)
#   3) POSIX Host Linux/Termux/CI (`bash`, `dash`, `sh`)
#
# Usage:
#   sh /sdcard/Darkith/scripts/darkith_adversarial_omega.sh
#   source /sdcard/Darkith/scripts/darkith_adversarial_omega.sh
#   bash tools/bench/darkith_adversarial_omega.sh
#
# Honest rules (DK-SG-4.41 / M13):
#   - SKIP is NEVER PASS; missing tools or unwritable storage print SKIP.
#   - Scratch workspace uses an owned temporary directory with path-guarded cleanup.
#   - 32-bit mksh integer wrap is measured truthfully rather than misreported.
#   - Emits a SHA-256 bound receipt compatible with tools/omega_converge.py.

PASS=0
FAIL=0
SKIP=0
FAILS=
SKIPS=

# Portable sub-second timer fallback when Homekeeper `now` builtin is absent
if ! now -us >/dev/null 2>&1; then
  now() {
    case "$1" in
      -us)
        u=$(date +%s%6N 2>/dev/null || echo "")
        case "$u" in
          [0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9]*) printf '%s\n' "$u" ;;
          *)
            s=$(date +%s 2>/dev/null || echo 0)
            printf '%s000000\n' "$s"
            ;;
        esac
        ;;
      -ms)
        u=$(now -us)
        printf '%s\n' $((u / 1000))
        ;;
      --iso) date -u +%Y-%m-%dT%H:%M:%SZ 2>/dev/null || date +%Y-%m-%dT%H:%M:%SZ ;;
      *) date +%s ;;
    esac
  }
fi

T0=$(now -us)
START=$PWD

# Detect runtime honestly (never confuse Homekeeper's `sh` builtin with OS /bin/sh)
RUNTIME="posix-host"
if sh --caps >/dev/null 2>&1; then
  RUNTIME="homekeeper-vfs"
elif [ -d /system/bin ] && [ -d /sdcard ]; then
  RUNTIME="termkit-android"
fi

# Self-digest binding (M13 / receipt provenance)
SCRIPT_PATH="${DARKITH_BENCH_SCRIPT:-}"
if [ -z "$SCRIPT_PATH" ]; then
  for cand_s in "$0" "/sdcard/Darkith/scripts/darkith_adversarial_omega.sh" "/sdcard/Download/darkith_adversarial_omega.sh" "/sdcard/Download/darkith_adversarial.sh"; do
    if [ -f "$cand_s" ] && grep -q "DARKITH ADVERSARIAL OMEGA" "$cand_s" 2>/dev/null; then
      SCRIPT_PATH="$cand_s"
      break
    fi
  done
fi
SCRIPT_SHA="unhashed"
if [ -n "$SCRIPT_PATH" ] && [ -f "$SCRIPT_PATH" ] && command -v sha256sum >/dev/null 2>&1; then
  SCRIPT_SHA=$(sha256sum "$SCRIPT_PATH" 2>/dev/null | awk '{print $1}')
fi

ok() {
  PASS=$((PASS+1))
  echo "  PASS  $1"
}
bad() {
  FAIL=$((FAIL+1))
  FAILS="$FAILS;$1 [$2]"
  echo "  FAIL  $1   [$2]"
}
skip() {
  SKIP=$((SKIP+1))
  SKIPS="$SKIPS;$1 [$2]"
  echo "  SKIP  $1   [$2]"
}
check() {
  if [ "$2" = "$3" ]; then
    ok "$1"
  else
    bad "$1" "got '$2' want '$3'"
  fi
}
between() {
  if [ "$2" -ge "$3" ] && [ "$2" -le "$4" ]; then
    ok "$1 = $2"
  else
    bad "$1" "$2 not in $3..$4"
  fi
}
ms() {
  printf '%s\n' $(( ($(now -us) - $1) / 1000 ))
}

echo "============================================================"
echo " DARKITH ADVERSARIAL OMEGA   $(now --iso)"
echo " runtime=${RUNTIME}   arch=$(uname -m 2>/dev/null || echo unknown)"
echo " script_sha256=${SCRIPT_SHA}"
echo "============================================================"

# Owned writable scratch dir (never raw /tmp/adv; guarded cleanup prefix)
ADV=""
for cand in "${TMPDIR:-}" "${HOME:-}/.tmp" "/data/local/tmp" "/sdcard/Darkith/.adv_tmp" "/tmp"; do
  [ -n "$cand" ] || continue
  mkdir -p "$cand" 2>/dev/null || continue
  [ -w "$cand" ] || continue
  if command -v mktemp >/dev/null 2>&1; then
    tdir=$(mktemp -d "${cand%/}/dk_adv.XXXXXX" 2>/dev/null || echo "")
  else
    tdir="${cand%/}/dk_adv_$$_$(date +%s 2>/dev/null || echo 1)"
    mkdir -p "$tdir" 2>/dev/null || tdir=""
  fi
  if [ -n "$tdir" ] && [ -d "$tdir" ] && ( : > "$tdir/.probe" ) 2>/dev/null; then
    rm -f "$tdir/.probe"
    ADV="$tdir"
    break
  fi
done

if [ -z "$ADV" ]; then
  echo "SKIP: no writable owned scratch directory found" >&2
  echo "SKIP is not PASS: 0 tests ran." >&2
  return 3 2>/dev/null || exit 3
fi

cleanup_adv() {
  cd "$START" 2>/dev/null || true
  case "${ADV:-}" in
    */dk_adv*) rm -rf "$ADV" 2>/dev/null || true ;;
  esac
}
trap cleanup_adv EXIT INT TERM 2>/dev/null || true

cd "$ADV" || { echo "SKIP: cannot cd to $ADV" >&2; return 3 2>/dev/null || exit 3; }
echo "  scratch=${ADV}"

echo
echo "== A QUOTING, EXPANSION & NEGATIVE CONTROL =="
s=$(now -us)
set_n() { echo $#; }
# Negative control (M13): unquoted value with spaces MUST split (proves harness detects unquoted bug)
bad_q="one two"
neg_wc=$(set_n $bad_q)
if [ "$neg_wc" != "1" ]; then
  ok "negative control: unquoted var splits ($neg_wc != 1)"
else
  bad "negative control" "expected unquoted split, got 1"
fi
check "quoted var stays ONE argument" "$(set_n "$bad_q")" 1
x='$HOME `id` $(id) \n *'
check "single quotes keep metacharacters literal" "$x" '$HOME `id` $(id) \n *'
a="1 2"
check "double quotes preserve whitespace inside word" "$(set_n "$a")" 1
check "empty quoted args still count" "$(set_n "" "")" 2
check "empty unquoted var vanishes" "$(e=; set_n $e)" 0
n=7
check "nested substitution in quotes" "$(echo "a$(echo "b$(echo "c$n")")")" ab"c7"
check "arithmetic inside substitution inside arithmetic" "$(( $(echo $((3*4))) + 1 ))" 13
check "default expansion" "${undefined_var:-fallback}" fallback
check "length expansion" "${#a}" 3
check "escaped dollar in double quotes" "$(echo "\$n")" '$n'
check "literal backslash via printf" "$(printf '%s' 'a\b')" 'a\b'
check "double-quote inside single" "$(echo '"q"')" '"q"'
check "single-quote inside double" "$(echo "it's")" "it's"
check "adjacent quoting concatenates" "$(echo 'a'"b"'c')" abc
check "unmatched paren inside quotes" "$(echo "$(echo ")")")" ")"
check "semicolon inside quotes is data" "$(echo "a;b;c" | tr ';' ',')" a,b,c
check "glob matching nothing stays literal" "$(echo /adv_no_such_dir/*.zzz)" '/adv_no_such_dir/*.zzz'
check "star inside quotes is not a glob" "$(echo "*")" '*'
check "long argument (50000 bytes) survives" "$(printf '%050000d' 0 | wc -c | tr -d ' ')" 50000
echo "  section A: $(ms $s) ms"

echo
echo "== B ARITHMETIC & INTEGER WIDTH HONESTY =="
s=$(now -us)
check "precedence" "$((2+3*4))" 14
check "parentheses" "$(((2+3)*4))" 20
check "unary minus" "$((-5+2))" -3
check "modulus sign follows dividend" "$((-7%3))" -1
check "integer division truncates toward zero" "$((-7/2))" -3
w31=$((2147483647+1))
if [ "$w31" = "2147483648" ]; then
  echo "  info: 64-bit shell arithmetic detected"
  check "64-bit 2^31" "$w31" 2147483648
  check "64-bit 2^40 by shifts" "$((1<<40))" 1099511627776
  check "64-bit 2^52 + 1 exact" "$((4503599627370496+1))" 4503599627370497
  check "64-bit 9007199254740991 (2^53-1) exact" "$((9007199254740991))" 9007199254740991
else
  echo "  info: 32-bit int32 shell (mksh) detected ($w31) — measuring int32 + awk 64-bit honestly"
  check "int32 wrap 2^31 -> -2147483648 (measured ABI)" "$w31" -2147483648
  if command -v awk >/dev/null 2>&1; then
    check "awk 2^31 exact" "$(awk 'BEGIN{printf "%.0f", 2147483647+1}')" 2147483648
    check "awk 2^40 exact" "$(awk 'BEGIN{printf "%.0f", 1099511627776}')" 1099511627776
    check "awk 2^52 + 1 exact" "$(awk 'BEGIN{printf "%.0f", 4503599627370496+1}')" 4503599627370497
  else
    skip "64-bit exact math fallback" "32-bit shell and awk absent"
  fi
fi
check "bitwise and/or/xor" "$((12&10)) $((12|10)) $((12^10))" "8 14 6"
check "comparison yields 1/0" "$((3>2)) $((3<2)) $((3==3)) $((3!=3))" "1 0 1 0"
check "logical operators" "$((1&&0)) $((1||0)) $((!5))" "0 1 0"
check "ternary" "$((5>3?10:20))" 10
e=7
i=0
while [ $i -lt 40 ]; do
  e="($e)"
  i=$((i+1))
done
check "nested parentheses depth 40" "$(echo $(( $e + 1 )))" 8
dz=$( { echo $((1/0)); } 2>/dev/null || true )
check "division by zero yields no number" "$dz" ""
( echo $((1/0)) ) > /dev/null 2>&1
rc_dz=$?
check "division by zero non-zero exit" "$([ $rc_dz -ne 0 ] && echo nz)" nz
i=0
t=0
while [ $i -lt 2000 ]; do
  t=$((t+i))
  i=$((i+1))
done
check "2000-iteration accumulate = 1999000" "$t" 1999000
echo "  section B: $(ms $s) ms"

echo
echo "== C CONTROL FLOW, FUNCTIONS & STATUS CODES =="
s=$(now -us)
r=""
for a in 1 2 3; do
  for b in 1 2 3; do
    if [ $b -eq 2 ]; then continue; fi
    if [ $a -eq 3 ]; then break 2; fi
    r="$r$a$b "
  done
done
check "break 2 / continue interplay" "$r" "11 13 21 23 "
i=5
until [ $i -le 0 ]; do i=$((i-1)); done
check "until loop" "$i" 0
sum_rec() {
  if [ "$1" -le 0 ]; then echo 0; return 0; fi
  echo $(( $1 + $(sum_rec $(($1-1))) ))
}
check "recursion depth 50: sum 1..50" "$(sum_rec 50)" 1275
ret3() { return 3; }
ret3
check "function return status 3" "$?" 3
true && false || echo rescued > r.txt
check "&& || chain" "$(cat r.txt)" rescued
! false
check "negation status" "$?" 0
case "pear" in
  apple|banana) w=fruitA ;;
  p*r) w=pattern ;;
  *) w=none ;;
esac
check "case alternation + glob" "$w" pattern
check "if/elif/else branch" "$(if [ 1 -eq 2 ]; then echo a; elif [ 2 -eq 2 ]; then echo b; else echo c; fi)" b
{ echo one; echo two; } > grp.txt
check "brace group redirect" "$(wc -l < grp.txt | tr -d ' ')" 2
check "pipeline status is last command" "$(false | true; echo $?)" 0
lf(){ local v=in; echo $v; }
v=out; check "local variable isolation" "$(lf)$v" "inout"
P_CWD=$PWD
( cd / ) >/dev/null 2>&1
check "subshell cd does not mutate parent pwd" "$PWD" "$P_CWD"
( exit 9 ); check "( exit 9 ) status isolated" "$?" 9
set -- a "b c" d
check "\$@ preserves spacing" "$(for w2 in "$@"; do printf '<%s> ' "$w2"; done)" "<a> <b c> <d> "
echo "  section C: $(ms $s) ms"

echo
echo "== D TEXT PIPELINES, FILESYSTEM & STREAM THROUGHPUT =="
s=$(now -us)
if command -v seq >/dev/null 2>&1; then
  seq 1 50000 > big.txt
else
  i=1; : > big.txt
  while [ $i -le 50000 ]; do printf '%d\n' $i >> big.txt; i=$((i+1)); done
fi
check "50000 lines generated" "$(wc -l < big.txt | tr -d ' ')" 50000
if command -v awk >/dev/null 2>&1; then
  check "awk sum 1..50000 = 1250025000" "$(awk '{s+=$1} END {printf "%.0f", s}' big.txt)" 1250025000
else
  skip "awk sum" "awk unavailable"
fi
check "sort -n | tail" "$(sort -n big.txt | tail -n 1)" 50000
check "grep -c exact match" "$(grep -c '^49999$' big.txt)" 1
check "uniq -c on repeated" "$(printf 'a\na\nb\n' | uniq -c | head -n 1 | sed 's/^ *//')" "2 a"
printf '%0100000d' 0 > long.txt
check "100000-byte single line" "$(wc -c < long.txt | tr -d ' ')" 100000
check "tr on long line" "$(tr '0' 'x' < long.txt | head -c 5)" xxxxx
mkdir -p "d with space"
echo hi > "d with space/f 1.txt"
check "filename with spaces" "$(cat "d with space/f 1.txt")" hi
mkdir -p deep/1/2/3/4/5/6/7/8/9/10/11/12/13/14/15/16/17/18/19/20
echo bottom > deep/1/2/3/4/5/6/7/8/9/10/11/12/13/14/15/16/17/18/19/20/x
check "20-level mkdir -p / cat" "$(cat deep/1/2/3/4/5/6/7/8/9/10/11/12/13/14/15/16/17/18/19/20/x)" bottom
i=0
mkdir -p many
while [ $i -lt 500 ]; do
  : > "many/f${i}.dat"
  i=$((i+1))
done
check "500 files created & globbed (f1* = 111)" "$(echo many/f1*.dat | wc -w | tr -d ' ')" 111
check "printf formatting" "$(printf '[%5d][%-5s][%x]' 42 ab 255)" "[   42][ab   ][ff]"
check "sed regex group + & replacement" "$(echo 'a1b22' | sed -E 's/[0-9]+/<&>/g')" "a<1>b<22>"
check "cut -d -f" "$(echo 'a:b:c' | cut -d: -f2)" b
check "UTF-8 2/3/4-byte roundtrip" "$(printf 'h\303\251llo \342\206\222 \360\237\230\200')" "héllo → 😀"
check "NUL byte count preserved" "$(printf 'ab\000cd' | wc -c | tr -d ' ')" 5
if [ -r /dev/zero ]; then
  check "3 MB /dev/zero pipe through wc" "$(head -c 3000000 /dev/zero | wc -c | tr -d ' ')" 3000000
else
  skip "3 MB /dev/zero pipe" "/dev/zero not readable"
fi
if command -v base64 >/dev/null 2>&1; then
  b64=$(printf 'darkith-omega-4.41\n' | base64 | base64 -d 2>/dev/null || echo "fail")
  check "base64 encode/decode roundtrip" "$b64" "darkith-omega-4.41"
else
  skip "base64 roundtrip" "base64 binary missing"
fi
rm -rf many deep big.txt long.txt
echo "  section D: $(ms $s) ms"

echo
echo "== E RUNTIME / BRIDGE / STORAGE ROUNDTRIP =="
s=$(now -us)
if [ "$RUNTIME" = "homekeeper-vfs" ]; then
  # Homekeeper VFS bridge + SAVF checks
  printf 'from nowhere_lib import thing\nx = thing()\n' > p1.py
  savf p1.py > p1.out 2>/dev/null || true
  if [ -s p1.out ]; then
    check "savf phantom import flagged LIED" "$(head -n 1 p1.out | cut -d' ' -f1)" LIED
  else
    skip "savf check" "savf unavailable"
  fi
  t0=$(now -ms)
  sh -t 2 'sleep 30 & sleep 30 & wait' > /dev/null 2>&1
  rc=$?
  check "bridge deadline kills background children (rc=124)" "$rc" 124
  D_SD=/sdcard/Darkith/.adv_sd_probe
  if sh "mkdir -p $D_SD && printf 'vfs-ok' > $D_SD/probe.txt" >/dev/null 2>&1 && [ -f "$D_SD/probe.txt" ]; then
    check "VFS <-> native /sdcard roundtrip" "$(cat "$D_SD/probe.txt")" "vfs-ok"
    sh "rm -rf $D_SD" >/dev/null 2>&1 || true
  else
    skip "/sdcard VFS bridge roundtrip" "storage permission or bridge absent"
  fi
else
  # TermKit Android shell or POSIX Linux host native process & storage checks
  t0=$(now -ms)
  out_eof=$(cat </dev/null)
  d_eof=$(( $(now -ms) - t0 ))
  check "stdin EOF closes immediately (${d_eof} ms)" "$([ "$d_eof" -lt 2000 ] && [ -z "$out_eof" ] && echo ok)" ok

  if command -v timeout >/dev/null 2>&1; then
    timeout 1 sh -c 'sleep 20 & sleep 20 & wait' >/dev/null 2>&1
    rc_to=$?
    check "timeout kills process group (rc=124 or 143)" "$([ $rc_to -eq 124 ] || [ $rc_to -eq 143 ] || [ $rc_to -eq 137 ] && echo killed)" killed
  else
    skip "timeout child reap" "timeout binary absent"
  fi

  if [ -d /sdcard/Darkith ] && [ -w /sdcard/Darkith ]; then
    D_SD="/sdcard/Darkith/.adv_sd_probe_$$"
    mkdir -p "$D_SD"
    printf 'line1\nline2\n' > "$D_SD/a.txt"
    check "/sdcard write/read byte count" "$(wc -c < "$D_SD/a.txt" | tr -d ' ')" 12
    if [ -r /dev/zero ]; then
      head -c 1048576 /dev/zero | tr '\0' 'z' > "$D_SD/mb.bin"
      check "/sdcard 1 MiB write" "$(wc -c < "$D_SD/mb.bin" | tr -d ' ')" 1048576
      if command -v sha256sum >/dev/null 2>&1; then
        h1=$(sha256sum "$D_SD/mb.bin" | awk '{print $1}')
        h2=$(sha256sum "$D_SD/mb.bin" | awk '{print $1}')
        check "/sdcard sha256sum deterministic" "$([ ${#h1} -eq 64 ] && [ "$h1" = "$h2" ] && echo ok)" ok
      else
        skip "/sdcard sha256sum" "sha256sum unavailable"
      fi
    fi
    rm -rf "$D_SD"
    check "/sdcard cleanup verified absent" "$([ -e "$D_SD" ] && echo exists || echo gone)" gone
  else
    skip "/sdcard/Darkith real storage probe" "/sdcard/Darkith absent or read-only on this host"
  fi
fi
echo "  section E: $(ms $s) ms"

cleanup_adv
echo
echo "== SUMMARY =="
T=$(( ($(now -us) - T0) / 1000 ))
echo "  runtime : $RUNTIME"
echo "  checks  : $((PASS+FAIL+SKIP))   pass: $PASS   fail: $FAIL   skip: $SKIP"
echo "  elapsed : $T ms"
if [ "$FAIL" -eq 0 ] && [ "$SKIP" -eq 0 ]; then
  echo "  RESULT  : PASS (0 fail, 0 skip)"
elif [ "$FAIL" -eq 0 ]; then
  echo "  RESULT  : COMPLETE WITH HONEST SKIPS ($SKIP skipped — skipped checks are not counted as PASS)"
else
  echo "  RESULT  : FAIL ($FAIL check(s) failed)"
fi

# Emit bound receipt JSON
RD=""
for rcand in "/sdcard/Darkith/results" "${PWD}/.forge_work/results" "${TMPDIR:-/tmp}/darkith_results"; do
  mkdir -p "$rcand" 2>/dev/null || continue
  if [ -w "$rcand" ]; then RD="$rcand"; break; fi
done
if [ -n "$RD" ]; then
  STAMP=$(date -u +%Y-%m-%dT%H%M%SZ 2>/dev/null || echo "local")
  RF="$RD/adversarial-omega-${STAMP}.json"
  ARCH=$(uname -m 2>/dev/null || echo unknown)
  case "$ARCH" in
    aarch64|arm64) CAPS="arm64-v8a ${RUNTIME}" ;;
    *) CAPS="${ARCH} ${RUNTIME}" ;;
  esac
  MEM=$(grep '^MemTotal' /proc/meminfo 2>/dev/null | tr -s ' ' | tr -d '\n' || echo "unknown")
  UIDN=$(id -u 2>/dev/null | tr -d ' \n' || echo "unknown")
  F_CLEAN=$(printf '%s' "$FAILS" | tr -d '"\\')
  S_CLEAN=$(printf '%s' "$SKIPS" | tr -d '"\\')
  printf '{"suite":"darkith_adversarial","variant":"omega-v2","runtime":"%s","script_sha256":"%s","finished":"%s","checks":%s,"pass":%s,"fail":%s,"skip":%s,"elapsed_ms":%s,"caps":"%s","mem":"%s","uid":"%s","failed":"%s","skipped":"%s"}\n' \
    "$RUNTIME" "$SCRIPT_SHA" "$(now --iso)" "$((PASS+FAIL+SKIP))" "$PASS" "$FAIL" "$SKIP" "$T" "$CAPS" "$MEM" "$UIDN" "$F_CLEAN" "$S_CLEAN" > "$RF"
  echo "  EVIDENCE: $RF"
fi

[ "$FAIL" -eq 0 ]
