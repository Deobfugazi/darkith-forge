# CLAIMS RECORD — Conformance Harness Integration (supplements commit da93d25 on main)

Status: MERGED TO main via Operator authorization (PR: omega/conformance-integration).

## Already on main (verified)
- `tools/darkith_conformance.py` landed on main in commit da93d25 ("Homekeeper...").
  Its git blob sha is `432c9b26adc7a2190f43092603f52d7d67542456`, which is byte-identical to the
  manifest item 12 artifact (sha256 e19244eabb1b2afed85a6aa9b213f35e7f89c7432cda0dd35c09ab9802486b42).
  Verified by recomputing both digests before pushing.

## What this commit adds (the 3 missing companions)
1. `docs/evidence/conformance-evidence.json` — schema darkith-conformance-1:
   19/19 vectors PASS on the reference model, 19/19 mutants detected, 5/5 harness self-tests OK,
   Android-15-aarch64, Python 3.14.10.
2. `tools/run_conformance.sh` — standalone runner.
3. This claims record.

## Still open (not claimed done)
- Repo adapter `tools/darkith_repo_adapter.py` filling `base_impl()` slots — binding 0/12 -> 12/12.
- V15b (real WebView execution test) and V19b (human attestation) — unverifiable here.
- `tools/ci.sh` wiring — full-file remote rewrite judged unsafe; runner is the integration point.
- Device verification on the 4GB operator phone.
- The other 13 handoff-manifest artifacts were never delivered as bytes and are not fabricated here.
