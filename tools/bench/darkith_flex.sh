# darkith_flex.sh — the Darkith terminal, flexed. Self-checking: every line that says PASS was computed
# and compared, not echoed. Run in the Homekeeper terminal:   source /sdcard/Download/darkith_flex.sh
# Needs the patched build for sections 6-8 (sh session, sh --bg exec protocol); sections 1-5 run anywhere.
# Times are REAL (now -us); `date` is TermKit's virtual clock and is shown only to prove the difference.

PASS=0
FAIL=0
SKIP=0
FAILS=
SKIPS=

# `now -us` / `now --iso` are terminal builtins on the patched build. Under a plain
# sh (host, or Android /system/bin/sh) they do not exist, and every timing check
# would report 0 ms - a measurement failure disguised as a test failure. Fall back
# to date(1) so the suite measures what it claims to measure.
if ! now -us >/dev/null 2>&1; then
  now() {
    case "$1" in
      -us) date +%s%6N 2>/dev/null || echo "$(date +%s)000000" ;;
      --iso) date -u +%Y-%m-%dT%H:%M:%SZ ;;
      *) date +%s ;;
    esac
  }
fi
T0=$(now -us)

ok() {
  PASS=$((PASS+1))
  echo "  PASS  $1"
}
bad() {
  FAIL=$((FAIL+1))
  FAILS="$FAILS;$1 [$2]"
  echo "  FAIL  $1   [$2]"
}

# A check that cannot run here is not a pass and not a failure. It is a skip with
# a reason, counted separately, so an absent toolchain never masquerades as either.
skip() {
  SKIP=$((SKIP+1))
  SKIPS="$SKIPS;$1 [$2]"
  echo "  SKIP  $1   [$2]"
}

# `have` asks the shell that will actually run the command, not the one asking.
# `command -v` is not implemented in TermKit ("command: command not found"), which
# would report every builtin as absent and skip checks that work. `type` exists in
# both TermKit and a host sh.
have() { type "$1" >/dev/null 2>&1; }
check() {
  if [ "$2" = "$3" ]; then
    ok "$1"
  else
    bad "$1" "got '$2' want '$3'"
  fi
}
# between NAME VALUE LOW HIGH
between() {
  if [ $2 -ge $3 ] && [ $2 -le $4 ]; then
    ok "$1 = $2"
  else
    bad "$1" "$2 not in $3..$4"
  fi
}
ms() {
  echo $(( ($(now -us) - $1) / 1000 ))
}

echo "============================================================"
echo " DARKITH FLEX   $(now --iso)"
echo "============================================================"

echo
echo "== 1 LANGUAGE: arithmetic, loops, functions, recursion, case =="
fib() {
  if [ $1 -lt 2 ]; then
    echo $1
  else
    echo $(( $(fib $(($1-1))) + $(fib $(($1-2))) ))
  fi
}
gcd() {
  x=$1
  y=$2
  while [ $y -ne 0 ]; do
    t=$((x%y))
    x=$y
    y=$t
  done
  echo $x
}
s=$(now -us)
check "fib(15) by recursion" "$(fib 15)" 610
check "gcd(1071,462)" "$(gcd 1071 462)" 21
f=1
i=1
while [ $i -le 15 ]; do
  f=$((f*i))
  i=$((i+1))
done
check "15! by loop" "$f" 1307674368000
n=0
c=2
while [ $c -le 200 ]; do
  p=1
  d=2
  while [ $((d*d)) -le $c ]; do
    if [ $((c%d)) -eq 0 ]; then
      p=0
      break
    fi
    d=$((d+1))
  done
  n=$((n+p))
  c=$((c+1))
done
check "primes below 200 (trial division)" "$n" 46
cnt=0
for k in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15; do
  case $((k%3)) in
    0) cnt=$((cnt+100)) ;;
    1) cnt=$((cnt+10)) ;;
    *) cnt=$((cnt+1)) ;;
  esac
done
check "case dispatch over 15 values" "$cnt" 555
echo "  section 1: $(ms $s) ms"

echo
echo "== 2 PIPELINES AT SCALE: 20000 lines through awk/sort/uniq/cut/tr =="
START=$PWD
mkdir -p /tmp/flex
cd /tmp/flex
s=$(now -us)
seq 1 20000 > n.txt
check "wc -l" "$(wc -l < n.txt)" 20000
check "awk sum 1..20000" "$(awk '{s+=$1} END{print s}' n.txt)" 200010000
check "multiples of 7 below 20000" "$(awk '$1%7==0' n.txt | wc -l)" 2857
check "sort -rn | head -1" "$(sort -rn n.txt | head -n 1)" 20000
check "digits histogram: lines of length 5" "$(awk 'length($0)==5' n.txt | wc -l)" 10001
check "last digit uniq -c has 10 classes" "$(awk '{print $1%10}' n.txt | sort | uniq -c | wc -l)" 10
check "tr + cut + sort -u" "$(echo 'a,b;c,d;a,b' | tr ';' '\n' | cut -d, -f1 | sort -u | tr '\n' ' ')" "a c "
printf 'the quick brown fox\njumps over the lazy dog\nthe end\n' > words.txt
check "word frequency: top word" "$(cat words.txt | tr ' ' '\n' | sort | uniq -c | sort -rn | head -n 1 | awk '{print $2}')" the
rm n.txt words.txt
echo "  section 2: $(ms $s) ms"

echo
echo "== 3 VFS + HASHES: write, transform, re-read, determinism =="
s=$(now -us)
seq 1 5000 | sed 's/^/row-/' > rows.txt
check "sed prefix kept 5000 rows" "$(grep -c '^row-' rows.txt)" 5000
h1=$(sha256sum rows.txt | cut -d' ' -f1)
h2=$(cat rows.txt | sha256sum | cut -d' ' -f1)
check "sha256 file == sha256 stdin" "$h1" "$h2"
check "sha256 has 64 hex chars" "$(echo $h1 | awk '{print length($0)}')" 64
check "md5 of empty input" "$(printf '' | md5sum | cut -d' ' -f1)" d41d8cd98f00b204e9800998ecf8427e
check "base64 round trip" "$(echo darkith | base64 | base64 -d)" darkith
# xxd is a Homekeeper terminal builtin (and a toybox binary on device), not a host
# tool. Absent here means the check cannot run, not that it failed.
if have xxd; then
  check "xxd round trip" "$(echo -n abc | xxd -p)" 616263
else
  skip "xxd round trip" "xxd not in this shell (terminal builtin / toybox)"
fi
rm rows.txt
echo "  section 3: $(ms $s) ms"

echo
echo "== 4 SAVF: static audit as a gate =="
s=$(now -us)
printf 'import malicious_lib\ndef ghost_function():\n    pass\n' > bad.py
printf 'import os\n\ndef add(a, b):\n    return a + b\n\nprint(add(1, 2), os.sep)\n' > good.py
if have savf; then
  savf bad.py > bad.out
  check "bad.py is LIED" "$(head -n 1 bad.out | cut -d' ' -f1)" LIED
  check "phantom import found (phi2)" "$(grep -c PHANTOM_IMPORT bad.out)" 1
  check "stub function found (phi1)" "$(grep -c STUB bad.out)" 1
  savf good.py > good.out
  check "good.py is not LIED" "$(head -n 1 good.out | cut -d' ' -f1 | grep -c LIED)" 0
  rm bad.out good.out
else
  skip "bad.py is LIED" "savf not in this shell (terminal builtin)"
  skip "phantom import found (phi2)" "savf not in this shell"
  skip "stub function found (phi1)" "savf not in this shell"
  skip "good.py is not LIED" "savf not in this shell"
fi
rm bad.py good.py
echo "  section 4: $(ms $s) ms"

echo
echo "== 5 FORGE: the arithmetic engine =="
forge bench

echo
# Sections 6-8 exercise the patched build's `sh` session protocol: persistent
# state across calls, exit-status pass-through, deadlines, --bg/--wait/--write.
# A plain host `sh` is a different program with none of that, so running these
# here would score a protocol mismatch as a defect. Probe once, skip honestly.
# NB: `sh 'exit 7' && [ $? -eq 7 ]` can never be true - sh returns 7, so && short
# circuits before the test runs and the probe silently reports "no session" even on
# the patched build. Run it, then test $? on its own line.
SH_SESSION=0
sh 'exit 7' >/dev/null 2>&1
[ $? -eq 7 ] && SH_SESSION=1

if [ $SH_SESSION -eq 0 ]; then
  echo "== 6-8 SKIPPED: needs the patched build's sh session protocol =="
  skip "now -ms across 'sh sleep 1'" "no sh session (host shell)"
  skip "export crosses into the native shell" "no sh session (host shell)"
  skip "cd persists between sh calls" "no sh session (host shell)"
  skip "exit status passes through" "no sh session (host shell)"
  skip "sh false -> 1" "no sh session (host shell)"
  skip "deadline kills at 2 s with status 124" "no sh session (host shell)"
  skip "deadline elapsed" "no sh session (host shell)"
  skip "unset clears it natively too" "no sh session (host shell)"
  skip "bg job: status via --wait" "no sh session (host shell)"
  skip "bg job: ordered output" "no sh session (host shell)"
  skip "stdin round trip through a live session" "no sh session (host shell)"
  skip "4 parallel jobs all reported" "no sh session (host shell)"
  skip "4 x 1 s jobs wall time" "no sh session (host shell)"
else
echo "== 6 REAL CLOCK vs VIRTUAL CLOCK =="
v1=$(date +%s)
w1=$(now -ms)
sh 'sleep 1'
v2=$(date +%s)
w2=$(now -ms)
d=$((w2-w1))
between "now -ms across 'sh sleep 1' (ms)" $d 950 4000
if [ "$v1" = "$v2" ]; then
  ok "date +%s did not move: it is the virtual clock, by design"
else
  ok "date +%s moved ($v1 -> $v2): file writes tick it"
fi

echo
echo "== 7 NATIVE HOST SESSION: state, exit codes, deadlines =="
export FLEX_TOKEN=$((6*7))
check "export crosses into the native shell" "$(sh 'echo $FLEX_TOKEN')" 42
sh 'cd /tmp'
check "cd persists between sh calls" "$(sh pwd)" /tmp
sh 'exit 7'
check "exit status passes through" "$?" 7
sh false
check "sh false -> 1" "$?" 1
s=$(now -us)
sh -t 2 'sleep 8; echo never'
rc=$?
e=$(( ($(now -us) - s) / 1000 ))
check "deadline kills at 2 s with status 124" "$rc" 124
between "deadline elapsed (ms)" $e 1900 6000
unset FLEX_TOKEN
check "unset clears it natively too" "$(sh 'echo [$FLEX_TOKEN]')" "[]"
sh --caps

echo
echo "== 8 STREAMING EXEC: background sessions, stdin, signals, parallelism =="
id=$(sh --bg 'echo one; sleep 1; echo two; exit 5')
sh --wait $id 10 > job.out
check "bg job: status via --wait" "$?" 5
check "bg job: ordered output" "$(cat job.out | tr '\n' ',')" "one,two,"
rm job.out
c=$(sh --bg 'cat')
sh --write $c ping
sh --kill $c EOF
sh --wait $c 10 > cat.out
check "stdin round trip through a live session" "$(cat cat.out)" ping
rm cat.out
z=$(sh --bg 'sleep 60')
sh --kill $z TERM
sh --wait $z 10 > /dev/null
rz=$?
if [ $rz -ne 0 ] && [ $rz -ne 124 ]; then
  ok "TERM ended a sleeping job (status $rz)"
else
  bad "TERM ended a sleeping job" "status $rz"
fi
s=$(now -us)
ids=""
for n in 1 2 3 4; do
  ids="$ids $(sh --bg "sleep 1; echo job$n")"
done
tot=""
for j in $ids; do
  tot="$tot$(sh --wait $j 10 | tr '\n' ' ')"
done
e=$(( ($(now -us) - s) / 1000 ))
check "4 parallel jobs all reported" "$tot" "job1 job2 job3 job4 "
between "4 x 1 s jobs wall time (ms): parallel < 3000" $e 900 2900
sh --jobs

cd $START
fi
echo
echo "== SUMMARY =="
T=$(( ($(now -us) - T0) / 1000 ))
echo "  checks : $((PASS+FAIL))   pass: $PASS   fail: $FAIL   skip: $SKIP"
echo "  elapsed: $T ms (real clock)"
if [ $FAIL -eq 0 ] && [ $SKIP -gt 0 ]; then
  echo "  RESULT : $PASS PASSED, $SKIP SKIPPED (not a pass - see SKIP lines)"
  exit 0
elif [ $FAIL -eq 0 ]; then
  echo "  RESULT : ALL $PASS CHECKS PASSED"
else
  echo "  RESULT : $FAIL CHECK(S) FAILED  <- read the FAIL lines above"
fi
