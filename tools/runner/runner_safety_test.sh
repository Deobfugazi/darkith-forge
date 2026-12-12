#!/usr/bin/env bash
# Offline/dirty-checkout safety contract for the canonical device runner.
set -Eeuo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
RUNNER="$ROOT/tools/runner/build_from_repo.sh"
command -v git >/dev/null 2>&1 || { echo "runner safety: SKIP (git unavailable)"; exit 3; }
bash -n "$RUNNER"
grep -q 'APKSIGNER" verify --verbose' "$RUNNER" || { echo "runner safety: FAIL (signature verifier is not mandatory)"; exit 1; }
grep -q 'zipalign verification failed' "$RUNNER" || { echo "runner safety: FAIL (alignment verifier is not mandatory)"; exit 1; }
grep -q 'git clone "$BUNDLE" "$TARGET"' "$RUNNER" || { echo "runner safety: FAIL (offline bundle bootstrap absent)"; exit 1; }
if grep -v 'command -v' "$RUNNER" | grep -Eq 'zipalign.*\|\| true|apksigner.*\|\| true'; then
  echo "runner safety: FAIL (artifact verifier failure is swallowed)"
  exit 1
fi
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
REPO="$TMP/operator-repo"
mkdir -p "$REPO"
git -C "$REPO" init -q -b main
git -C "$REPO" config user.name "Darkith runner test"
git -C "$REPO" config user.email "runner-test@invalid"
printf 'base\n' > "$REPO/README.md"
git -C "$REPO" add README.md
git -C "$REPO" commit -qm "test base"
HEAD_BEFORE="$(git -C "$REPO" rev-parse HEAD)"
printf 'operator work must survive\n' > "$REPO/operator-uncommitted.txt"
if OMEGA_REPO="$REPO" bash "$RUNNER" > "$TMP/runner.log" 2>&1; then
  echo "runner safety: FAIL (runner unexpectedly passed without GitSync source)"
  exit 1
fi
grep -q 'OFFLINE/REMOTE-UNREACHABLE' "$TMP/runner.log" || { cat "$TMP/runner.log"; echo "runner safety: FAIL (offline path not identified)"; exit 1; }
grep -q 'native GitSync.kt is absent' "$TMP/runner.log" || { cat "$TMP/runner.log"; echo "runner safety: FAIL (missing capability was not refused)"; exit 1; }
[ "$(git -C "$REPO" rev-parse HEAD)" = "$HEAD_BEFORE" ] || { echo "runner safety: FAIL (HEAD changed)"; exit 1; }
[ "$(cat "$REPO/operator-uncommitted.txt")" = "operator work must survive" ] || { echo "runner safety: FAIL (operator file changed)"; exit 1; }
[ "$(git -C "$REPO" worktree list --porcelain | grep -c '^worktree ')" = 1 ] || { echo "runner safety: FAIL (temporary worktree leaked)"; exit 1; }
echo "runner safety: PASS (offline state named; missing sync refused; dirty checkout and HEAD preserved)"
