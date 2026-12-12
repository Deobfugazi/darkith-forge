# darkith_bench.sh — Darkith terminal benchmark with the REAL clock.
# Run inside the Homekeeper terminal:   source /sdcard/Download/darkith_bench.sh     (or paste it)
#
# Why not `date`: in TermKit `date`/`stat`/`ls` use a deterministic VIRTUAL clock (1 s per file write), and
# `sleep` is a no-op by design (a tab must never freeze). `now` reads the device clock; `sh` runs real
# processes in the persistent host session, so `sh sleep` is real. Times below are microseconds (us).
RUNS=10
echo "=== DARKITH BENCH  (real clock: now -us) ==="
echo "start   : $(now --iso)"
echo "virtual : date +%s = $(date +%s)   <- ignore, not wall time"

echo "=== 1 VFS pipeline (pure in-memory VFS under /tmp, seq|cat|grep|wc), $RUNS runs ==="
mkdir -p /tmp/dkbench
cd /tmp/dkbench
sum=0; min=999999999; max=0; i=0
while [ $i -lt $RUNS ]; do
  s=$(now -us)
  seq 1 5000 > v.txt
  cat v.txt | grep 999 > out.txt
  e=$(now -us)
  d=$((e-s)); sum=$((sum+d))
  [ $d -lt $min ] && min=$d
  [ $d -gt $max ] && max=$d
  i=$((i+1))
done
echo "VFS_MATCHES : $(wc -l < out.txt) lines (expect 5)"
echo "VFS_US      : mean $((sum/RUNS))  min $min  max $max  spread $((max-min))"
rm v.txt out.txt

echo "=== 2 SAVF static audit, $RUNS runs ==="
printf 'import malicious_lib\ndef ghost_function():\n    pass\n' > e.py
sum=0; min=999999999; max=0; i=0
while [ $i -lt $RUNS ]; do
  s=$(now -us); savf e.py > /dev/null; e=$(now -us)
  d=$((e-s)); sum=$((sum+d))
  [ $d -lt $min ] && min=$d
  [ $d -gt $max ] && max=$d
  i=$((i+1))
done
savf e.py
echo "SAVF_US     : mean $((sum/RUNS))  min $min  max $max  spread $((max-min))"
rm e.py

echo "=== 3 FORGE arithmetic ==="
forge bench

echo "=== 4 SD-CARD I/O through the bridge (real device storage) ==="
mkdir -p /sdcard/Darkith/Bench
s=$(now -us); seq 1 10000 > /sdcard/Darkith/Bench/m.txt; e=$(now -us)
echo "SD_WRITE_10000_LINES_US : $((e-s))"
s=$(now -us); n=$(wc -l < /sdcard/Darkith/Bench/m.txt); e=$(now -us)
echo "SD_READ_COUNT_US        : $((e-s))   lines=$n (expect 10000)"
echo "SD_SIZE                 : $(du -h /sdcard/Darkith/Bench/m.txt)"
rm /sdcard/Darkith/Bench/m.txt

echo "=== 5 NATIVE host session (real processes, real time) ==="
s=$(now -us); sh 'sleep 1'; e=$(now -us)
echo "NATIVE_SLEEP_1S_US : $((e-s))   (expect ~1000000 + spawn)"
s=$(now -us); sh 'true'; e=$(now -us)
echo "NATIVE_SPAWN_US    : $((e-s))   (one process round-trip through the bridge)"
sh 'echo cores=$(nproc 2>/dev/null); echo uname=$(uname -sr)'
sh 'i=0; while [ $i -lt 50000 ]; do i=$((i+1)); done; echo native_loop=$i'
s=$(now -us); sh 'i=0; while [ $i -lt 50000 ]; do i=$((i+1)); done'; e=$(now -us)
echo "NATIVE_LOOP_50000_US : $((e-s))"
sh -t 2 'sleep 5'; echo "DEADLINE_STATUS : $? (expect 124 = killed at 2 s)"

echo "=== done: $(now --iso) ==="
