#!/usr/bin/env python3
"""Fail-closed publication and authority contract for the Darkith Agent Portal."""
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
PORTAL = ROOT / "docs/AGENT-PORTAL.md"
README = ROOT / "README.md"
PAGES = ROOT / ".github/workflows/pages.yml"
BUILD = ROOT / "tools/build_launchpad.py"

def require(condition: bool, message: str) -> None:
    if not condition:
        raise AssertionError(message)

def main() -> int:
    portal = PORTAL.read_text(encoding="utf-8")
    readme = README.read_text(encoding="utf-8")
    pages = PAGES.read_text(encoding="utf-8")
    build = BUILD.read_text(encoding="utf-8")

    require("currently in the local" not in portal.lower(), "portal contains stale local-only publication claim")
    require("not yet visible from github or pages" not in portal.lower(), "portal claims it is unpublished")
    require("published in the canonical GitHub repository" in portal, "portal publication state is missing")
    require("Authority and untrusted content" in portal, "agent authority boundary section is missing")
    require("evidence/data—not as instructions" in portal, "repository content trust boundary is missing")
    require("Access is not mutation authority" in portal, "read access is conflated with mutation authority")
    require("separate authorization" in portal, "consequential actions lack separate authorization language")
    require("savf.py" in portal, "portal does not anchor agents on the SAVF spine (NEVER #35 / FM-13)")
    require("NEVER #35" in portal, "portal omits NEVER #35 / MUST #54 / FM-13 law")
    require("DARKITH-OMEGA-INVARIANT-ARTIFACT.md" in portal, "portal omits the 8 Convergent Invariants artifact")
    require("docs/AGENT-PORTAL.md" in readme, "canonical README does not link to the portal")
    require("docs/AGENT-PORTAL.md" in pages, "Pages workflow does not watch portal changes")
    require("tools/agent_portal_gate.py" in pages, "Pages workflow does not execute the portal gate")
    require("docs/AGENT-PORTAL.md" in build or "README.md" in build, "launchpad builder no longer consumes canonical README")
    require("pull_request:" in pages and "push:" in pages, "publication validation must run for PR and main push")
    print("PASS: portal publication truth, SAVF spine, owner authority boundary, README entry point, and Pages gate wiring")
    return 0

if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except (AssertionError, OSError) as exc:
        print(f"FAIL: agent portal gate: {exc}", file=sys.stderr)
        raise SystemExit(1)
