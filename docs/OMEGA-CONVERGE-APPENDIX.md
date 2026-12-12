# Verification Appendix — Omega Converge

The specification text in `docs/OMEGA-CONVERGE.md` is as supplied (sections 1 and 3). Its code listing (section 2) is replaced by `tools/omega_converge.py`, tested by `tools/tests/omega_converge_test.py`. Gate:

    python3 tools/absolution_admission.py --doc docs/OMEGA-CONVERGE.md --roman OMEGA \
        --claims proof/omega_converge_claims.json --recon proof/omega_converge_reconciliation.json

## What exists (witnessed by the gate)

- The engine implements φ1–φ7 and the evidence-word gate, with a hash-chained receipt; the head advances only on `OMEGA_CONVERGED_PASS`. 51 tests, each halt code exercised, no skips; mutation-checked.
- The committed device result file `proof/receipts/adversarial-2026-12-06T035414Z.json` is accepted by the engine as a trusted receipt for `DEVICE_RAN` + `DEVICE_RECORDED`; a result with a skip, or from a non-arm64 host, earns no device bits.
- The evidence-bit order is checked against `tools/evidence_word.py`, so there is one law, not two.

## Defects in the supplied listing (fixed in the implementation; each has a test)

1. Ground truth and limits were read from the request, so a caller could certify its own host. The engine now owns them; a request may only agree or tighten.
2. `proof_mask` was believed as written. It is now derived from receipt digests the engine already trusts; a different mask is rejected.
3. A replay after the chain head advanced always failed with `ERR_PROVENANCE_BREAK`, so φ6 could never return the stored receipt. Replays are now answered before the head check.
4. A non-object request raised before it could be rejected; payloads with NaN raised during the idempotency binding. Both now halt with a receipt.

## What does not exist

- **No HTTP endpoint.** The text names `POST /v1/omega/converge`. Nothing serves it; the engine is a library with a self-test.
- **No vendor adapters.** The text says Gemini, Claude, OpenAI, Mistral, OpenHands and the local runtimes translate into the envelope. No adapter has been written.
- **Not wired to the build.** CI runs the self-test; no workflow submits envelopes to the engine.

## RAM floor (INFERRED)

The text's manifest uses a 4096 MB floor. A phone sold as 4GB usually reports a `MemTotal` below 4096 MB, so a floor of exactly 4096 may reject the very device it describes. The adversarial suite now records `MemTotal`; the next device run decides the figure to use.
