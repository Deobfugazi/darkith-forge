#!/bin/sh
# Run the V01-V19 reference model without dirtying the repository tree.
# This is a model-conformance check, not a test of the shipped Darkith implementation.
set -eu
cd "$(dirname "$0")/.."
tmp="$(mktemp "${TMPDIR:-/tmp}/darkith-conformance.XXXXXX")"
trap 'rm -f "$tmp"' EXIT HUP INT TERM
DARKITH_CONFORMANCE_EVIDENCE_OUT="$tmp" python3 tools/darkith_conformance.py
