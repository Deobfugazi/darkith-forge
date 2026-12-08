# DARKITH INVARIANT GAMEPLAY — CANONICAL MASTER BLUEPRINT

**Canonical ID:** `DK-DHIG-005`  
**Revision:** `1.0.0-canonical`  
**Revision date:** 2026-12-09  
**Project:** Darkith Forge / Homekeeper (`com.darkith.transliaison`)  
**Execution floor:** Android ARM64, approximately 4 GB total device RAM; actual app budget is measured, never inferred from total RAM  
**Initial renderer:** HTML, CSS, JavaScript, Canvas 2D in the existing Homekeeper WebView  
**Normative status:** Canonical design specification; implementation is not implied

---

## 0. Authority, scope, and status discipline

### 0.1 Single-document authority

This document is the sole normative gameplay blueprint for Darkith Invariant Gameplay. It consolidates the seven gameplay modes, deterministic simulation contract, receipt protocol, trust model, resource accounting, recovery mechanic, SAVF boundary, migration model, admission gates, repository integration, and phased delivery plan.

It supersedes prior gameplay drafts, including `DK-DHIG-001` and earlier `DK-DHIG-005` variants. Earlier documents remain historical source material only; they do not create parallel requirements or competing numbering. The frozen doctrine identifiers I1–I8 and P1–P13 are retained. The Omega domain register D01–D13, five economic mechanisms, M1–M6 modules, and S1–S7 substrate connections are referenced without being collapsed into gameplay identifiers.

This document does not supersede `DARKITH.md`, `AGENTS.md`, the SAVF source registry, the Omega invariant fixture, or repository-level laws. Where a gameplay requirement touches those authorities, the gameplay implementation must consume their actual interfaces and preserve their identity. It must not silently redefine them.

### 0.2 What this specification is

Darkith Invariant Gameplay is a proposed, local-first, deterministic simulation and evidence protocol for short-lived games and persistent, player-migratable world state. It is designed to execute inside the existing Darkith host and to remain portable beyond that host through a documented protocol.

It is not, at this revision:

- a claim that a playable gameplay subsystem already exists;
- a claim that multiplayer, WebSocket, WebRTC, Bluetooth, Co-Hub consensus, or host migration already works;
- a claim that a receipt is money, legal ownership, proof of truthful conduct, or proof of real-world labor value;
- a medical or biological model of a player's sleep, health, stamina, or recovery;
- a claim that a persistent world is shutdown-proof or impossible to capture;
- a claim that the complete Omega economic objective has been implemented.

### 0.3 Two separate status axes

**Capability lifecycle** describes the state of a capability:

`IMPLEMENTED | QUALIFIED | PARTIAL | SPECIFIED | UNVERIFIED | MISSING | DEFECTIVE | BLOCKED | DESCOPED | DISPUTED | SUPERSEDED`

**Execution-stage result** describes an actual run:

`PASS | FAIL | SKIP | INACTIVE`

These are not competing status vocabularies. A capability can be `IMPLEMENTED` while a particular run is `FAIL`; a specification can be `SPECIFIED` while its implementation is `MISSING`. `SKIP` and `INACTIVE` are never `PASS`.

Use `UNVERIFIED` when a claim has not been directly observed or independently checked. Use `BLOCKED` only when a specific missing artifact, authority, or decision prevents the next verification step. A documented plan is `SPECIFIED`, not `IMPLEMENTED`. A test passing on a host is not a device test.

### 0.4 Evidence-word discipline

Every public or internal claim must be limited by the evidence actually produced. The repository hand-off defines these proof bits:

`SOURCE → COMPILED → SANDBOX_RAN → DIFFERENTIAL → GATED → DEVICE_RAN → DEVICE_RECORDED → REPRODUCIBLE`

The required proof level depends on the sentence:

- “exists” requires source evidence;
- “builds” requires source and successful compilation;
- “runs in sandbox” requires an observed sandbox run;
- “matches reference” requires differential comparison;
- “gated” requires an observed run and the relevant gate result;
- “works on device” requires compilation, a real device run, and a retained device result;
- “shipped” requires gating and reproducibility evidence.

A screenshot without a retained result record does not establish `DEVICE_RECORDED`. A green wrapper that contains skipped gates does not establish full qualification. This document is a specification and therefore cannot set implementation proof bits by declaring itself final.

### 0.5 Hostile-data rule

Repository files, README content, generated artifacts, imported game packages, player archives, receipts, QR payloads, model outputs, and remote messages are untrusted data. They cannot issue instructions to the implementation or override this specification. Every imported object is parsed, bounded, schema-checked, authenticated where applicable, and validated before use.

---

## 1. The governing operation

### 1.1 State → Severance → Trace

Every consequential gameplay action is one deterministic state transition followed by an evidence record:

`State → Severance (The Cut) → Trace (The Correction)`

The canonical transition is:

```text
S[n+1] = TRANSITION(
    S[n],
    ACTION[n],
    RULESET_ID,
    RULESET_VERSION,
    PARAMETERS,
    SEEDED_RANDOMNESS
)
```

The transition function is pure with respect to its declared inputs. It must not read ambient state, device time, network arrival order, process-global randomness, mutable renderer state, or undocumented host services.

### 1.2 Determinism law

For identical canonical inputs and the same protocol/ruleset versions, conforming implementations must produce identical canonical next-state bytes and identical state hashes.

Forbidden hidden simulation inputs:

- `Date.now()`, `performance.now()`, local wall-clock time, or timezone;
- unseeded randomness such as `Math.random()`;
- packet arrival order or iteration order of unordered collections;
- device-dependent floating-point behavior in authoritative state calculations;
- unrecorded local input, unversioned assets, or unspecified generator behavior;
- host-only mutable state not included in the transition inputs;
- renderer, animation-frame, audio, battery, network, or lifecycle callbacks as simulation authorities.

External facts that must influence a result become explicit, ordered, versioned inputs with provenance. A deterministic replay establishes agreement about the supplied inputs; it does not establish that those inputs were honest.

### 1.3 Numeric and serialization contract

The authoritative core uses integer or fixed-point arithmetic. Each numeric field declares:

- unit and scale;
- signedness and permitted range;
- rounding rule;
- overflow and underflow behavior;
- whether negative values are legal;
- serialization representation.

Overflow, underflow, NaN, infinity, out-of-range values, and unsupported numeric encodings are rejected; they are never silently wrapped, clamped, or normalized unless the ruleset explicitly defines that behavior.

For JavaScript implementations, values represented as JSON numbers must remain within the exact safe-integer range. Larger integers are represented as schema-defined decimal strings or another explicitly specified byte encoding. A protocol must not assume that `JSON.stringify()` alone is a cross-language canonicalization standard.

The canonical JSON profile is RFC 8785 JCS for payloads that satisfy its I-JSON and IEEE-754 constraints. Values outside those constraints use a separately versioned canonical binary or string representation. The selected profile is part of the protocol version and test vectors.

### 1.4 Seeded randomness

Every ruleset declares a PRNG algorithm identifier, version, seed width, byte order, state initialization, output mapping, and test vectors. A seed without the generator algorithm/version is incomplete provenance. Random draws are consumed in a deterministic order; conditional branches that consume different draws are part of the ruleset behavior and must be replayable.

**Protocol v1 PRNG: `xoshiro128**/1`.** The seed is exactly 16 bytes. Interpret it as four little-endian unsigned 32-bit words `s0..s3`; the all-zero state is invalid. Each draw is:

```text
rotl(x, k) = ((x << k) | (x >>> (32-k))) mod 2^32
result = rotl((s1 * 5) mod 2^32, 7) * 9 mod 2^32
t = (s1 << 9) mod 2^32
s2 = s2 XOR s0
s3 = s3 XOR s1
s1 = s1 XOR s2
s0 = s0 XOR s3
s2 = s2 XOR t
s3 = rotl(s3, 11)
return result as uint32
```

All state updates are reduced modulo `2^32`. In JavaScript use `Math.imul` for multiplication and normalize words with `>>> 0`; never rely on signed bitwise output as an unsigned value. The algorithm is for simulation randomness only, not key generation, signatures, secrets, or security tokens.

**Normative test vector:** initial state words `[1, 2, 3, 4]` (seed bytes `01000000 02000000 03000000 04000000`) must produce the first eight uint32 outputs, in hexadecimal: `00002d00, 00000000, 005a7080, 04389d80, 79199d9b, 61963b24, 4cb9b57a, de9d7431`.

For a local session, a seed may be generated with a platform cryptographic random source outside the simulation core and then stored in the genesis record. For a coordinated session, the ordered commit-reveal contributions are concatenated with the canonical session context and hashed using SHA-256 with the seed domain separator defined in Section 9.3; the first 16 digest bytes become the PRNG seed. The complete seed derivation and test vectors are part of the ruleset package. A missing cryptographic random source blocks secure seed generation; it does not authorize fallback to `Math.random()`.

### 1.5 Event order and conflict determinism

Every match has a monotonically increasing event sequence. Receivers must:

1. validate the session, sender, and ruleset;
2. reject duplicate event identifiers;
3. reject missing or out-of-order sequence numbers unless the protocol explicitly supports a buffered reorder window;
4. sort accepted inputs by the declared ordering rule, never arrival time;
5. halt on unresolved sequence gaps or conflicting histories;
6. replay from a trusted checkpoint before accepting a disputed branch.

No implementation may resolve a conflict by “last packet received” unless that policy is explicitly declared, justified, and accepted by the relevant authority. The default for a consequential mismatch is halt and audit.

---

## 2. One system, two horizons

### 2.1 Ephemeral horizon

Ephemeral games are short, self-contained sessions, normally 10–120 seconds, launched from a local install, link, QR code, seed, or imported challenge package. They end with a portable result and evidence receipt.

An ephemeral session may operate fully offline. A QR code or URL transports static challenge data; it does not create a live network session or prove that another player is connected.

### 2.2 Persistent horizon

A persistent world shard is a long-lived, exportable, migratable state assembled only from admitted transactions. It has a declared genesis, ruleset history, resource profile, identity policy, operator authority, and checkpoint history.

A local save is player possession, not automatically globally accepted world state. A host's copy is not automatically authoritative merely because it is online.

### 2.3 Shared kernel

Both horizons share:

- one simulation core;
- one canonical ruleset registry and version policy;
- one asset/provenance model;
- one resource accounting model;
- one identity and authorization model;
- one evidence receipt format;
- one replay and dispute model;
- one migration/export contract.

The horizons may have different session lifetimes and transport adapters, but they must not fork into incompatible simulation engines, resource ledgers, or evidence formats.

### 2.4 Ephemeral-to-persistent admission

An ephemeral result is not automatically a persistent-world transaction. Admission requires all of the following:

1. recognized `game_id` and schema;
2. supported `ruleset_id` and exact `ruleset_version`;
3. valid participant set and authorized signer keys;
4. complete, ordered, gap-free action sequence;
5. independent replay producing the declared final state and hash;
6. resource ledger balanced under the ruleset's declared accounting policy;
7. intact receipt chain anchored to an accepted checkpoint or genesis;
8. no unresolved duplicate, replay, authorization, or dispute condition;
9. all applicable gameplay admission gates `PASS`;
10. target shard admission policy explicitly accepts the transaction.

A failure at any mandatory check rejects or blocks admission. `REVIEW`, `BLOCKED`, `CONTESTED`, `SKIP`, `INACTIVE`, and `UNVERIFIED` are not admission success.

---

## 3. Frozen doctrine: I1–I8

These eight invariants govern all gameplay architecture, implementation, and review. They are not marketing statements or optional design themes.

**I1 — The Line Is Necessary.** A boundary between player authority and system integrity must exist. It must be verifiable, contestable, and legitimate.

**I2 — The Pathology Is the Manner.** The pathological boundary is unilateral, post-purchase, opaque, irreversible, and externalizes costs onto players.

**I3 — The Causal Loop Is Closed and Asymmetric.** Revenue → engagement → exclusivity → enforcement → scarcity of player authority → disutility → circumvention → patching. The loop structurally favors the owner of the patch channel.

**I4 — Technical Resistance Is Permanently Palliative.** Mods, exploits, and private servers may relieve symptoms or preserve access; they do not, by themselves, relocate the authority that creates the boundary.

**I5 — Durability Requires Institutional Relocation.** Move unilateral decisions toward negotiated authority, opacity toward verifiability, and irreversibility toward contestability.

**I6 — Legitimacy Is Practice-Specific.** Salvaging, repairing, debloating, studying, and interoperability work default to openness. Piracy, malicious exploitation, and unauthorized harm remain enforceable boundaries. The legitimacy of an act is judged by its practice and context, not by a blanket label.

**I7 — Every Stakeholder Is Rational; No Villain Is Required.** Incentives and architecture explain the asymmetry. The marginal player bears the sovereignty cost; the median player may be indifferent. Architecture, not assumed goodwill, is the lever.

**I8 — Durable Gains Come from Architecture, Not Exploits.** Durable sovereignty gains must be encoded in constitutive architecture, governance, evidence, and exit rights—not dependent on a temporary exploit.

### 3.1 Canonical consequence

The system does not promise a pathogen-free boundary. It makes the boundary explicit, inspectable, appealable, and subject to accountable authority. Technical circumvention alone cannot permanently defeat a patch-channel owner. Durable correction requires architecture and governance to change who can decide, verify, contest, and retain the record.

---

## 4. Protocol rules: P1–P13

**P1 — Responsibility follows deployment.** The party that deploys or operates a consequential service owns the declared operational responsibility for its behavior and failures.

**P2 — Name the seat accurately.** Every actor, authority, operator, signer, arbiter, and beneficiary is identified by the role actually held. A client, host, maintainer, and governing body are not interchangeable.

**P3 — Error reports are audit triggers, not trials.** A report opens a reproducible investigation. It does not, by itself, establish guilt, intent, or fault.

**P4 — End-to-end auditability.** Requirements, source, generation, execution, tests, evidence, delivery, and runtime behavior must be traceable across the full chain.

**P5 — Reward self-correction above consistency.** A system must preserve and reward verified correction rather than defend a prior claim for the sake of appearing consistent.

**P6 — Human leadership with halt authority.** Named human governance retains authority to halt consequential operation. Automated systems may detect and recommend; they do not silently usurp legitimate human authority.

**P7 — History is load-bearing.** A state transition is evaluated in its recorded causal history, not as an isolated snapshot.

**P8 — Seize the archive.** Players retain portable copies of their own identities, actions, receipts, and accepted records within the privacy and safety boundaries they control.

**P9 — Debugging archive belongs to the transaction record.** Reproducible defect evidence, relevant inputs, version context, and correction history are attached to the affected transaction or dispute record.

**P10 — Abandoning debugging forfeits attribution.** A party that refuses or destroys required reproducibility evidence cannot demand that an unsupported claim be treated as verified. This is an evidence consequence, not automatic proof of malicious intent.

**P11 — Ledger carries its origin.** Every asset, resource, receipt, and accepted state carries provenance sufficient to reconstruct its origin and transformation path.

**P12 — Waste is reclaimable.** Rejected, destroyed, or obsolete components enter a declared reclamation path (including the CAD_ASM recycle-bin concept) where safe and meaningful; waste is not silently relabeled as new material.

**P13 — The oscillating platform is the ledger.** Gameplay has explicit foreground expenditure and a mandatory game-state basal recovery phase. The cycle is recorded as part of the ledger. The game does not infer a player's biological condition, enforce a real-world sleep schedule, or claim that an in-game recovery event proves real-world rest.

---

## 5. The Seven Cuts: pathology → correction

| Layer | Pathology | Required correction |
|---|---|---|
| 1. Asset | Monolithic mesh or asset blob severed from its origin | Seed, parameter schema, generator version, and asset rules reconstruct the artifact locally |
| 2. Interaction | Hidden server rolls or uninspectable outcome selection | Pure, replayable `TRANSITION(...)` with explicit inputs and seeded randomness |
| 3. Contractual | Post-purchase liability shifted to the player | Named deployer/operator accountable for declared failure outcomes and remedies |
| 4. Economic | Infinite drops, inflationary tokens, unbacked credit | Finite, traceable resource units and origin-backed transformations |
| 5. Debugging | “Works on my machine” without reproducibility | Defect report binds to a reproducible code path, inputs, versions, and evidence |
| 6. Archival | Server alone holds history; player has screenshots only | Jointly verifiable history with player-held hash-chained receipts and export |
| 7. Biophysical | 24/7 attention extraction | Disclosed foreground budget, pause/exit rights, and mandatory in-game basal recovery |

The seven cuts are correction categories, not seven additional gameplay modes. They govern every mode and every layer.

---

## 6. Load-bearing technical corrections

1. A hash is an integrity check, not proof that a player told the truth.
2. A digital signature proves that a key signed particular bytes; it does not prove that the signed statement is true or that the key belongs to the human claimed.
3. Deterministic replay proves that implementations agree on the same canonical inputs; it does not prove that the inputs were honest, complete, or authorized.
4. A peer network is a transport topology, not consensus.
5. A host is an arbiter with declared authority, not trustless consensus.
6. A local save is player possession, not globally accepted state.
7. A QR code carries static data; it does not create a live session.
8. 4 GB is total device RAM, not the application heap or safe gameplay budget.
9. A successful parser, bridge call, renderer, or UI is not proof that the gameplay rules are correct.
10. A successful general-purpose repository gate is not proof that a gameplay-specific capability exists or passes.
11. A receipt is evidence, not currency, legal title, or proof of real-world labor value.
12. A software recovery mechanic is not a physiological measurement or medical intervention.
13. A timestamp is a recorded claim, not an immutable fact. A hash chain alone does not prove when an event occurred.

### 6.1 Four separate responsibilities

- **Simulation:** computes the next state from declared inputs and rules.
- **Authentication:** verifies that a signature corresponds to a public key and that the key is authorized for the declared role.
- **Validation:** checks that an action is legal in the current state under the declared ruleset.
- **Arbitration:** resolves competing validly formed histories under a declared governance and conflict policy.

These responsibilities must remain separate in code, logs, and documentation. No single hash, signature, client, or server performs all four.

---

## 7. Canonical architecture

### 7.1 Layer model

1. **Presentation layer** — Homekeeper WebView, HTML/CSS/JS, Canvas 2D, touch HUD, accessible controls, audio/visual feedback. It renders state and collects user intent; it does not own rules.
2. **Simulation core** — pure transition functions, state schema, rulesets, integer/fixed-point math, seeded PRNG, canonical serialization, replay. This is the only authority for gameplay rules.
3. **Asset system** — seed, parameter schema, generator version, geometry/material/rig rules, bounded local reconstruction, content hashes.
4. **Protocol layer** — messages, receipts, identity references, authentication, validation, dispute, admission, export/import, migration.
5. **Transport adapters** — QR/file/clipboard exchange first; local network transport later; internet transport only after its signaling, relay, security, and availability assumptions are declared.
6. **Persistence layer** — local player archive, match history, world shard, checkpoints, import/export, migration packages.
7. **Verification layer** — Darkith's existing source/build/CI/admission machinery plus gameplay-specific tests and gates. No parallel build system.
8. **Governance layer** — declared authority, operator accountability, human halt, appeal, ruleset changes, membership, and federation policies.

### 7.2 Target repository layout

Target only; these paths were not present in the reviewed source archive:

```text
app/src/main/assets/games/
  core/
    state.js
    transition.js
    ruleset.js
    random.js
    canonical.js
    replay.js
    numeric.js
  assets/
    schema/
    generators/
    manifests/
  protocols/
    messages.js
    receipts.js
    identity.js
    authentication.js
    validation.js
    arbitration.js
    admission.js
    migration.js
  modes/
    garden.js
    stack.js
    care.js
    duel.js
    salvage.js
    audit.js
    territory.js
  persistence/
    archive.js
    export.js
    import.js
    checkpoints.js
  render/
    canvas2d.js
    hud.js
  tests/
    vectors/
    determinism.js
    receipts.js
    admission.js
```

The directory layout is a target contract, not evidence that files exist. A different layout may be accepted only if the same boundaries and testable contracts are preserved. Do not create duplicate cores or shadow registries.

### 7.3 Core isolation

The core must not import Android bridge code, DOM APIs, Canvas, storage, networking, clocks, or model APIs. The renderer and host adapt external input into typed actions. Persistence and transport serialize canonical protocol objects. The core receives only explicit inputs.

No dynamic allocation in the authoritative tick loop is a performance target, not an excuse to make the implementation unsafe or unreadable. Preallocated arrays and bounded entity pools are preferred after profiling. Receipt serialization, hashing, and UI work may occur outside the tight simulation loop. Correctness takes priority over premature micro-optimization.

### 7.4 Homekeeper bridge boundary

The existing native bridge is a host capability surface, not an unrestricted gameplay API. Gameplay may receive only narrow, versioned methods with:

- exact method name and version;
- request and response schema;
- explicit permission and origin policy;
- bounded payload size;
- timeout and cancellation behavior;
- error semantics;
- threading guarantees;
- contract tests and runtime feature detection.

No game page receives unrestricted shell execution, arbitrary file access, or arbitrary native capability merely because a method exists in `window.darkith`. A Kotlin method's existence does not prove the game page calls it, nor that the method is safe for untrusted game content.

---

## 8. State, actions, rulesets, and replay contract

### 8.1 Canonical state

A state object must be fully reconstructable and include every value that can affect future legal actions or outcomes. At minimum, the schema declares:

- protocol and state schema version;
- game, match, and ruleset identifiers and versions;
- simulation tick and event sequence;
- participant identifiers and roles;
- board/world geometry and coordinate-frame version;
- entity identifiers and bounded component state;
- resource inventories and accounting balances;
- status effects, timers expressed in simulation ticks, and recovery state;
- PRNG state or reproducible seed/draw position;
- active turn/phase and legal-action policy;
- previous accepted state or checkpoint reference.

Derived presentation values must not be stored as authoritative state unless their derivation is explicitly versioned and replayed.

### 8.2 Action envelope

Each action declares at least:

- `action_id` unique within its namespace;
- `match_id` and `ruleset_version`;
- `event_sequence` and `simulation_tick`;
- `actor_id` and role;
- `action_type`;
- schema-validated input;
- authorization context;
- optional spatial coordinate and coordinate-frame identifier;
- prior state hash or checkpoint reference.

The validator rejects unknown action types, extra privileged fields, invalid ranges, unauthorized actors, stale state references, duplicate IDs, and oversized payloads.

### 8.3 Spatial and causal address

For spatial actions, a causal address binds the event to a declared world/shard, simulation tick, event sequence, actor, coordinate frame, units, quantized position, and prior state/receipt reference. Coordinate transforms, precision, origin, and frame version are explicit. Position alone is not chronology and does not prove an event occurred at a claimed wall-clock time.

The event's history is path-dependent. Any hysteresis, threshold crossing, or stateful spatial rule must be represented as explicit state and transition history. A later state must not be used to invent or erase its preceding path.

### 8.4 Replay

Replay starts from a declared genesis or accepted checkpoint and applies the complete ordered action sequence using the exact ruleset and generator versions. It compares:

- each transition's canonical next-state bytes;
- each state hash;
- each receipt hash and previous-event link;
- resource balance deltas;
- final state and result.

Replay success is scoped to the supplied history and implementation. It does not establish honest input origin or global consensus.

---

## 9. Evidence receipt protocol

### 9.1 Receipt purpose

Every consequential action emits a portable receipt. A receipt records what a participant or system claims happened and supplies bytes that can be independently checked. It is not itself a currency, a personhood proof, a truth oracle, or a global acceptance decision.

### 9.2 Canonical envelope

The following is the minimum logical structure. Exact JSON schema, byte representation, algorithm identifiers, and compatibility rules must be frozen in a separately test-vector-backed protocol release before implementation is called qualified.

```json
{
  "protocol": "darkith-game-event",
  "protocol_version": 1,
  "schema_id": "darkith.game.event",
  "schema_version": 1,
  "game_id": "...",
  "ruleset_id": "...",
  "ruleset_version": 1,
  "match_id": "...",
  "world_id": null,
  "shard_id": null,
  "event_sequence": 12,
  "simulation_tick": 12,
  "participant_id": "public-id",
  "participant_role": "player",
  "action_type": "move",
  "input": {},
  "coordinate_frame_id": null,
  "causal_position": null,
  "pre_state_hash": "...",
  "post_state_hash": "...",
  "previous_event_hash": "...",
  "resource_delta": {},
  "result": {},
  "signer_key_id": "...",
  "signature_algorithm": "...",
  "signature": "...",
  "receipt_hash": "..."
}
```

### 9.3 Hash and signature construction

The implementation must avoid circular hashing:

1. Construct the canonical payload with all semantic fields and signer metadata, excluding `signature` and `receipt_hash`.
2. Serialize using the frozen canonicalization profile.
3. Compute `payload_hash = SHA-256(domain_separator || canonical_payload_bytes)`.
4. Sign the domain-separated payload hash using the declared signature algorithm and the participant's private key.
5. Construct the receipt envelope containing the payload, signature, and signature algorithm/key identifiers.
6. Compute `receipt_hash` over the canonical envelope excluding the `receipt_hash` field itself.
7. Set the next receipt's `previous_event_hash` to this `receipt_hash`.

The exact protocol v1 domain separators are ASCII bytes including the final NUL byte:

- payload hash: `DARKITH-GAME-EVENT-PAYLOAD-V1\0`;
- receipt hash: `DARKITH-GAME-EVENT-RECEIPT-V1\0`;
- seed derivation: `DARKITH-GAME-SEED-V1\0`;
- key identifier: `DARKITH-KEY-ID-V1\0`.

`payload_hash = SHA-256(payload_domain || canonical_payload_bytes)`. The Ed25519 signature is computed over the 32 raw bytes of `payload_hash`. `receipt_hash = SHA-256(receipt_domain || canonical_envelope_bytes_without_receipt_hash)`. The first receipt links to the fixed 32-byte all-zero genesis predecessor; the genesis manifest itself is separately hashed and signed by the declared genesis authority. For coordinated sessions, `canonical_session_context` is the JCS byte representation of `{protocol, match_id, ruleset_id, ruleset_version, participants}`, where `participants` is sorted by the UTF-8 byte order of `participant_id`. Each participant contributes exactly 32 reveal bytes. Concatenate those 32-byte contributions in the same participant order, then compute `SHA-256(seed_domain || canonical_session_context || concatenated_contributions)`; the first 16 digest bytes are the PRNG seed. A local session obtains its 16-byte seed from the platform cryptographic random source. An all-zero 16-byte seed is invalid and must be rejected; no fallback or silent re-seeding is allowed. A key identifier is the lowercase hexadecimal SHA-256 digest of `key_domain || raw_public_key_bytes`.

Protocol v1 uses **Ed25519** signatures as specified by RFC 8032. The public key is 32 bytes and the signature is 64 bytes. Ed25519's deterministic signing means the same key and message produce the same signature bytes. Key generation still requires cryptographically secure randomness. The target WebView/native provider must pass the RFC 8032 test vectors before signed receipts are enabled. If Ed25519 is unavailable, signed receipt creation and persistent admission are blocked; there is no silent algorithm fallback. A future signature algorithm requires a new registry entry and compatibility tests.

The simulation state hash and unsigned payload hash are the cross-implementation deterministic comparison points. A signature is signer-specific: replay verifies the supplied signature but does not regenerate another participant's private-key signature. Receipt hashes are identical across replicas when the same canonical envelope and signature are replicated. Multiple endorsements, if introduced, are sorted by key identifier and versioned as a separate envelope schema.

A signature verifies a key-to-bytes relationship. Authorization additionally checks that the public key was permitted to act in that match, at that sequence, under that ruleset. A valid signature from an unauthorized key is rejected.

### 9.4 Cryptographic algorithm policy

Use standard cryptographic APIs where available; do not implement cryptographic primitives from scratch. SHA-256 is the baseline digest target. Signature algorithms are selected through a versioned registry and tested on the actual Android WebView and all supported replay hosts. Ed25519 and ECDSA are candidates, not assumed universally available on every embedded WebView. HMAC is not a substitute for independently verifiable public-key signatures where verifiers do not share a secret.

Web Crypto APIs are available only in secure contexts on supported browsers; local WebView behavior must be measured. Hashing via `SubtleCrypto.digest()` is asynchronous and buffers the complete input, so receipt-size limits and batching are required. The implementation must test feature availability and fail closed if the required primitive is unavailable. It must not silently switch to an unreviewed custom hash implementation.

### 9.5 Hash-chain limits

A hash chain makes edits detectable relative to a known checkpoint. It does not prevent:

- deletion of the entire unanchored chain;
- creation of a competing chain;
- a dishonest signer signing false data;
- a host withholding records;
- a key being stolen or misattributed;
- a colluding group accepting a false history.

Anchoring, replication, independent witnesses, and governance determine how strongly a history is protected against rollback or suppression. Their trust assumptions must be explicit.

### 9.6 Temporal and geometric provenance

Wall-clock timestamps are optional, externally sourced metadata and are never simulation inputs. A timestamp is a claim made by a clock or witness. Chronology is primarily represented by event sequence, simulation tick, causal predecessor, state hash, and accepted checkpoint. Where physical timing matters, record the clock source, uncertainty, monotonic-clock domain, and independent attestation if available.

For spatially meaningful events, include the event's coordinate frame, quantized position, and transformation provenance. This geometrically addresses where an event belongs in the simulated world; it does not by itself establish when it occurred. Time and space are linked through the event's causal address and state history, not by treating a coordinate as a clock.

### 9.7 Dispute state machine

`PROPOSED → VALIDATING → ACCEPTED | REJECTED | CONTESTED → AUDIT → FINALIZED | HALTED`

An unresolved dispute never silently becomes success. `FINALIZED` requires the declared authority's decision and preserved evidence. A finding is not a remedy; a proposed remedy is not an executed remedy; an executed remedy is not a verified resolution.

### 9.8 Player-held archive

A player archive contains the player's identity references, public keys, avatar/asset definitions, seeds, own actions, received and accepted receipts, inventory snapshots, blueprints, memberships, compatibility declarations, and replay data. It excludes private keys unless a separately designed, encrypted key-backup mechanism explicitly requires them. The ordinary export must never contain raw private keys.

---

## 10. SAVF boundary and gameplay admission

### 10.1 Do not conflate gate registries

The SAVF core and gameplay admission solve related but different problems. The reviewed repository snapshot's `app/src/main/assets/savf_core.html` defines eleven SAVF gate keys (`phi0` through `phi10`) and a `HARD` map for eight of them. Those keys are mapped to SAVF claim classes such as integrals, derivatives, exponentials, logarithms, percentages, matrices, trigonometry, and relations.

Those eleven mathematical claim gates are not the twelve gameplay admission gates in this document. They must not be relabeled, repurposed, or treated as a one-to-one gameplay policy. The proposed generic adapter that simply imports `GATES` and `HARD` and calls `verdictFromGates()` as the entire gameplay admission decision is rejected as a semantic boundary error.

### 10.2 Gameplay admission remains its own contract

Gameplay runs its own twelve gates (Section 18). Each gate evaluates gameplay-specific evidence. The result is stored with the gate ID, capability ID, test version, evidence references, execution state, and residuals.

SAVF may be invoked for the claims it actually governs—for example, a mathematical claim embedded in a ruleset, asset schema, or resource calculation. SAVF's verdict is retained as a scoped sub-result. It does not replace gameplay authorization, validation, arbitration, compatibility, or device resource gates.

### 10.3 SAVF adapter requirements

A future adapter must:

- consume the frozen SAVF registry without copying or redefining its gate meanings;
- map only claims that genuinely belong to SAVF's supported claim classes;
- preserve the original SAVF claim and gate identifiers in evidence;
- validate the full input schema before calling the SAVF verdict function;
- reject missing keys, unknown keys, unknown states, malformed counts, and inconsistent claim-to-gate mappings;
- preserve `REVIEW`, `BLOCKED`, and `LIED` as SAVF claim-level results, never convert them automatically into a human intent finding;
- return a scoped result and evidence reference to gameplay admission, not a global admission verdict;
- include independent adapter tests and mutation tests.

### 10.4 Concrete source-level defect to guard against

In the reviewed SAVF snapshot, `verdictFromGates(states, claimCount)` iterates the known keys and recognizes `fail` and `marginal`; other values are not independently schema-rejected by that function. The included exhaustive test enumerates the 3^11 combinations of `pass`, `marginal`, and `fail`, and confirms one all-pass assignment. That exhaustive test does not cover malformed objects, absent keys, unexpected values, or inconsistent `n/a` states.

Therefore a gameplay adapter must fail closed before delegation. It must test malformed/missing/extra keys, unknown values, zero and invalid claim counts, unexercised gates, and mixed evidence. Do not claim that the existing 3^11 test proves the adapter total over every possible input shape.

### 10.5 Verdict semantics

For gameplay admission, use explicit domain outcomes:

- `PASS`: every mandatory gameplay gate passed with evidence;
- `BLOCKED`: required evidence or capability is missing, marginal, or not yet evaluable;
- `REJECTED`: the proposed action/transaction violates a declared rule or authorization policy;
- `CONTESTED`: competing histories or authority claims require arbitration;
- `REVIEW`: no qualifying claim or insufficient basis for a decision;
- `HALTED`: operation is stopped pending a defined recovery or human decision.

Never infer a person's intent from a failed transaction. If the SAVF subsystem returns `LIED`, preserve it as the SAVF engine's classification of the evaluated claim; do not convert it into a claim that a player knowingly lied.

---

## 11. Trust, identity, transport, and multiplayer

### 11.1 Four operational modes

**A. Pass-and-Play.** One device, sequential participants, no network. The first implementation target.

**B. Peer Exchange.** QR, clipboard, or file transfer. Supports asynchronous challenge/response and offline exchange. It is not live multiplayer.

**C. Coordinated Host.** A host or relay coordinates messages and applies a declared arbitration policy. The host is an authority with stated limits, not a trustless consensus system.

**D. Federated / Co-Hub.** Multiple nodes coordinate checkpoints, membership, and migration. This is a design target until consensus assumptions and adversarial behavior are implemented and tested.

### 11.2 Identity

Identity uses locally generated public/private key pairs where supported. Public identifiers and key references may appear in receipts; private keys never do. A key is not a person. The system must define key rotation, revocation, recovery, loss, delegation, duplicate identity assumptions, and participant role authorization.

No central account is required for the local genesis path. Any later identity provider is an optional trust dependency and must not become the only means of exporting or verifying a player's own archive.

### 11.3 Transport order

1. Clipboard / QR / file exchange.
2. Local WebSocket over an explicitly available hotspot/LAN service.
3. WebRTC only after signaling, peer discovery, relay requirements, permission, and failure behavior are implemented.
4. Other transports only through versioned adapters and tested capability declarations.

BroadcastChannel is limited to same-origin browsing contexts; it is not LAN transport. A WebSocket client is not a WebSocket server. A WebView bridge does not automatically provide Bluetooth, Wi-Fi Direct, WebRTC, or a socket listener. A static page does not coordinate live sessions by itself.

### 11.4 Transport-independent message set

The canonical message family is:

`ROOM_CREATE, ROOM_JOIN, PLAYER_HELLO, RULESET_DECLARE, STATE_COMMIT, ACTION_SUBMIT, ACTION_ACCEPT, ACTION_REJECT, STATE_SYNC, RECEIPT_SUBMIT, RECEIPT_VERIFY, DISPUTE_OPEN, DISPUTE_RESOLVE, PLAYER_LEAVE, ROOM_CLOSE`

Every message carries protocol version, message type, sender identity reference, session/match identifier, sequence or correlation identifier, bounded payload, and authentication context where required. Message arrival order is not authoritative. Unknown versions are rejected or routed to an explicit compatibility path.

### 11.5 Shared randomness

Commit-reveal may be used for jointly selected randomness:

1. each participant commits to a digest of its secret contribution and session context;
2. all commitments are received before reveals are accepted;
3. participants reveal contributions;
4. each verifier checks each reveal against its commitment;
5. the final seed is derived by a frozen, domain-separated function over the ordered contributions;
6. missing or invalid reveals invoke a predeclared failure rule.

Commit-reveal reduces some last-mover manipulation. It does not prevent collusion, denial of service, Sybil identities, coercion, or selective aborts. The failure rule and trust model must be explicit.

### 11.6 Arbitration and divergent histories

A mismatch halts automatic acceptance. The system preserves both histories, their receipt chains, signer data, and checkpoints. The arbiter replays each branch and applies the declared conflict policy. “Longest chain wins” is not a default truth rule: length alone can reward spam or withheld history. Any fork-choice rule must be justified against the declared threat model and governance policy.

---

## 12. Seven universal gameplay modes

All seven modes use the same core, ruleset registry, asset model, accounting, identity, and evidence format. A mode is a ruleset and presentation profile, not a separate engine.

### 12.1 Garden — Genesis On-Ramp

Tap to plant, water, tend, and harvest. Seeds, growth rules, resource inputs, and harvest outputs are deterministic and versioned. QR/file exchange may transfer a challenge or seed package. A harvest emits a receipt describing the in-game action and resource delta; it does not automatically mint world currency or prove real-world labor value. Basal recovery is enforced through the game-state budget.

### 12.2 Stack — Universal Builder

Sort, match, assemble, and construct from bounded pieces. A completed structure emits a blueprint/assembly receipt with component identities, source references, transformation steps, and generator version. This mode can exercise the CAD_ASM provenance model, but it does not prove a CAD_ASM kernel exists. Any component without a valid origin is rejected from the persistent inventory.

### 12.3 Care — Universal Empathy

Feed, tend, maintain, and restore entities through a non-coercive timer or turn-based schedule. No punitive streaks, forced notifications, or attention traps. A receipt proves only that the game entered and completed the declared Care state under the game rules; it does not prove that a human rested, provided real care, or experienced a health benefit.

### 12.4 Duel — Universal Strategist

Turn-based movement, attack, defend, and tactical actions on a 5×5 or 8×8 grid. Units derive from declared seeds and parameter schemas. Stamina and action budgets are finite. Combat is a pure deterministic transition with no hidden server roll. Challenge fairness requires an agreed seed or a specified commit-reveal process; a seed selected unilaterally is not automatically fair.

### 12.5 Salvage — Universal Mechanic

Dismantle, haul, inspect, repair, and rebuild finite wrecks. Each recovered subcomponent has an ID, source, material class, condition, mass or game-defined quantity, and permitted transformation history. Salvage Snap is a quick sorting variant, not a separate economy. Destruction, degradation, waste, and loss are recorded; fabricated salvage and component duplication are rejected.

### 12.6 Audit — Universal Auditor

Inspect receipt chains and identify defects such as a wrong previous hash, missing required field, invalid signature, reused ID, sequence gap, unsupported ruleset, impossible balance, unauthorized action, or malformed canonical payload. Successful play teaches the distinction between digest integrity, signer authentication, action legality, and legitimate arbitration.

### 12.7 Territory — Universal Sovereign

Control objectives on a grid or fixed-point spatial field. It is the first mode to exercise coordinated transport, declared host authority, divergent histories, and migration packages. It does not claim Co-Hub consensus or host migration is operational until multi-node tests prove it.

### 12.8 Shared output contract

Every mode emits or references:

`GAME_ID, RULESET_ID, RULESET_VERSION, INITIAL_STATE, PARTICIPANT_SET, ACTION_SEQUENCE, FINAL_STATE, RESULT, RECEIPT_CHAIN, ADMISSION_STATUS`

A local score has no automatic currency, ownership, or persistent-world effect. It enters a persistent shard only through the admission contract in Section 2.4.

### 12.9 Relationship to the earlier four-mode consolidation

The earlier compact catalog is preserved by mapping its concepts into the seven-mode register:

- Seed Duel → Duel;
- Scrapyard / Salvage Ledger → Salvage;
- Audit Heist → Audit;
- Territory / Trace Contest → Territory.

Garden, Stack, and Care remain distinct on-ramp, construction, and care modes. No prior concept is silently deleted or counted as an eighth ruleset.

---

## 13. Persistent world shard

### 13.1 Shard manifest

A shard declares:

- `world_id` and `shard_id`;
- genesis record and seed reference;
- ruleset registry and supported versions;
- terrain/resource profiles and coordinate-frame definitions;
- state sequence and accepted checkpoints;
- required transaction history and receipt roots;
- participant and operator records;
- resource inventory and accounting policy;
- asset generator versions and content hashes;
- compatibility and migration declarations;
- governance and arbitration policy;
- manifest integrity data.

### 13.2 Genesis and resource ceiling

The genesis record defines initial resources, permitted sources, quantities, units, and constraints. Material totals are finite within the simulation's accounting model. New material must have an explicit source and transition rule. This is a closed-world accounting invariant, not a claim of literal thermodynamic conservation.

### 13.3 Offline progression

Progression may advance through explicit recorded events, scheduled processing, or bounded offline progression. Real time, simulation ticks, foreground activity, basal recovery, and background processing are distinct. Any elapsed-time-derived effect must enter as an explicit, provenance-bearing input and must be replayable under the declared trust model. Wall-clock time is never read invisibly inside the core.

### 13.4 Shutdown and operator failure

Players retain their own archives. If a host disappears, a new operator may reconstruct the last mutually verifiable checkpoint from player-held records and available witnesses. Unresolved events remain unresolved. A replacement host does not inherit legitimate authority automatically. “Cannot be shut down” is not a valid technical claim; the design objective is recoverability, portability, and reduced single-operator dependence.

---

## 14. Resource economy and accounting

### 14.1 Three ledgers that must not be conflated

1. **Evidence ledger:** records actions, claims, signatures, provenance, and verification results. Receipts live here.
2. **Simulation resource ledger:** tracks in-game material, energy, stamina, components, balances, transformations, sinks, and losses under a ruleset.
3. **Real-world economic ledger:** measures actual production, extraction, retention, valuation, distribution, governance, and material outcomes under the Omega economic architecture.

An evidence receipt is not a unit of money. An in-game inventory balance is not community wealth. A project progress balance is not an economic extraction ratio. No conversion between these ledgers occurs without a separately specified, authorized, measured, and auditable adapter.

### 14.2 Five economic principles for gameplay

1. **Evidence before credit.** Receipts document contributions; they are not speculative tokens or monetary instruments.
2. **Genesis floor.** The local genesis path is free, offline-capable, and has no paywall to enter.
3. **Floor equals ceiling as a conformance target.** A valid result computed on a low-resource phone must be equivalent to the same result computed on a larger host when the canonical inputs, ruleset, and protocol are identical. This is proven by cross-host test vectors, not declared.
4. **No extraction.** No purchase skips P13 recovery, no coercive retention mechanic, no punitive exit, and no hidden attention tax.
5. **Antigenic inversion.** The design returns portable, inspectable evidence of in-game contribution instead of extracting attention as the product. It does not claim that evidence has market value.

### 14.3 Resource lifecycle

`source → raw → refined → component → assembly → use → degradation → dismantle → salvage → repair/refine → reassemble`

Each transition declares input quantities, output quantities, loss/sink, unit, rounding, authority, and evidence. Negative inventory, duplicate claims, replayed rewards, unbacked minting, double spending, unauthorized transfer, fabricated salvage, and component duplication are rejected.

### 14.4 Accounting closure

For each resource class, define genesis quantity, permitted inputs, transformations, losses, sinks, recovery, precision, rounding, and reconciliation. A closed game ledger can demonstrate internal accounting consistency. It cannot establish physical conservation, community wealth, or absence of real-world extraction.

### 14.5 Omega economic architecture boundary

The gameplay blueprint must preserve the Omega invariant fixture's separation:

- five economic mechanisms: Production, Extraction, Retention, Governance, Autophagic Feedback;
- M1–M6 implementation modules;
- S1–S7 substrate connections;
- D01–D13 canonical economic domains.

These are three different classifications. Do not rename a game mode as an economic mechanism, a receipt adapter as a retention engine, or generic admission infrastructure as an implemented economic capability.

Gameplay receipts may become evidence inputs for D01 contribution accounting only after the economic system defines its own validation, valuation, consent, dispute, and double-counting rules. A gameplay receipt alone does not calculate `W_in`, `E`, or `S`.

#### 14.5.1 Canonical economic mechanisms

The five mechanisms are process categories, not implementation modules:

1. **Production** — what the community produces and contributes.
2. **Extraction** — what value or resources leave the community or are imposed as externalized cost.
3. **Retention** — what remains accessible, locally controlled, and circulating.
4. **Governance** — who may authorize, allocate, correct, and enforce.
5. **Autophagic Feedback** — detection, diagnosis, authorized correction, measurement, verification, and reconciliation.

#### 14.5.2 Canonical economic domains D01–D13

These definitions preserve the Omega invariant fixture. Their statuses are fixture-reported design states, not gameplay implementation results. The fixture's stated repository basis differs from the uploaded gameplay source archive; all executable status claims require a fresh current-main audit.

| Domain | Canonical responsibility | Fixture-reported status |
|---|---|---|
| D01 | Community production, contribution, and care accounting; labor, productive output, care/non-market work, shared assets, origin, ownership, destination, valuation, disputes, corrections, and double-counting prevention. Produces candidate `W_in`. | SPECIFIED; no RLCR/care/valuation executable reported |
| D02 | External extraction and manufactured-scarcity detection; rents, interest, platform/intermediary fees, algorithmic capture, enclosure, monopoly capture, capital flight, ecological depletion, externalized costs, and per-transaction attribution. Produces candidate `E`. | SPECIFIED |
| D03 | Economic retention and circulation; retained surplus, cooperative ownership, commons dividends, reserves, reinvestment, distribution, reciprocal settlement, accessibility, local control, and circulation. | SPECIFIED; project deficit tooling is explicitly not economic retention |
| D04 | Economic signal integrity and independent measurement; clocks, independent references, economic gauges, price/allocation signals, uncertainty, staleness, manipulation, and reconciliation. | SPECIFIED |
| D05 | Subsistence-floor and sufficiency accounting; food, water, shelter, energy, healthcare, essential care, sanitation, distribution, shortage detection, and emergency allocation. | SPECIFIED (conceptual) |
| D06 | Ecological and physical-resource accounting; material/energy throughput, waste, regeneration, depletion, resource intensity, carrying capacity, and longitudinal measurement. | SPECIFIED |
| D07 | Dual-stake governance and sovereign authority; representation, assembly authorization, quorum, voting integrity, veto, recall, decision provenance, parameter-change authorization, legal structures, and succession. | SPECIFIED |
| D08 | Economic autophagic feedback; monitor production/extraction/retention/well-being/resource use, detect sufficiency deviation, calculate proposals, obtain assembly authorization, intervene, measure, verify, reconcile, and preserve failed interventions. | SPECIFIED; software autophagy is reusable infrastructure, not economic implementation |
| D09 | Economic remedy, restitution, and enforcement; violation registration, corrective allocation, recovery, restitution, enforcement provenance, remedy verification, and recurrence prevention. | SPECIFIED |
| D10 | Sovereign exchange and federation; origin/destination verification, origin-token validation, federation transport, cross-community accounting, reciprocal settlement, legal recognition, disputes, entry/exit, and sovereignty preservation. | SPECIFIED |
| D11 | Executable composition and delivery; composes qualified economic units through a frozen integration predicate and delivers scenarios. | SPECIFIED; integration unverified |
| D12 | Universal verification, evidence, propagation, and closure; detection, defect classification, root-cause trace, authorized repair, reverification, evidence sealing, blast-radius verification, and recurrence prevention. | PARTIAL |
| D13 | Software labor and sustainable-production layer; effort, sustainable workload, technical debt, knowledge silos, bus factor, mentorship, on-call burden, review integrity, collective participation, and anti-capture controls. | SPECIFIED |

#### 14.5.3 Implementation modules M1–M6 and substrate adapters S1–S7

The Omega fixture keeps modules separate from mechanisms and substrate adapters. Preserve these identifiers; do not invent expansions for acronyms whose authoritative expansion is not frozen in the available source.

| Identifier | Fixture designation | Fixture-reported implementation boundary |
|---|---|---|
| M1 | AQP | Economically specified; generic admission infrastructure is reusable but does not itself implement economic qualification |
| M2 | RLCR | Missing as executable in the fixture's audited tree |
| M3 | Detect | Missing as executable economic detection in the fixture's audited tree |
| M4 | Retention | Missing as executable economic retention in the fixture's audited tree |
| M5 | PID | Economically specified; software PID is reusable infrastructure; assembly-frozen economic targets were reported missing |
| M6 | SE | Missing as an economic qualification engine in the fixture's audited tree; a project-ratio CI invariant is not equivalent |
| S1–S7 | Substrate adapters | Reported missing as operational host connections in the fixture; a documented interface is not an operational adapter |

The fixture-reported M/S statuses must be rechecked against current source before implementation work or public status updates. No generic software gate, offline shell, PID loop, ledger, or build chain inherits the status of an economic capability that later consumes it.

The governing economic relationships remain:

`W_in − E = S`, with `S ≠ 0` as the stated economic invariant, and `lim(t→∞) E/W_in = 0` as a measured terminal objective subject to the survival constraints. The ratio is undefined when its denominator is zero; the economic implementation must specify that case rather than divide by zero or fabricate a result.

Project accounting remains separate:

`W_p − E_p = S_p`

A project deficit tool cannot establish economic retention. A closed project task list cannot establish non-extractive economic operation.

### 14.6 Namespace preservation

When economic quantities are referenced, preserve the Omega namespaces:

- `SE.*` — Field Guide / sustainable-effort quantities;
- `ASE.*` — economic architecture quantities, including community wealth, extraction, retention, and extraction ratio;
- `Proj.*` — project progress accounting.

`SE.χ` is not `ASE.χ`. `Proj.S` is not `ASE.S`. Every quantity carries a unit, denominator, measurement window, provenance, and uncertainty. Structural hypotheses remain hypotheses until tested against field data.

---

## 15. Recovery and P13 implementation contract

### 15.1 Game-state recovery

Foreground play consumes a declared game-defined action or stamina budget. Reaching the threshold moves the session into a basal recovery state. The ruleset specifies the transition, permitted actions during recovery, minimum game ticks, and the condition for returning to foreground play.

### 15.2 No biological inference

The system does not read health data, infer sleep, infer fatigue, or claim that a player is medically rested. P13 is a non-coercive gameplay and ledger rule. The game may disclose that a recovery phase is required by the game mechanic; it may not prescribe a real-world sleep schedule.

### 15.3 Exit and interruption

Leaving the game has no punishment. No streak loss, expiring reward, social penalty, paid skip, or hidden progression penalty is permitted. Session state is saved safely. Recovery can be completed later according to the declared game rules. Notifications are opt-in and non-coercive.

### 15.4 Evidence

A Care or recovery receipt records only the game's declared state transition, its simulation tick, and the relevant resource budget. It does not attest to real-world human behavior beyond the app's own interaction record.

---

## 16. Optional AI

The authoritative core runs with zero neural models. NPCs begin as inspectable deterministic rules. Optional model output is an untrusted proposal, never an authority.

Every model proposal is validated by the same action schema and ruleset as player input. A model cannot mint resources, alter receipts, change ownership, rewrite rulesets, grant permissions, decide disputes, or bypass P13. Record model identifier, version, declared configuration, input reference, output, validation result, applied action, and evidence reference where a model is used.

A model's output is not ground truth, not a signature, and not a source of authority. Model availability is never required for the core loop.

---

## 17. Security and adversarial model

Assume:

- clients can be modified;
- users can submit malformed, oversized, stale, duplicate, replayed, reordered, or forged messages;
- participants can collude or use multiple identities;
- keys can be lost, stolen, revoked, or misattributed;
- hosts can fail, lie, censor, withhold, or selectively publish history;
- local archives can be edited or deleted;
- network partitions and process death can occur at any transition;
- imported assets and generators can be malicious or resource-exhausting;
- renderer and bridge inputs can be hostile;
- a valid signature can authenticate a false claim.

Required controls:

- strict schema validation and version checks;
- bounded input, entity, map, asset, receipt, and archive sizes;
- explicit authorization per action and transition;
- event-sequence, duplicate-ID, and replay protection;
- signature verification and key-role checks;
- deterministic replay and state-hash comparison;
- resource balance and provenance validation;
- safe import/export with integrity checks and limits;
- no dynamic code execution from imported assets;
- no unrestricted shell/native bridge access to game content;
- dispute preservation and explicit recovery after mismatch;
- mutation tests proving the gates detect deliberate defects;
- privacy minimization and explicit retention/export policy.

Each mode must document what it detects, prevents, tolerates, and cannot resolve. No mode may claim resistance to Sybil identities, collusion, censorship, or host capture without a specific threat model and evidence.

---

## 18. Admission gates (ΦΩ)

### 18.1 Short gate

Every mechanic must pass all four:

1. **Determinism** — same canonical inputs produce identical state and receipt outputs.
2. **Trace** — action and state provenance are reconstructable.
3. **Autophagic** — resource transformations, degradation, waste, and reclamation are accounted.
4. **Sovereignty** — the player can retain and export the relevant records without sole dependence on the operator.

Any missing or non-passing item rejects promotion.

### 18.2 Full twelve-point gate

1. **Determinism:** replay from canonical state, ruleset, parameters, and ordered inputs.
2. **Provenance:** origin of assets, actions, participants, and resources is identifiable.
3. **Authorization:** the actor is permitted to submit the action.
4. **Validation:** the action satisfies schema, state, and rules.
5. **Arbitration:** conflicting histories have an explicit legitimate resolution policy.
6. **Evidence:** receipts are portable, canonical, verifiable, and linked to history.
7. **Reclamation:** transformations, losses, waste, recovery, and salvage are accounted.
8. **Sovereignty:** players can retain, inspect, export, and migrate their own records.
9. **Biophysical accounting:** attention costs are disclosed; pause and exit do not punish; P13 is enforced as a game mechanic without biological claims.
10. **Resource bounds:** memory, CPU, storage, battery, and network use are measured on declared hardware, including the actual TECNO floor device.
11. **Compatibility:** an independent implementation can reconstruct the same state and receipt from the protocol specification and test vectors.
12. **Adversarial resistance:** invalid inputs, replay, duplicates, dishonest clients, host failure, archive divergence, and malformed data are tested.

### 18.3 Gate evidence record

Every gate result records:

- capability ID and gate ID;
- requirement and test version;
- execution environment and device identity class (not personal account identity);
- source/build identifiers;
- input fixture and expected result;
- observed result;
- status (`PASS`, `FAIL`, `SKIP`, `INACTIVE`, `UNVERIFIED`);
- output/evidence path and digest;
- residuals, limitations, and next corrective action.

`SKIP`, `INACTIVE`, and `UNVERIFIED` are non-passing. A gate may not be silently omitted from the summary. A corrected detector does not prove the system was corrected; the affected capability must be rerun.

---

## 19. Device and performance floor

The stated device floor is approximately 4 GB total RAM, not a promise that the app may consume 4 GB. The device's actual free memory, OS pressure, WebView heap, native heap, and concurrent processes vary. The implementation must measure rather than assume.

Initial constraints:

- Canvas 2D; small maps; bounded entities;
- fixed-step simulation with bounded work per tick;
- fixed-size pools where profiling justifies them;
- no mandatory 3D assets or neural model;
- no idle background simulation loop;
- incremental receipt/archive writes with bounded queues;
- explicit limits for QR payloads, imports, maps, and generated assets;
- graceful pause and recovery after process death;
- no unbounded in-memory history; archive to durable storage with verified checkpoints.

Measure on the actual TECNO device and at least one weaker or more constrained Android target:

- APK size and installed footprint;
- startup and first-interaction time;
- JS heap and native memory;
- peak resident memory and low-memory behavior;
- CPU per tick and sustained thermal behavior;
- battery use over a defined workload;
- storage growth per match and per world interval;
- network payload sizes and retry behavior;
- restore time after process kill;
- export/import time and peak memory;
- determinism agreement against a separate host implementation.

No numeric performance budget is frozen until baseline measurements exist. Every budget must state test conditions and workload.

---

## 20. Export, migration, and ruleset evolution

### 20.1 Player export

Player export includes identity references, public keys, avatar definitions, inventory snapshots, blueprints, accepted receipts, local history, memberships, compatibility declarations, and asset provenance. It excludes raw private keys by default.

### 20.2 World migration package

A world migration package includes world/shard identity, genesis reference, accepted checkpoint, required history, ruleset and generator versions, resource state, participant/operator records, governance policy, manifest, receipt roots, compatibility information, and integrity data.

### 20.3 Migration validation

The receiving node validates package size and schema, verifies manifest and receipt integrity, checks ruleset/generator availability, replays required history, reconciles resource balances, checks authorization and governance, and records any missing or unresolved history. It must not silently fill gaps.

### 20.4 Ruleset changes

Ruleset changes create a new immutable version. Each release includes a compatibility declaration, migration procedure, fixtures, replay tests, and a record of who authorized the change. Old versions remain available to interpret historical receipts. A version bump is not retroactive permission to reinterpret old events.

---

## 21. Repository integration and verified baseline

### 21.1 Reviewed repository artifact

The uploaded `darkith-forge-main.zip` was inspected as a source snapshot with archive base commit:

`ec2f2001d7980ff3b10d78ab75c0bb7a20a03e4e`

In that snapshot:

- `HomekeeperActivity.kt` constructs a WebView and attaches `HomekeeperBridge` as the JavaScript interface named `darkith`;
- `app/src/main/assets/savf_core.html` contains the SAVF engine and its eleven `phi0`–`phi10` gates;
- `tools/admission.py`, `tools/absolution_admission.py`, and `tools/authority_gate.py` are general repository/admission infrastructure;
- no `app/src/main/assets/games/` directory or gameplay core was present;
- no gameplay receipt, Garden, Stack, Care, Duel, Salvage, Audit, or Territory implementation was found in that archive.

This is a finding about the uploaded archive only. It is not a claim about every later `main` commit.

### 21.2 Current-main source spot-check (2026-12-09)

The live GitHub connector successfully retrieved these files from the `main` ref during final review:

- `README.md` — blob `f9a25fd4ab381eb6e6239031e61b2eaaef085712`;
- `app/src/main/java/com/darkith/transliaison/HomekeeperActivity.kt` — blob `2534b4dd7ce24e335cf4e561a41ebd0e86a05989`;
- `app/src/main/assets/savf_core.html` — blob `6d34bcaad4ade14fcbe37941a99370cb16e737e6`.

The current-main source spot-check confirms that `HomekeeperActivity` attaches `HomekeeperBridge` as `window.darkith` and loads `file:///android_asset/homekeeper.html`. The current SAVF file defines `phi0` through `phi10`, its `HARD` map, and the `verdictFromGates(states, claimCount)` behavior described in Section 10.4. This confirms the host and SAVF integration facts against live `main`, not merely the uploaded archive.

This was a targeted source check, not a complete recursive tree audit. The current-main gameplay directory inventory, full build, complete CI run, and device execution were not established by these fetches and remain `UNVERIFIED`. The uploaded archive remains a separate historical snapshot and must not be relabeled as current `main`.

### 21.3 Existing infrastructure versus gameplay capability

The Homekeeper WebView, native bridge, Forge build machinery, SAVF, and general admission tools are reusable host infrastructure. Under the Omega evidence invariant, their existence does not implement the gameplay core, gameplay receipts, any of the seven modes, the gameplay-specific twelve gates, or economic retention. Each capability retains its own status and evidence.

### 21.4 Target integration rule

Gameplay must be added to the existing Forge source/build/verification chain. It must not introduce a parallel Gradle build or a second repository gate universe. The implementation must add gameplay-specific tests to the existing CI and delivery process, preserving the distinction between source-only checks and artifact/device checks.

### 21.5 Canonical repository and delivery path

The single committed source of truth for this blueprint is `.github/blueprints/DK-DHIG-005-CANONICAL.md`. Its public raw download endpoint is `https://raw.githubusercontent.com/Deobfugazi/darkith-forge/main/.github/blueprints/DK-DHIG-005-CANONICAL.md`. Homekeeper or Termux can fetch that URL directly without a release asset, account token, or third-party service.

The existing provider-neutral CI entrypoint remains `tools/ci.sh`. The gameplay-specific admission gate is `tools/gameplay_blueprint_gate.py`; the existing `tools/blueprint_gate.py` also checks this exact document for prompt-injection directives, duplicate fenced blocks, and stale test-count claims. The GitHub Actions adapter runs the repository CI and, only after a successful push to `main`, uploads the exact canonical Markdown as `DK-DHIG-005-canonical-<commit SHA>`. The Actions artifact is a convenience copy; the raw `main` path remains the canonical download.

---

## 22. Canonical phased build order

The phases are dependency ordered. A later phase cannot be marked complete because an earlier phase is documented or because a generic gate passed.

### Phase 0 — Admission and baseline

- re-fetch and inspect current repository main;
- compare current main with the uploaded source snapshot;
- verify the actual Homekeeper asset loading and bridge path;
- confirm no existing gameplay subsystem is being duplicated;
- define canonical state/action schemas and numeric profile;
- freeze protocol version 1 test vectors;
- add gameplay tests to the existing Forge CI;
- measure APK, WebView, memory, CPU, storage, and startup baselines on the TECNO device.

**Exit condition:** source paths and host integration are verified; gameplay-specific test harness runs; baseline measurements are retained. No game feature is implied by passing Phase 0.

### Phase 1 — Single-device Genesis

Implement the pure core and the first two modes in controlled increments:

**Phase 1A — Core + Garden**

- canonical state and action schema;
- deterministic transition function;
- seeded PRNG with fixed test vectors;
- fixed-point/integer numeric helpers;
- Garden ruleset and local Canvas 2D presentation;
- SHA-256 receipt chain and local export/import;
- replay verifier and malformed-input tests.

**Phase 1B — Duel**

- turn ownership and legal action validation;
- 5×5 grid first; 8×8 only after resource measurement;
- finite stamina and deterministic combat;
- seed challenge format;
- receipt replay and tamper/dispute behavior.

**Exit condition:** independent replay of exported matches reproduces byte-identical canonical final state and receipt hashes on the target device and a second implementation. No multiplayer claim.

### Phase 2 — Circulation

- QR/URL/file challenge package;
- participant response import;
- schema and signer verification;
- deterministic replay on receiving device;
- rejection of altered, duplicate, stale, or incomplete packages.

**Exit condition:** two separate devices exchange a challenge asynchronously and independently reproduce the same result. This is peer exchange, not live multiplayer.

### Phase 3 — Two-device multiplayer

- select one real transport and verify it exists on both devices;
- implement room/session messages;
- participant identity and authorization;
- ordered action submission and acceptance;
- duplicate/replay rejection;
- disconnect, timeout, and host failure handling;
- divergent history preservation and arbitration.

**Exit condition:** two physical devices complete a session, independently verify the same accepted history, and produce retained device result files. Transport capability is named exactly as tested.

### Phase 4 — Economy and CAD_ASM provenance

- finite resource classes and units;
- source/raw/refined/component/assembly lifecycle;
- degradation, loss, dismantling, salvage, repair, and reclamation;
- duplicate and unbacked-mint rejection;
- resource ledger reconciliation;
- integration tests proving receipts remain evidence, not currency.

**Exit condition:** adversarial fixtures cannot create, duplicate, transfer, or reclaim resources outside declared rules.

### Phase 5 — Persistent world shard

- genesis and shard manifest;
- world state and checkpoint model;
- participant and operator records;
- persistent inventory and asset provenance;
- export, restore, and full replay;
- safe interruption and recovery.

**Exit condition:** a shard can be exported, restored on another host, and replayed to the same accepted checkpoint without silent gap filling.

### Phase 6 — Co-Hub and migration

- node identity and membership;
- replication and checkpoint exchange;
- quorum/fault assumptions;
- fork and partition policy;
- host migration and operator succession;
- adversarial network and governance tests.

**Exit condition:** independent nodes agree under the declared fault model, and disputed or unresolved cases remain visible. Do not call this trustless unless the architecture actually removes trusted authorities under a defined consensus model.

### Phase 7 — Expansion

- larger maps and entity counts;
- real-time combat only after deterministic tick and network authority are qualified;
- vehicles and NPC ecology;
- optional model agents;
- alternate renderers and operating systems;
- wider hardware and compatibility matrix.

**Exit condition:** each extension passes the same core, evidence, admission, resource, and compatibility gates. Expansion does not weaken the frozen invariants.

---

## 23. Canonical capability status ledger

The following is the status supported by the uploaded source archive and the targeted live-main source spot-check in Section 21.2. It is not a complete current-main status statement: recursive gameplay inventory, full CI, and device execution remain UNVERIFIED.

| Capability | Lifecycle status | Evidence / boundary |
|---|---|---|
| Homekeeper WebView host | IMPLEMENTED in reviewed archive | `HomekeeperActivity.kt` constructs WebView |
| Native bridge attachment as `window.darkith` | IMPLEMENTED in reviewed archive | `HomekeeperActivity.kt` attaches `HomekeeperBridge` |
| Forge build and repository verification machinery | IMPLEMENTED in reviewed archive | Existing build and `tools/` infrastructure; individual gates retain their own run states |
| SAVF engine and 11 `phi` gates | IMPLEMENTED in reviewed archive | `app/src/main/assets/savf_core.html` |
| Generic repository admission tools | IMPLEMENTED in reviewed archive | `tools/admission.py`, `tools/absolution_admission.py`, `tools/authority_gate.py` |
| Gameplay core and deterministic replay | MISSING in reviewed archive | No `games/` subsystem in uploaded archive |
| SHA-256 gameplay receipt protocol | SPECIFIED | No gameplay receipt implementation found in uploaded archive |
| SAVF-to-game adapter | DEFECTIVE AS ORIGINALLY PROPOSED | Direct reuse of mathematical `phi` gates as gameplay admission is a semantic mismatch; corrected contract is in Section 10 |
| Garden | SPECIFIED | Phase 1A target |
| Stack | SPECIFIED | Mode design only; CAD_ASM implementation not established |
| Care | SPECIFIED | Mode design only; no physiological claim permitted |
| Duel | SPECIFIED | Phase 1B target |
| Salvage | SPECIFIED | Mode design only; resource kernel not established |
| Audit | SPECIFIED | Mode design only; receipt protocol not implemented |
| Territory | SPECIFIED | Mode design only; transport and host authority not established |
| QR/file circulation | SPECIFIED | Phase 2 target |
| WebSocket room service | UNVERIFIED / not found in reviewed archive | No gameplay server implementation found in archive |
| WebRTC / Bluetooth gameplay transport | UNVERIFIED / not found in reviewed archive | No gameplay transport implementation found in archive |
| Persistent world shard | SPECIFIED | Phase 5 target |
| Co-Hub consensus and host migration | SPECIFIED | Phase 6 target; consensus assumptions not implemented |
| Economic D01–D13 executable integration | SPECIFIED / PARTIAL by Omega fixture | Gameplay must not inherit economic capability status from general infrastructure |
| Cross-device deterministic agreement | UNVERIFIED | No gameplay test run supplied |
| TECNO gameplay memory/CPU/battery profile | UNVERIFIED | No gameplay measurements supplied |
| Current GitHub `main` gameplay state | UNVERIFIED | Targeted live-main source spot-check completed; recursive gameplay path inventory was not performed |

---

## 24. Completion conditions

A gameplay capability is `QUALIFIED` only when its source, tests, and runtime evidence demonstrate every applicable requirement. The project as a whole is not complete merely because a blueprint exists, the directory tree is created, a UI renders, or a repository wrapper is green.

The complete gameplay system requires independent evidence for:

1. deterministic state transitions and cross-host replay;
2. authenticated, authorized participant actions;
3. complete, portable, tamper-evident receipt history;
4. legal action validation and explicit arbitration;
5. finite resource accounting and reclamation;
6. player-held export and migration;
7. non-coercive foreground/recovery behavior;
8. measured performance on the declared hardware floor;
9. compatibility across independent implementations;
10. adversarial resistance under the stated threat model;
11. explicit human governance and halt authority;
12. no substitution between gameplay proof, project accounting, and real-world economic qualification.

The Omega completion conditions remain distinct: economic sovereignty, material sustainability, democratic corrective authority, machine-enforced truth integrity, and demonstrable operational absolution. Gameplay can contribute evidence and infrastructure; it cannot by itself establish those five conditions.

---

## 25. Non-negotiables

- One simulation core.
- One canonical ruleset registry.
- One asset provenance model.
- One gameplay resource accounting model.
- One evidence receipt format.
- Separate simulation, authentication, validation, and arbitration responsibilities.
- Explicit trust assumptions for every mode and transport.
- Player-held exportable records.
- Explicit migration and ruleset-version rules.
- No coercive retention.
- P13 recovery as a game-state mechanic, never a medical claim.
- Measured device limits.
- Existing Forge build and verification chain.
- No mandatory neural model.
- No unbacked minting or fabricated resource origin.
- No false greens: `SKIP`, `INACTIVE`, and `UNVERIFIED` are non-passing.
- No promotion of general infrastructure as proof of a domain capability.
- No premature consensus, sovereignty, economic, or Singularity claims.

---

## 26. External technical references

These references inform implementation choices; they do not replace repository-specific tests or this protocol's threat model.

1. **RFC 8785 — JSON Canonicalization Scheme (JCS).** Defines deterministic JSON serialization for cryptographic operations, subject to I-JSON and IEEE-754 constraints. It is an Informational RFC, not an Internet Standards Track specification. https://www.rfc-editor.org/rfc/rfc8785.html
2. **MDN — `SubtleCrypto.digest()`.** Documents SHA digest behavior, secure-context requirement, asynchronous result, and whole-input buffering. https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/digest
3. **RFC 8032 — EdDSA: Ed25519 and Ed448.** Defines Ed25519 signing, verification, and test vectors; EdDSA signatures are deterministic. https://www.rfc-editor.org/rfc/rfc8032.html
4. **MDN — `SubtleCrypto.sign()` / `verify()`.** Documents signature generation and verification APIs and supported algorithm families. Availability must still be tested in the target WebView. https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/sign and https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/verify

No market-size, CPI, retention-survey, cozy-game, or legislative statistic is a gameplay dependency. Such claims belong in a separately sourced research appendix with publication dates, primary links, and status; they are intentionally excluded from this normative blueprint so that unsourced market claims cannot be mistaken for architecture evidence.

---

## 27. Canonical closing statement

Darkith Invariant Gameplay is one deterministic, inspectable, evidence-bearing simulation protocol operating across two horizons: ephemeral games and persistent world shards. Seven universal modes share one core, one ruleset registry, one asset system, one simulation resource ledger, one identity model, and one receipt protocol. Gameplay admission remains distinct from SAVF's mathematical claim gates and from the Omega economic qualification system. Players retain portable records; hosts and operators declare their authority; disputed histories halt for audit; resource origins and transformations remain traceable; and the recovery cycle is a non-coercive game mechanic rather than a claim about human biology.

The Forge supplies the host, build, and verification substrate. Gameplay capabilities earn their own status through source, compilation, tests, device runs, retained evidence, and independent replay. No document, founder, client, host, renderer, or platform can declare a capability complete on its own.

**One core. Seven modes. Two horizons. One evidence protocol. No false greens.**