#!/usr/bin/env bash
# Prove the 19 Kotlin files carry no broken comment block, using kotlinc's own lexer
# as the judge. A Python scanner is NOT trusted here: prose inside a comment contains
# apostrophes ("the donor's"), so once the opening /* is stripped the scanner mistakes
# them for char literals and reports clean on a file that cannot compile. kotlinc has
# no such weakness. Logs to disk; the terminal is a liar (SPI-4).
#
# Two signatures of the stripped-marker defect, both verified against synthetic controls:
#   opening /* removed  -> "expecting a top level declaration"
#   closing */ removed  -> "unclosed comment"
set -u
# SCAN_ROOT lets a negative control point the same check at a planted tree.
# TOOL_ROOT stays on this checkout: the toolchain and the 19-file list are the
# instrument, and the instrument must not move when the specimen does.
TOOL_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
ROOT="${SCAN_ROOT:-$TOOL_ROOT}"
OUT="${1:-$ROOT/proof/comment_balance}"
mkdir -p "$OUT"
LOG="$OUT/kotlinc_comment_scan.log"
: > "$LOG"

KT="${KOTLINC:-}"
if [ -z "$KT" ]; then
  for c in "$TOOL_ROOT"/.tools/*/bin/kotlinc "$TOOL_ROOT"/.tools/kotlinc/bin/kotlinc; do
    [ -x "$c" ] && { KT="$c"; break; }
  done
fi
[ -n "$KT" ] || { echo "kotlinc not found" | tee -a "$LOG"; exit 2; }

# kotlinc is a shell wrapper that calls `java`. A container restart can clear PATH and
# JAVA_HOME, and the wrapper then exits 127 with no diagnostics — which reads as a pass.
# Resolve a JDK explicitly rather than trusting the ambient environment.
if ! command -v java >/dev/null 2>&1; then
  for j in "$TOOL_ROOT"/.tools/jdk*/bin "$TOOL_ROOT"/.tools/jdk*/Contents/Home/bin; do
    [ -x "$j/java" ] && { JAVA_HOME="$(dirname "$j")"; export JAVA_HOME; PATH="$j:$PATH"; export PATH; break; }
  done
fi
command -v java >/dev/null 2>&1 || { echo "java not found (set JAVA_HOME)" | tee -a "$LOG"; exit 2; }

FILES=(
  app/src/main/java/com/darkith/transliaison/AxmlWriter.kt
  app/src/main/java/com/darkith/transliaison/EntryPointRewriter.kt
  app/src/main/java/com/darkith/transliaison/DarkithChainReader.kt
  app/src/main/java/com/darkith/transliaison/DarkithContentStore.kt
  app/src/main/java/com/darkith/transliaison/DarkithEVMKit.kt
  app/src/main/java/com/darkith/transliaison/DarkithRuntimeHost.kt
  app/src/main/java/com/darkith/transliaison/DarkithAlpineGuest.kt
  app/src/main/java/com/darkith/transliaison/DarkithSolidityCompiler.kt
  app/src/main/java/com/darkith/transliaison/HomekeeperBridge.kt
  app/src/main/java/com/darkith/transliaison/core/LayoutNode.kt
  app/src/main/java/com/darkith/transliaison/core/TransliaisonEngine.kt
  app/src/main/java/com/darkith/transliaison/core/AutofillCorrector.kt
  app/src/main/java/com/darkith/transliaison/core/SubstrateIngestor.kt
  app/src/main/java/com/darkith/transliaison/core/CssLite.kt
  app/src/main/java/com/darkith/transliaison/core/HtmlDom.kt
  app/src/main/java/com/darkith/transliaison/core/SelfTest.kt
  app/src/main/java/com/darkith/transliaison/core/Allocation.kt
  app/src/main/java/com/darkith/transliaison/core/AutophagicAllocator.kt
  app/src/main/java/com/darkith/transliaison/core/MemoryGovernor.kt
)

{
  echo "kotlinc: $KT"
  echo "files:   ${#FILES[@]}"
  echo "date:    $(date -u +%Y-%m-%dT%H:%M:%SZ)"
  echo
} >> "$LOG"

# Byte-level pre-check: report the exact bytes on the declared start line of each block.
echo "=== bytes at each declared comment start ===" >> "$LOG"
for f in "${FILES[@]}"; do
  printf '%-52s ' "$(basename "$f")" >> "$LOG"
  awk 'NR<=12 && /^[[:space:]]*\/\*/ {printf "first /* at line %d: %s\n", NR, $0; found=1; exit} END{if(!found) print "NO /* IN FIRST 12 LINES"}' \
    "$ROOT/$f" >> "$LOG"
done
echo >> "$LOG"

# A missing file makes kotlinc report "source file or directory not found" and emit no
# comment error at all — which would read as a clean PASS. Every input must exist.
MISSING=0
for f in "${FILES[@]}"; do
  [ -r "$ROOT/$f" ] || { echo "MISSING FILE: $f" >> "$LOG"; MISSING=$((MISSING+1)); }
done
if [ "$MISSING" -ne 0 ]; then
  echo "COMMENT BALANCE: FAIL -- $MISSING of ${#FILES[@]} input files absent; nothing was verified" | tee -a "$LOG"
  exit 1
fi

echo "=== kotlinc (full tree, one compile) ===" >> "$LOG"
( cd "$ROOT" && timeout 900 "$KT" -nowarn -d "$OUT/classes" "${FILES[@]}" ) >> "$LOG" 2>&1
RC=$?
echo "kotlinc exit=$RC" >> "$LOG"
echo >> "$LOG"

# kotlinc must have actually reached the front end. If it died before analysis (no
# compiler, bad args, all inputs rejected) the absence of comment errors proves nothing.
if ! grep -qE "error:|warning:" "$LOG"; then
  echo "COMMENT BALANCE: FAIL -- kotlinc produced no diagnostics at all; the check did not run" | tee -a "$LOG"
  exit 1
fi

echo "=== defect signatures ===" >> "$LOG"
UNCLOSED=$(grep -c "unclosed comment" "$LOG")
TOPLEVEL=$(grep -c "expecting a top level declaration" "$LOG")
{
  echo "unclosed comment .............. $UNCLOSED"
  echo "expecting a top level decl .... $TOPLEVEL"
  echo
} >> "$LOG"

# Unresolved-reference noise is expected: this sandbox has no android.jar. That is
# problem #2, explicitly out of scope. Only comment-structure errors decide this gate.
if [ "$UNCLOSED" -ne 0 ] || [ "$TOPLEVEL" -ne 0 ]; then
  echo "COMMENT BALANCE: FAIL" | tee -a "$LOG"
  grep -nE "unclosed comment|expecting a top level declaration" "$LOG" | tee -a "$LOG"
  exit 1
fi
echo "COMMENT BALANCE: PASS -- 0 unclosed-comment and 0 stray-prose errors in 19 files" | tee -a "$LOG"
exit 0
