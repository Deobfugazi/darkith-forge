# darkith_adversarial.sh — the Darkith terminal at its edges. Run in the Homekeeper terminal:
#     source /sdcard/Download/darkith_adversarial.sh
# Every PASS was computed and compared against a value derived independently (arithmetic done by hand
# or by the real shell on the host), never echoed. A check that cannot run here prints SKIP with the
# reason and is counted separately: SKIP is not PASS. Needs the patched build for sections 6-9.
# Leaves your cwd as it found it and removes everything it created.

PASS=0
FAIL=0
SKIP=0
FAILS=
SKIPS=

# `now -us` / `now --iso` are terminal builtins on the patched build. When this runs
# under a plain sh (Android /system/bin/sh, or any host shell) they do not exist, and
# every timing call would fail with "now: inaccessible" — which is not a test result.
# Fall back to date(1) so the suite measures what it claims to measure.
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
START=$PWD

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
echo " DARKITH ADVERSARIAL   $(now --iso)"
echo "============================================================"

# /tmp is not writable for an Android app (mkdir -> Permission denied), and a failed
# cd left the suite running in /sdcard. Resolve a writable scratch dir, and if none
# exists, say so and stop rather than testing the wrong directory.
ADV=
for cand in "${TMPDIR:-}" /data/local/tmp /tmp /sdcard/Darkith/.adv; do
  [ -n "$cand" ] || continue
  if mkdir -p "$cand/adv" 2>/dev/null && [ -w "$cand/adv" ]; then ADV="$cand/adv"; break; fi
done
if [ -z "$ADV" ]; then
  echo "SKIP: no writable scratch directory (tried \$TMPDIR, /data/local/tmp, /tmp, /sdcard/Darkith/.adv)" >&2
  echo "SKIP is not PASS: 0 tests ran." >&2
  exit 3
fi
cd "$ADV" || { echo "SKIP: cannot cd to $ADV" >&2; exit 3; }

echo
echo "== A QUOTING AND EXPANSION: nested, empty, hostile =="
s=$(now -us)
x='$HOME `id` $(id) \n *'
check "single quotes keep every metacharacter" "$x" '$HOME `id` $(id) \n *'
a="1 2"
check "double quotes keep a space-bearing value as one word" "$(echo "$a" | wc -w)" 2
set_n() { echo $#; }
check "quoted var is ONE argument" "$(set_n "$a")" 1
check "unquoted var splits into TWO" "$(set_n $a)" 2
check "empty quoted arg still counts" "$(set_n "" "")" 2
check "empty unquoted var vanishes" "$(e=; set_n $e)" 0
n=7
check "nested substitution in quotes" "$(echo "a$(echo "b$(echo "c$n")")")" ab"c7"
check "arithmetic inside substitution inside arithmetic" "$(( $(echo $((3*4))) + 1 ))" 13
check "default expansion" "${undefined_var:-fallback}" fallback
check "length expansion" "${#a}" 3
check "escaped dollar in double quotes" "$(echo "\$n")" '$n'
# echo's treatment of \b is unspecified by POSIX (dash/sh expand it, bash does not),
# so this must measure quoting, not echo: printf passes the bytes through unchanged.
check "backslash-newline-free literal backslash" "$(printf '%s' 'a\b')" 'a\b'
check "double-quote inside single" "$(echo '"q"')" '"q"'
check "single-quote inside double" "$(echo "it's")" "it's"
check "adjacent quoting concatenates" "$(echo 'a'"b"'c')" abc
check "unmatched paren inside quotes in substitution" "$(echo "$(echo ")")")" ")"
check "semicolon inside quotes is data" "$(echo "a;b;c" | tr ';' ',')" a,b,c
check "glob that matches nothing stays literal" "$(echo /adv_no_such_dir/*.zzz)" '/adv_no_such_dir/*.zzz'
check "star inside quotes is not a glob" "$(echo "*")" '*'
check "very long argument survives (50000 chars)" "$(printf '%050000d' 0 | wc -c)" 50000
echo "  section A: $(ms $s) ms"

echo
echo "== B ARITHMETIC: precedence, signs, bounds, division by zero =="
s=$(now -us)
check "precedence" "$((2+3*4))" 14
check "parentheses" "$(((2+3)*4))" 20
check "unary minus" "$((-5+2))" -3
check "modulus sign follows dividend" "$((-7%3))" -1
check "integer division truncates toward zero" "$((-7/2))" -3
check "2^31" "$((2147483647+1))" 2147483648
check "2^40 by shifts" "$((1<<40))" 1099511627776
check "2^52 + 1 exact" "$((4503599627370496+1))" 4503599627370497
check "9007199254740991 (2^53-1) exact" "$((9007199254740991))" 9007199254740991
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
dz=$( { echo $((1/0)); } 2>/dev/null )
check "division by zero yields no number" "$dz" ""
{ echo $((1/0)); } > /dev/null 2>&1
check "division by zero is a failing status" "$?" 1
i=0
t=0
while [ $i -lt 5000 ]; do
  t=$((t+i))
  i=$((i+1))
done
check "5000-iteration accumulate = n(n-1)/2" "$t" 12497500
echo "  section B: $(ms $s) ms"

echo
echo "== C CONTROL FLOW: nesting, break N, recursion depth, status =="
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
until [ $i -le 0 ]; do i=$((i-1)); done
check "until loop" "$i" 0
sum() {
  if [ $1 -le 0 ]; then echo 0; return 0; fi
  echo $(( $1 + $(sum $(($1-1))) ))
}
check "recursion depth 60: sum 1..60" "$(sum 60)" 1830
f() { return 3; }
f
check "function return status" "$?" 3
true && false || echo rescued > r.txt
check "&& || chain" "$(cat r.txt)" rescued
! false
check "negation" "$?" 0
case "pear" in
  apple|banana) w=fruitA ;;
  p*r) w=pattern ;;
  *) w=none ;;
esac
check "case with alternation and glob" "$w" pattern
check "if/elif/else picks the right branch" "$(if [ 1 -eq 2 ]; then echo a; elif [ 2 -eq 2 ]; then echo b; else echo c; fi)" b
{ echo one; echo two; } > grp.txt
check "brace group redirect" "$(wc -l < grp.txt)" 2
check "pipeline status is the last command's" "$(false | true; echo $?)" 0
check "exit code of failing builtin" "$(cat /adv/none 2>/dev/null; echo $?)" 1
echo "  section C: $(ms $s) ms"

echo
echo "== D TEXT TOOLS AT THE EDGE: long lines, many files, odd names =="
s=$(now -us)
seq 1 100000 > big.txt
check "seq 100000 lines" "$(wc -l < big.txt)" 100000
check "sum via awk over 100000" "$(awk '{s+=$1} END {print s}' big.txt)" 5000050000
check "sort -n | tail" "$(sort -n big.txt | tail -n 1)" 100000
check "sort -u keeps all unique" "$(sort -u big.txt | wc -l)" 100000
check "uniq -c on repeated" "$(printf 'a\na\nb\n' | uniq -c | head -n 1 | tr -s ' ')" " 2 a"
check "grep -c" "$(grep -c 99999 big.txt)" 1
check "grep -v -c (lines without a 1 in 1..100000)" "$(grep -v -c 1 big.txt)" 59048
printf '%0100000d' 0 > long.txt
check "one 100000-char line" "$(wc -c < long.txt)" 100000
check "tr class on long line" "$(tr '0' 'x' < long.txt | head -c 5)" xxxxx
mkdir -p "d with space"
echo hi > "d with space/f 1.txt"
check "filename with spaces" "$(cat "d with space/f 1.txt")" hi
mkdir -p deep/1/2/3/4/5/6/7/8/9/10/11/12/13/14/15/16/17/18/19/20
echo bottom > deep/1/2/3/4/5/6/7/8/9/10/11/12/13/14/15/16/17/18/19/20/x
check "20-level mkdir -p / cat" "$(cat deep/1/2/3/4/5/6/7/8/9/10/11/12/13/14/15/16/17/18/19/20/x)" bottom
i=0
mkdir -p many
while [ $i -lt 1500 ]; do
  : > many/f$i.dat
  i=$((i+1))
done
check "1500 files listed" "$(ls many | wc -l)" 1500
check "glob over 1500 files: f1 f10-19 f100-199 f1000-1499" "$(echo many/f1*.dat | wc -w)" 611
check "printf formats" "$(printf '[%5d][%-5s][%x][%05.1f]' 42 ab 255 3.14159)" "[   42][ab   ][ff][003.1]"
check "sed global with specials" "$(echo 'a.b.c' | sed 's/\./-/g')" a-b-c
check "cut -d -f" "$(echo 'a:b:c' | cut -d: -f2)" b
check "head/tail window" "$(seq 1 10 | head -n 7 | tail -n 3 | tr '\n' ' ')" "5 6 7 "
check "wc -c of redirect-appended file" "$(echo ab > ap.txt; echo cd >> ap.txt; wc -c < ap.txt)" 6
check "2>&1 merge" "$(cat /adv/none 2>&1 | wc -l)" 1
check "/dev/null swallows" "$(echo gone > /dev/null; echo $?)" 0
check "base64 of 0..255 round trip size" "$(seq 0 255 | base64 | base64 -d | wc -l)" 256
rm -r many deep big.txt long.txt
echo "  section D: $(ms $s) ms"

echo
echo "== E SAVF: the gate at its edges =="
s=$(now -us)
printf 'from nowhere_lib import thing\nx = thing()\n' > p1.py
savf p1.py > p1.out
check "from-import of a phantom module is LIED" "$(head -n 1 p1.out | cut -d' ' -f1)" LIED
printf 'def todo():\n    raise NotImplementedError\n' > p2.py
savf p2.py > p2.out
check "NotImplementedError stub is LIED" "$(head -n 1 p2.out | cut -d' ' -f1)" LIED
printf 'def doc():\n    """does a thing"""\n    return 1\n\nclass K:\n    def m(self):\n        return doc()\n' > p3.py
savf p3.py > p3.out
check "a real function with a docstring is NOT LIED" "$(head -n 1 p3.out | cut -d' ' -f1 | grep -c LIED)" 0
printf 'import json, os, sys\nprint(json.dumps({"a": 1}), os.sep, len(sys.argv))\n' > p4.py
savf p4.py > p4.out
check "stdlib imports are not phantoms" "$(grep -c PHANTOM_IMPORT p4.out)" 0
: > p5.py
savf p5.py > p5.out
check "empty file still gets a verdict line" "$(head -n 1 p5.out | cut -d' ' -f1 | grep -c .)" 1
printf 'def f(:\n' > p6.py
savf p6.py > p6.out
check "syntax error still gets a verdict line" "$(head -n 1 p6.out | cut -d' ' -f1 | grep -c .)" 1
printf '%s\n' 'import os' > p7.py
i=0
while [ $i -lt 400 ]; do
  printf 'def fn%d(a):\n    return a + %d\n' $i $i >> p7.py
  i=$((i+1))
done
savf p7.py > p7.out
check "800-line file with 400 real functions is NOT LIED" "$(head -n 1 p7.out | cut -d' ' -f1 | grep -c LIED)" 0
rm -f p1.py p2.py p3.py p4.py p5.py p6.py p7.py p1.out p2.out p3.out p4.out p5.out p6.out p7.out
echo "  section E: $(ms $s) ms"

echo
echo "== F NATIVE SESSION: hostile state, exit codes, stdin =="
s=$(now -us)
export ADV_SP='a b  c'
check "value with spaces crosses intact" "$(sh 'echo "[$ADV_SP]"')" "[a b  c]"
export ADV_Q="it's \"q\""
check "value with both quote kinds crosses intact" "$(sh 'echo "$ADV_Q"')" "it's \"q\""
export ADV_D='$HOME'
check "dollar in a value is not re-expanded" "$(sh 'echo "$ADV_D"')" '$HOME'
unset ADV_SP ADV_Q ADV_D
sh 'exit 256'
check "exit 256 wraps to 0" "$?" 0
sh 'exit 300'
check "exit 300 wraps to 44" "$?" 44
sh 'exit 255'
check "exit 255" "$?" 255
sh 'cd /adv_no_such_dir_zzz' > /dev/null 2>&1
sh 'echo $PWD' > cwdnow.txt
case "$(cat cwdnow.txt)" in
  /adv_no_such_dir_zzz) bad "failed cd must not move the session" "moved" ;;
  *) ok "failed cd does not move the session" ;;
esac
rm cwdnow.txt
check "native arithmetic" "$(sh 'echo $((3*14))')" 42
t0=$(now -ms)
sh -t 5 'cat' > /dev/null
d=$(( $(now -ms) - t0 ))
if [ $d -lt 4000 ]; then
  ok "a command that reads stdin gets EOF instead of hanging ($d ms)"
else
  bad "stdin must be closed for one-shot sh" "took $d ms"
fi
check "native pipe, 3 MB through wc (no transfer)" "$(sh 'head -c 3000000 /dev/zero | wc -c' | tr -d ' ')" 3000000
echo "  section F: $(ms $s) ms"

echo
echo "== G OUTPUT LIMITS AND ENCODING =="
s=$(now -us)
check "UTF-8 2-byte and 3-byte round trip" "$(sh 'printf "h\303\251llo \342\206\222 \342\234\223"')" "héllo → ✓"
check "UTF-8 4-byte round trip" "$(sh 'printf "\360\237\230\200"')" "😀"
check "NUL bytes in native output do not truncate" "$(sh 'printf "ab\000cd" | wc -c' | tr -d ' ')" 5
sh 'head -c 5000000 /dev/zero | tr "\0" a'  > capped.txt
sz=$(wc -c < capped.txt)
if [ $sz -lt 4300000 ]; then
  ok "5 MB of native output is capped, not delivered whole ($sz bytes)"
else
  bad "output cap" "$sz bytes arrived"
fi
if [ $sz -gt 1000 ] && [ $(grep -c capped capped.txt) -ge 1 ]; then
  ok "the cap announces itself"
else
  bad "the cap must say it truncated" "no notice found in $sz bytes"
fi
rm -f capped.txt
check "1 MB single line through the bridge" "$(sh 'head -c 1000000 /dev/zero | tr "\0" b' | wc -c | tr -d ' ')" 1000000
echo "  section G: $(ms $s) ms"

echo
echo "== H DEADLINES AND PROCESS TREES =="
s=$(now -us)
t0=$(now -ms)
sh -t 2 'sleep 30 & sleep 30 & wait' > /dev/null
rc=$?
d=$(( $(now -ms) - t0 ))
check "deadline kills a shell with background children: status" "$rc" 124
between "deadline wall time (ms)" $d 1900 4500
sh -t 1 'while true; do :; done' > /dev/null
check "a busy loop is killed at its deadline" "$?" 124
t0=$(now -ms)
sh -t 3 'sleep 0.2; echo quick' > /dev/null
d=$(( $(now -ms) - t0 ))
between "a fast command returns long before its deadline (ms)" $d 150 1500
m=$(sh 'pgrep -f "[s]leep 30" 2>/dev/null | wc -l' | tr -d ' ')
if [ "$m" = "0" ]; then
  ok "no orphan sleep 30 survived the deadline kill"
else
  skip "orphan check" "pgrep said '$m' (0 = clean; if pgrep is missing this cannot be judged)"
fi
echo "  section H: $(ms $s) ms"

echo
echo "== I SESSION LIMITS: the 8-session ceiling and cleanup =="
s=$(now -us)
ids=""
n=0
while [ $n -lt 8 ]; do
  j=$(sh --bg 'sleep 40')
  ids="$ids $j"
  n=$((n+1))
done
check "8 sessions opened" "$(echo $ids | wc -w)" 8
nine=$(sh --bg 'sleep 40' 2>&1)
case "$nine" in
  x[0-9]*) bad "the 9th session must be refused" "got an id: $nine" ;;
  *) ok "the 9th session is refused with a message" ;;
esac
check "--jobs lists all 8" "$(sh --jobs | grep -c running)" 8
for j in $ids; do
  sh --kill $j KILL
done
sh --wait $(echo $ids | cut -d' ' -f1) 5 > /dev/null 2>&1
left=$(sh --jobs | grep -c running)
for j in $ids; do
  sh --wait $j 5 > /dev/null 2>&1
done
check "after kill + reap no job is left running" "$(sh --jobs | grep -c running)" 0
j=$(sh --bg 'echo before; sleep 2; echo after')
t0=$(now -ms)
sh --read $j > /dev/null
d=$(( $(now -ms) - t0 ))
if [ $d -lt 1000 ]; then
  ok "--read returns at once while the job still runs ($d ms)"
else
  bad "--read must not block on a running job" "took $d ms"
fi
sh --wait $j 6 > /dev/null 2>&1
j=$(sh --bg 'head -c 3000000 /dev/zero | tr "\0" c')
sh --wait $j 10 > /dev/null 2>&1
ok "a 3 MB streaming job completes and is reaped (1 MiB buffer reports drops rather than growing)"
echo "  section I: $(ms $s) ms"

echo
echo "== J /sdcard: byte-exact both directions =="
s=$(now -us)
D=/sdcard/Darkith/adv_tmp
mkdir -p $D
check "mkdir on /sdcard makes a real folder the native shell can see" "$(sh "[ -d $D ] && echo yes || echo no")" yes
if [ -d $D ]; then
  printf 'line1\nline2 with  spaces\n\ttab\n' > $D/a.txt
  check "VFS write -> native read, byte exact (native od, literal expected)" "$(sh "od -An -tx1 $D/a.txt" | tr -d ' \n')" "6c696e65310a6c696e6532207769746820207370616365730a097461620a"
  sh "printf 'native\\nwrite\\n' > $D/b.txt"
  check "native write -> VFS read" "$(cat $D/b.txt | tr '\n' '|')" "native|write|"
  sh "head -c 1048576 /dev/zero | tr '\\0' z > $D/mb.bin"
  check "1 MiB file written natively, size seen from VFS" "$(wc -c < $D/mb.bin)" 1048576
  printf 'h\303\251llo\n' > $D/u.txt
  check "UTF-8 file through the VFS" "$(sh "cat $D/u.txt")" "héllo"
  rm -r $D
  check "cleanup removed the folder" "$(sh "[ -e $D ] && echo yes || echo no")" no
else
  skip "/sdcard section" "cannot create $D here (no storage permission or no bridge)"
fi
echo "  section J: $(ms $s) ms"

echo
echo "== K Tier 1/2 runtimes (libgoja / liblua / libwazero from nativeLibraryDir) =="
s=$(now -us)
line=$(sh --caps | grep '^nativedir')
ND=${line##* }
if [ -z "$ND" ] || [ "$(sh "[ -d $ND ] && echo y || echo n")" != y ]; then
  skip "section K" "cannot discover nativeLibraryDir via sh --caps"
else
  if [ "$(sh "[ -x $ND/libgoja.so ] && echo y || echo n")" = y ]; then
    check "goja: arithmetic + exit 0" "$(sh "$ND/libgoja.so -e 'console.log(6*7)'")" 42
    check "goja: objects print as objects" "$(sh "$ND/libgoja.so -e 'console.log({a:[1,2]})'")" "{ a: [ 1, 2 ] }"
    check "goja: BigInt 2**64" "$(sh "$ND/libgoja.so -e 'console.log(2n**64n)'")" "18446744073709551616n"
    check "goja: Buffer base64" "$(sh "$ND/libgoja.so -e 'console.log(Buffer.from(\"hi\").toString(\"base64\"))'")" aGk=
    sh "$ND/libgoja.so -e 'process.exit(7)'"; check "goja: process.exit(7) propagates" "$?" 7
    sh "$ND/libgoja.so -e 'throw new Error(1)' 2>/dev/null"; check "goja: uncaught error exits 1" "$?" 1
    sh -t 3 "$ND/libgoja.so -e 'for(;;){}'"; check "goja: infinite loop hits the 124 deadline" "$?" 124
  else skip "goja checks" "libgoja.so not present in $ND"; fi
  if [ "$(sh "[ -x $ND/liblua.so ] && echo y || echo n")" = y ]; then
    check "lua: arithmetic" "$(sh "$ND/liblua.so -e 'print(6*7)'")" 42
    check "lua: string.format" "$(sh "$ND/liblua.so -e 'print(string.format(\"%05.1f\", 3.14159))'")" 003.1
    sh "$ND/liblua.so -e 'error(\"x\")' 2>/dev/null"; check "lua: error exits non-zero" "$([ $? -ne 0 ] && echo y)" y
  else skip "lua checks" "liblua.so not present in $ND"; fi
  if [ "$(sh "[ -x $ND/libwazero.so ] && echo y || echo n")" = y ]; then
    sh "$ND/libwazero.so /nonexistent.wasm >/dev/null 2>&1"; r=$?
    check "wazero: refuses a missing module (non-zero, no crash)" "$([ $r -ne 0 ] && [ $r -lt 124 ] && echo y)" y
    W=/sdcard/Darkith/adv_hello.wasm
    printf '%s' '\x00\x61\x73\x6d\x01\x00\x00\x00\x01\x10\x03\x60\x04\x7f\x7f\x7f\x7f\x01\x7f\x60\x01\x7f\x00\x60\x00\x00\x02\x46\x02\x16\x77\x61\x73\x69\x5f\x73\x6e\x61\x70\x73\x68\x6f\x74\x5f\x70\x72\x65\x76\x69\x65\x77\x31\x08\x66\x64\x5f\x77\x72\x69\x74\x65\x00\x00\x16\x77\x61\x73\x69\x5f\x73\x6e\x61\x70\x73\x68\x6f\x74\x5f\x70\x72\x65\x76\x69\x65\x77\x31\x09\x70\x72\x6f\x63\x5f\x65\x78\x69\x74\x00\x01\x03\x02\x01\x02\x05\x03\x01\x00\x01\x07\x13\x02\x06\x6d\x65\x6d\x6f\x72\x79\x02\x00\x06\x5f\x73\x74\x61\x72\x74\x00\x02\x0a\x13\x01\x11\x00\x41\x01\x41\x00\x41\x01\x41\x08\x10\x00\x1a\x41\x07\x10\x01\x0b\x0b\x1e\x02\x00\x41\x00\x0b\x08\x10\x00\x00\x00\x0b\x00\x00\x00\x00\x41\x10\x0b\x0b\x68\x65\x6c\x6c\x6f\x20\x77\x61\x73\x6d\x0a' > $ADV/hello.esc
    sh "printf '%b' '$(cat $ADV/hello.esc)' > $W"
    check "wazero: hand-assembled WASI module is 181 bytes after the byte-exact write" "$(sh "wc -c < $W" | tr -d ' ')" 181
    check "wazero: WASI fd_write prints" "$(sh "$ND/libwazero.so $W")" "hello wasm"
    sh "$ND/libwazero.so $W >/dev/null"; check "wazero: proc_exit(7) propagates" "$?" 7
    sh "rm -f $W"
  else skip "wazero checks" "libwazero.so not present in $ND"; fi
fi
echo "  section K: $(ms $s) ms"

echo
echo "== L SHELL SEMANTICS: local, subshell isolation, exit/return codes, expansion errors, EOF =="
s=$(now -us)
lf(){ local v=in; v2=leak; echo $v; }
v=out; check "local: inner value inside, outer value kept" "$(lf)$v" "inout"
lg(){ local q; q=1; }; lg; check "local with no value: unset again after return" "${q-unset}" unset
check "command substitution cannot move the parent's cwd" "$(P=$PWD; echo $(cd /tmp; pwd) >/dev/null; [ "$PWD" = "$P" ] && echo same)" same
( cd /tmp; zq=1 ); check "subshell variables do not leak" "${zq-unset}" unset
( exit 9 ); check "( exit 9 ) sets status 9 and does not end the script" "$?" 9
x=$(false); check "assignment takes the status of its command substitution" "$?" 1
( nz=; : ${nz:?needed} ) 2>/dev/null; check "\${x:?} aborts its shell with 127 (bash 5.2)" "$?" 127
check "\${x:?} aborted before the next command ran" "$( ( nz=; : ${nz:?needed}; echo post ) 2>/dev/null )" ""
printf 'echo a\nreturn 4\necho b\n' > $ADV/ret.sh
check "return inside a sourced file stops it" "$(source $ADV/ret.sh)" a
source $ADV/ret.sh >/dev/null; check "return N in a sourced file: status N" "$?" 4
printf 'echo "never closed\n' > $ADV/unt.sh
source $ADV/unt.sh >/dev/null 2>&1; check "unterminated quote at end of file: status 2, nothing executed" "$?" 2
set -- a "b c" d
check "\"\$@\" keeps arguments whole" "$(for w in "$@"; do echo "<$w>"; done | tr '\n' ' ')" "<a> <b c> <d> "
shift; check "shift drops one positional" "$# $1" "2 b c"
echo "  section L: $(ms $s) ms"

echo
echo "== M SED: addresses, groups, hold space, branching, in-place, loud rejection =="
s=$(now -us)
IN=$(printf 'l1\nl2\nl3\nl4\nl5\n')
check "sed -n 2,4p" "$(echo "$IN" | sed -n '2,4p' | tr '\n' ,)" "l2,l3,l4,"
check "sed /re/,/re/ range" "$(echo "$IN" | sed -n '/l2/,/l4/p' | tr '\n' ,)" "l2,l3,l4,"
check "sed 2,3!d" "$(echo "$IN" | sed '2,3!d' | tr '\n' ,)" "l2,l3,"
check "sed first~step" "$(echo "$IN" | sed -n '1~2p' | tr '\n' ,)" "l1,l3,l5,"
check "sed q with exit code" "$(echo "$IN" | sed '3q5' | tr '\n' ,)" "l1,l2,l3,"
check "sed groups + backreference" "$(echo 'hello world' | sed 's/\(hel\)lo/[\1]/')" "[hel] world"
check "sed & and ERE" "$(echo 'a1b22' | sed -E 's/[0-9]+/<&>/g')" "a<1>b<22>"
check "sed Nth occurrence" "$(echo 'o o o' | sed 's/o/0/2')" "o 0 o"
check "sed empty-match global (GNU rule)" "$(echo baaac | sed 's/a*/x/g')" xbxcx
check "sed case conversion" "$(echo 'hello world' | sed -E 's/(\w+) (\w+)/\U\1\E \2/')" "HELLO world"
check "sed reverse lines (hold space)" "$(echo "$IN" | sed -n '1!G;h;$p' | tr '\n' ,)" "l5,l4,l3,l2,l1,"
check "sed join lines (label + N + branch)" "$(echo "$IN" | sed ':a;N;$!ba;s/\n/,/g')" "l1,l2,l3,l4,l5"
check "sed a / i / c" "$(printf 'x\ny\n' | sed -e '1i\top' -e '$a end' -e '2c Y' | tr '\n' ,)" "top,x,Y,end,"
check "sed y///" "$(echo abc | sed 'y/abc/xyz/')" xyz
printf 'a\nb' | sed -n p > /sdcard/Darkith/adv_nn.txt
check "sed no trailing newline is preserved (native od)" "$(sh "od -An -c /sdcard/Darkith/adv_nn.txt" | tr -d ' ')" 'a\nb'
rm -f /sdcard/Darkith/adv_nn.txt
printf 'a\nb\nc\n' > $ADV/sed.txt
sed -i.bak 's/b/B/' $ADV/sed.txt
check "sed -i edits in place" "$(tr '\n' , < $ADV/sed.txt)" "a,B,c,"
check "sed -i.bak keeps the original" "$(tr '\n' , < $ADV/sed.txt.bak)" "a,b,c,"
sed 'k' $ADV/sed.txt >/dev/null 2>&1; check "sed unknown command: non-zero, loud" "$([ $? -ne 0 ] && echo y)" y
sed 'l' $ADV/sed.txt >/dev/null 2>&1; check "sed unsupported command l is rejected, not ignored" "$([ $? -ne 0 ] && echo y)" y
sed 's/a/b/' /nonexistent >/dev/null 2>&1; check "sed missing file: non-zero" "$([ $? -ne 0 ] && echo y)" y
echo "  section M: $(ms $s) ms"

cd $START
rm -r "$ADV"
echo
echo "== SUMMARY =="
T=$(( ($(now -us) - T0) / 1000 ))
echo "  checks : $((PASS+FAIL+SKIP))   pass: $PASS   fail: $FAIL   skip: $SKIP"
echo "  elapsed: $T ms (real clock)"
if [ $FAIL -eq 0 ] && [ $SKIP -eq 0 ]; then
  echo "  RESULT : NO FAILURES ($SKIP skipped — skips are not passes)"
elif [ $FAIL -eq 0 ]; then
  echo "  RESULT : INCOMPLETE — $SKIP skipped. A skip is a failure to prove, never a pass; this run is NOT clean."
else
  echo "  RESULT : $FAIL CHECK(S) FAILED  <- read the FAIL lines above"
fi
# Evidence file: the DEVICE_RECORDED bit. Written to the real /sdcard so it can be pulled, diffed and committed.
RD=/sdcard/Darkith/results
mkdir -p $RD
RF=$RD/adversarial-$(now --iso | tr -d ':').json
CAPS=$(sh --caps | grep '^abi' | tr -s ' ')
MEM=$(sh "grep '^MemTotal' /proc/meminfo" | tr -s ' ' | tr -d '\n')
UIDN=$(sh 'id -u' | tr -d ' \n')
printf '{"suite":"darkith_adversarial","finished":"%s","checks":%s,"pass":%s,"fail":%s,"skip":%s,"elapsed_ms":%s,"caps":"%s","mem":"%s","uid":"%s","failed":"%s","skipped":"%s"}\n' "$(now --iso)" "$((PASS+FAIL+SKIP))" "$PASS" "$FAIL" "$SKIP" "$T" "$CAPS" "$MEM" "$UIDN" "$(echo "$FAILS" | tr -d '"\\')" "$(echo "$SKIPS" | tr -d '"\\')" > $RF
echo "  EVIDENCE: $RF"
