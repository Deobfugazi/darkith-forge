# Verification Appendix — The Interactive UI Invariant (Homekeeper Edition)

The frozen text in `docs/UI-INVARIANT-HOMEKEEPER.md` is unchanged (as supplied). This appendix is the only mutable part. Its claims are checked by the repo's admission gate:

    python3 tools/absolution_admission.py --doc docs/UI-INVARIANT-HOMEKEEPER.md --roman UI \
        --claims proof/ui_invariant_claims.json --recon proof/ui_invariant_reconciliation.json

## Status of the invariant: specification, partly measured

The text calls itself the source of truth for generated code and names `tools/nt_gate.py`, `savf.py` and `tools/bridge_contract_audit.py` as its enforcement. Those three exist, but they do not check Parts II–IX: `nt_gate.py` grades the NT corpus claims. What measures the page against this invariant is `tools/ui_invariant_gate.py`, added with this appendix.

`python3 tools/ui_invariant_gate.py` on `app/src/main/assets/homekeeper.html` (2026-12-06): **6 of 10** static properties present.

| Property | State |
|---|---|
| Safe-area insets (III) | present |
| visualViewport listener (III) | present |
| Touch target ≥ 44px (III) | present |
| Forced-colors media query (VII.4) | present — added this session |
| prefers-reduced-motion (III) | present — added this session |
| No bare `100vh` without `dvh` (III) | present (the page sizes with `%`) |
| Native `<dialog>` + `showModal()` (II/III) | MISSING — the app has no dialog overlays |
| `aria-labelledby` on overlays (VII.1) | MISSING |
| Trusted Types policy at the sink (VII.2) | MISSING |
| Logical properties (VII.3) | MISSING |

The gate is a ratchet: a property recorded in `proof/ui_invariant_baseline.json` may not disappear. It fails on regression, never on a spec gap, and it never reports a gap as a pass.

## Part VIII gates

Gate 1 (axe-core), Gate 2 (hardware emulation), Gate 4 (stack coordinator), Gate 5 (forced-colors emulation), Gate 7 (WebKit matrix) and Gate 8 (bundle analysis) are not implemented. The gate prints each as `NOT_IMPLEMENTED`. Gates 3 and 6 are defined over the supplied TypeScript schema (`dangerouslySetInnerHTML`, `TrustedHTML`); the app is plain JavaScript with no such types, so they have nothing to check yet.

## Scope note (INFERRED)

Part III.A patches iOS/WebKit routing and Gate 7 requires a WebKit run. This app runs in Android System WebView, which is Chromium-based. The iOS patches therefore do not apply to this app today; they matter only if the UI is ported. This is inferred, not witnessed.
