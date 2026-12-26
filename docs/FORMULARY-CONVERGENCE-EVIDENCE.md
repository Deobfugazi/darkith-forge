# FORMULARY Convergence Evidence (Cross-Instance Record)

- **Register:** `B-knowledge` (historical/external convergence evidence; not a live repo gate).
- **Evidence level:** `SEARCHED` (derived from an external conversation transcript with `repo_context: NONE`).
- **Source artifact:** Operator-provided evaluation of the Darkith/Homekeeper FORMULARY against an independent agent-safety framework.

## Converged Principles

Independent derivation converged on the following invariants already encoded in Darkith:

- **A4 (Explicit Boundaries / Refusal Before Execution):** Actions outside verified isolation refuse loudly rather than guessing or degrading silently.
- **A5 (Evidence Over Assertion):** Green claims require reproducible, mutation-tested assertions and bound receipts.
- **One Final Invariant:** Detection is not repair; repair is not verification; verification is not closure.

## Recorded Gaps Closed by Corrective Deltas

The external baseline lacked several mechanisms already required by Darkith:

- **A1 / A2 / A6 / A7:** Persistent continuity receipts, adversarial/mutation falsification, explicit authorization bounds, and source-derived contract parity.
- **Merkle Circuit Pinning:** Exact leaf hashing (`name|owner|arity|returnType|cls|perm`, ASCII-sorted) anchored by `bridge/bridge_tree.json` and `tools/bridge_map_gate.py`.
- **Zero-`SKIP` Enforcement:** Every leaf maps explicitly to Path `A`, `A/C`, `B`, or `MISSING_ISOLATION(<adapter>)`; `SKIP` is banned from Bridge Map code, DOM, and JSON.
- **Autophagic Rejuvenation:** Scoped reset of petrified Bridge Map probe state only (never touching user web data, tabs, files, bookmarks, or history).
- **Diachronic Anchors:** Persistent human intent declarations and provenance fields surviving session resets.

## Adopted External Corrective Deltas

Five high-value deltas adopted into `AGENTS.md` without replacing existing Darkith laws:

1. Human Intent Declaration + Chain of Title fields on receipts (`intent_declaration`, `accepted_by`, `rights`, `deliverable_target`).
2. Explicit repair loop cap (`3` attempts -> escalate, no silent infinite retry).
3. Pre-mortem before planning (**M11**).
4. Weak-model evaluation (**M12**).
5. Rule of Two (**N3**): private data + untrusted content + external actions requires a human gate.

## Honest Boundaries

- `SANDBOX_RAN` is never `DEVICE_RAN`.
- The 6 Kotlin dry-run adapters for the 52 `MISSING_ISOLATION` methods require the Android raw chain toolchain (`aapt2`/`kotlinc`/`d8`/`zipalign`/`apksigner`) to compile and execute on-device; until compiled and device-exercised, they remain explicitly `MISSING_ISOLATION(<adapter>)`.
