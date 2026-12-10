# CLAIMS RECORD — Conformance Harness Integration (omega/conformance-integration)

Status: STAGED ON BRANCH, NOT MERGED TO main. Merge requires explicit Operator authorization.

## What this branch adds (complete)
1. `tools/darkith_conformance.py` — DARKITH CONFORMANCE HARNESS v0 (DK-DP-007 / DK-CLD-007,
   vectors V01-V19), pushed byte-exact. sha256:
   `e19244eabb1b2afed85a6aa9b213f35e7f89c7432cda0dd35c09ab9802486b42`
   (verified against the handoff manifest item 12 digest before push).
2. `docs/evidence/conformance-evidence.json` — machine evidence, schema darkith-conformance-1:
   19/19 vectors PASS on the reference model, 19/19 mutants detected, 5/5 harness self-tests OK,
   run on Android-15-aarch64, Python 3.14.10.
3. `tools/run_conformance.sh` — standalone runner.
4. This claims record.

## What this branch deliberately does NOT claim
- The harness is a REFERENCE MODEL of DK-DP-007/DK-CLD-007, not a test of Darkith repo code.
  `full_release_predicate_met: false` in the evidence, by design.
- Open items (unchanged, still open):
  - Repo adapter: `tools/darkith_repo_adapter.py` filling the `base_impl()` slots — binding 0/12 -> 12/12.
  - V15b: execution test in the real target WebView/browser (static HTML parse only).
  - V19b: human attestation that the product registry matches the real business.
  - `tools/ci.sh` wiring: now invokes `tools/run_conformance.sh` as a named CI gate. The
    runner writes transient evidence outside the repository and removes it on exit, so the
    conformance run does not create untracked tree drift.
  - The gate is explicitly named REFERENCE MODEL ONLY. It does not satisfy the repo-adapter,
    real-WebView, or human-registry residuals below.
  - The other 13 artifacts in the unintegrated handoff manifest were never delivered as bytes to
    any session and are not fabricated here.
- Device verification of this branch on the 4GB operator phone has not been run.

## Verification performed before push
- sha256 of the pushed harness bytes recomputed in-sandbox and matched the manifest digest exactly;
  the push would have aborted on any mismatch.
