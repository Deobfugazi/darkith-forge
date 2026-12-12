# Omega Converge — Terminal Closure Operator (specification as supplied)

Status: SPECIFICATION. The reference implementation is tools/omega_converge.py; what it does and does not do is in docs/OMEGA-CONVERGE-APPENDIX.md. The sections below are the supplied text, unchanged; the supplied code listing (section 2) is not reproduced here because it is replaced by the tested implementation.

## 1. Terminal Closure Operator (POST /v1/omega/converge)

State Tuple: S_t = (H_t, \mathcal{R}_t, \mathcal{A}_t, \mathcal{M}_t) where H_t is the canonical chain head digest, \mathcal{R}_t is the ordered immutable receipt set, \mathcal{A}_t is the verified assertion/verdict vector, and \mathcal{M}_t is the ground-truth manifest (4096 MB RAM floor, OS-agnostic/offline constraints, pty/streams reality, allowed cwd prefixes, and active proof bits).

Conjunctive Gate (\Phi_{\Omega} = \phi_1 \land \dots \land \phi_7):

\phi_1 (Provenance & Chain Continuity): Non-empty actor.id, actor.vendor, actor.role, trace_id, call_id; prev_omega_hash and parent_digest match prior canonical chain heads without un-reconciled forks (ERR_PROVENANCE_BREAK).

\phi_2 (Strict Schema & No Implicit Coercion): Strict types ("0" \neq 0, "true" \neq true), required fields present, no NaN/Infinity, and unknown keys rejected where disallowed (ERR_SCHEMA_INVALID).

\phi_3 (Canonical Digest Lock): Deterministic UTF-8 JSON (sort_keys=True, separators=(",", ":")) verified against payload_sha256 and omega_digest (ERR_DIGEST_MISMATCH).

\phi_4 (Non-Self-Absolving Attestation): No proposer or unverified hop may self-certify VERIFIED_PASS without an independent verifier co-operator or deterministic/reproducible check (ERR_SELF_ATTEST_FORBIDDEN).

\phi_5 (Resource, Capability & Path Boundary Closure): timeout_ms strictly within bounds (> 0 and <= max_timeout_ms), max_output_bytes within [0, max_output_bytes], cwd within allowed_cwd_prefixes, and requested capabilities/RAM/offline/OS constraints satisfied against host_ground_truth (ERR_CAP_MISMATCH / ERR_BOUNDARY_VIOLATION).

\phi_6 (Idempotency & Replay Integrity): Mutating frames require idempotency_key bound to K = sha256(canon({vendor, actor_id, op_name, canonical_args, prev_omega_hash})); identical (idempotency_key, K) replays deterministically, while identical idempotency_key with different K halts (ERR_IDEMPOTENCY_CONFLICT).

\phi_7 (Cross-Vendor Convergence Gate): Checks agreement across required co-operator verdicts/digests under convergence_policy; any conflict or divergence when allow_divergence: false halts (ERR_DIVERGENCE).

Evidence Word Bitmask Gate: Claims of device execution, recording, gating, or shipping carry their 8-bit proof mask (SOURCE, COMPILED, SANDBOX_RAN, DIFFERENTIAL, GATED, DEVICE_RAN, DEVICE_RECORDED, REPRODUCIBLE) and fail closed if required_bits & ~proof_bits != 0.


## 3. Adapter & Invariant Boundary Guarantees

Any Vendor / Any Transport: Gemini, Claude, OpenAI, Mistral, OpenHands, local ExecCore / libbash / libgoja / liblua / libwazero runtimes, and institutional nodes translate into the single POST /v1/omega/converge envelope without privilege tiers or custom bypasses.

No Silent Coercion / No Partial Patches: Every rejection (ERR_PROVENANCE_BREAK, ERR_SCHEMA_INVALID, ERR_DIGEST_MISMATCH, ERR_SELF_ATTEST_FORBIDDEN, ERR_CAP_MISMATCH, ERR_BOUNDARY_VIOLATION, ERR_IDEMPOTENCY_CONFLICT, ERR_DIVERGENCE) emits a hash-chained OMEGA_HALT receipt and advances chain head only on OMEGA_CONVERGED_PASS.

Non-Mutating Doctrine & UI Alignment: Leaves v3.3 (I1–I8, C1–C5, C6–C12, C-D1–C-D12, Part D, Part E) and the Interactive UI Invariant (Parts I–IX + Closure Table) intact, logging any new live or device runs strictly as recorded evidence in the Verification Appendix.


