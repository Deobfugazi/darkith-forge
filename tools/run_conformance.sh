#!/bin/sh
# tools/run_conformance.sh — standalone Darkith conformance harness runner.
# NOTE: this is deliberately NOT wired into tools/ci.sh yet. Rewriting the 55KB ci.sh
# remotely was rejected as unsafe (full-file replacement through the API, no shell to
# verify). Wiring this script into ci.sh is an explicit follow-up task.
set -eu
cd "$(dirname "$0")/.."
exec python3 tools/darkith_conformance.py
