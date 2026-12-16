#!/system/bin/sh
# Runs the five ported pages against a stand-in for the real bridge, then checks
# that the port did not change how they look.
#
# Needs a Chromium or Chrome binary and playwright-core:
#   npm i playwright-core
#   CHROME=/system/bin/chromium sh tools/hkb_harness/run.sh
set -u
DIR=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$DIR/../.." && pwd)
export NODE_PATH="${NODE_PATH:-$ROOT/node_modules}"
CHROME="${CHROME:-/usr/bin/chromium}"
export CHROME

fail=0
echo "== file commander =="
node "$DIR/test_files.js" "$ROOT/app/src/main/assets/darkith-omega-file-commander.html" || fail=1
echo
echo "== homekeeper, diamondkeep, termkit, omni player =="
node "$DIR/test_rest.js" || fail=1
echo
echo "== termkit network commands (cd, git, curl, wget) =="
node "$DIR/test_termkit_net.js" || fail=1
echo
echo "== aesthetics =="
node "$DIR/aesthetic.js" || fail=1

if [ "$fail" -ne 0 ]; then echo "HKB HARNESS: FAIL"; exit 1; fi
echo "HKB HARNESS: PASS"
