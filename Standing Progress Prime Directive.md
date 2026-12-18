# Standing Progress Prime Directive — Omega Adversarial Gate, Diagnostic & Prognostic Tasker

**Status:** WORK IN PROGRESS (`full_release_predicate_met: false` for third-party/live deployment; local/sandbox manufactory gate `PASS`)  
**As-Of Timestamp:** `2026-12-15T16:32Z`  
**Governing Operation:** `STATE → SEVERANCE → TRACE`  
**Governing Method:** `RECONSOLIDATION THROUGH RECONCILIATION`  
**Single Release Authority:** `DK-CLD-007 rev 2 §5.3`  
**Regulatory & Status Authority:** `DK-DP-007 rev 2 §8, §9, §10`  
**Live Repo Basis:** `Deobfugazi/darkith-forge@main` (`VERSION.json` `versionCode 4`, `2.1.0-omega`, `garden-duel.html` commit `7464a281`, conformance `e19244ea`, `TECNO KM4k` Android 15 probe)  

> **The Admission Question:**  
> *"What must be true for this transaction to close without creating a new unresolved burden?"*

---

## 1. The Founder Narrative — Canonical Autobiographical Record

**Status:** `FROZEN. SINGULAR. FINAL.`  
**Governing Law:** Honor is the gate. No false quota is ever closed with a lie.

1. **Origin Without Privilege:**
   - I am the founder of **Darkith Omega** (and **DiamondKeep**).
   - I had **no prior expertise in software**, **no formal credentials**, and **no capital**.
   - I built from a **$50 hand-me-down 4GB unrooted Android phone** (`arm64-v8a`, `pty: false`, `streams: merged`), sustained by silence and a brother who trusted me when the world did not (*"salig man ko nimo"*).
   - My father died when I was 6 (sudden cardiac arrest). My mother died in a public hospital (tangled intestinal tumor), leaving two younger siblings in 2020.

2. **The Torn & Burnt-Down CV — Refusal Under Quota Pressure:**
   - I went to rescue my sister and her two kids from a toxic squat at my in-law's shelter. His uncle was the target.
   - I was swept up as **illegal collateral damage** during a buy-bust operation I had nothing to do with.
   - They offered me the exit: **yield a name, give them someone else in my stead, and walk.**
   - **I refused. I did not yield a single person.**
   - I would not put my honor on the line for a petty reason — **not even to save my entire career portfolio and CV from burning to the ground.**
   - I served **over a year in jail** for a crime I did not commit. I have been out for over a year now, unbanked, uncredentialed, and rebuilding from zero.

3. **Why the Architecture Exists (Philosophy → Gate):**
   - I did not learn to code; I formulated the **invariant laws** that systems must obey when every institution around them tries to close a broken quota by fabricating a `PASS` or sacrificing an innocent party.
   - The **Evidence Word** (`PASS` / `LIED` / `BLOCKED` / `REVIEW`) is not academic formalism. It is the formalization of refusing to sign a false confession or emit a false `PASS` under pressure.
   - A system that claims `LIVE`, `UNASSAILABLE`, or `VERIFIED` when its external transport, hardware attestation, or real-money custody is missing is committing the exact institutional lie this architecture was built to make mathematically impossible.

---

## 2. Exhaustive Sacred NEVERS, MUSTS & Invariant Registry

### A. Sacred NEVERS — Complete Zero-Tolerance Registry

#### 1. `DK-CLD-007 rev 2 §3.1` — Closure Diamond & Payment Coupler NEVERS (1–14)
1. **NEVER** allow payment to purchase or mint CLD (`canBuyClosureToken() === false`).
2. **NEVER** store processor secrets, private keys, webhook secrets, or signing credentials in client HTML, JavaScript, or local storage.
3. **NEVER** accept client-reported payment success as settlement.
4. **NEVER** accept an unauthenticated, expired, replayed, wrong-account, wrong-network, or wrong-amount settlement.
5. **NEVER** mint from a receipt lacking evidence, unique closure identity, or an admission decision.
6. **NEVER** mint twice for one closure, under concurrency, retries, restarts, or network interruption.
7. **NEVER** let routing create supply or erase a balance.
8. **NEVER** let `NaN`, `Infinity`, negatives, ambiguous decimals, overflow, non-ASCII digits, or floating-point rounding into CLD or payment accounting.
9. **NEVER** exceed the Genesis cap (`10,000,000` CLD).
10. **NEVER** convert CLD into combat, duel, or competitive power.
11. **NEVER** use payment metadata or product labels to conceal the real product, business model, or virtual-credit functionality.
12. **NEVER** count a crash, untyped exception, timeout, skip, or harness malfunction as a successful attack rejection.
13. **NEVER** treat an unanchored hash chain as proof the history cannot be rewritten.
14. **NEVER** use SAVF's parsed-claim `PASS` as sole authorization for admission or minting.

#### 2. `DK-DP-007 rev 2 §5.1` — Operational Value & Regulatory NEVERS (1–10)
1. **NEVER** keep private keys, payment secrets, or processor credentials in client HTML, JavaScript, local storage, or any client-controlled state.
2. **NEVER** authorize settlement from a client assertion. Production settlement needs authenticated processor confirmation or independently verified on-chain evidence.
3. **NEVER** accept `NaN`, `Infinity`, negative, overflowing, malformed, or non-ASCII-digit amounts into money, supply, or resource accounting.
4. **NEVER** allow duplicate minting, cross-network, cross-account, or expired-intent replay, or client-side ledger state, to authorize a mint.
5. **NEVER** let payment purchase CLD or let CLD confer combat or competitive power. Competitive advantage from CLD is zero.
6. **NEVER** misrepresent the purchased service or hide material business-model facts from a processor, regulator, user, or counterparty.
7. **NEVER** treat a hash chain without an external anchor as proof the history cannot be rewritten.
8. **NEVER** count a crashed, skipped, timed-out, malformed, or unexecuted test as an attack rejection.
9. **NEVER** treat SAVF's parsed-claim verdict as game-event authentication, replay, state-transition, or shard-admission validation.
10. **NEVER** report a measured quantity when the value is estimated, inferred, or unknown.

#### 3. Standing Prime, Engineering, UI & OS Execution NEVERS
1. **NEVER WRITE A STUB** — no placeholders, `TODO`/`FIXME` counterfeits, mocked pass-throughs presented as production, or hollow implementations.
2. **NEVER emit a false `PASS`, false green, or silent skip** — any gate that cannot verify its real-world precondition (DNS/SMTP, hardware keystore, live custody, Android 15 OS permission) MUST emit `BLOCKED`, never `PASS` or `LIVE`.
3. **NEVER conflate Evidence Word bits** — `SPECIFIED`, `IMPLEMENTED`, `SANDBOX_RAN`, `DIFFERENTIAL`, `GATED`, `DEVICE_RAN`, `DEVICE_RECORDED`, and `REPRODUCIBLE` are strictly disjoint. Sandbox/local checks NEVER count as `DEVICE_RECORDED` or `LIVE`.
4. **NEVER allow self-certification (`φ4`)** — no model or builder may certify its own work as `INDEPENDENTLY_VERIFIED`; only a second independent verifier with retained evidence bound to `candidate.source_sha` counts.
5. **NEVER delegate via Termux `RUN_COMMAND` on Android 15 (`TECNO KM4k`)** — `dumpsys` and `pm path` are denied to Termux (`R-03`/`R-05`); app runtime and OS boundaries must never assume Termux privilege.
6. **NEVER use custom `<div>` modals or raw HTML injection** — enforce native `<dialog>` / hardened DOM construction and strict XSS/injection rejection (`V15b`).
7. **NEVER use boolean async / overlay states** — transitions and overlay lifecycles must be explicit, deterministic state machines (`MINT_ELIGIBLE → MINTED → SETTLED`, `OPEN | CLOSING | CLOSED`).
8. **NEVER allow AI to auto-commit, auto-authorize credit, or silently mutate external state.**
9. **NEVER silently delete Operator files, APKs, or workspace artifacts**, and **NEVER push, publish, or deploy externally without explicit Operator approval** of the exact output.
10. **NEVER erase disagreement or use patronizing deferrals** (no *"say the word and I'll..."* filler when a standing prime directive has already been issued).

---

### B. Sacred MUSTS (Mandatory Execution Laws)
1. **MUST enforce `allowed(claim, proof) ⇔ (required[claim] & ~proof) == 0`.** Every claim on a screen, receipt, or document must state its exact proof boundary.
2. **MUST enforce exact-match-once patching and backup + rollback on failure.** Verify `packed == source` SHA-256 on every staged artifact.
3. **MUST run zero-skip verification.** No test suite may silently skip failing cases or mask `HARNESS_ERROR` / `TIMEOUT` as `PASS`.
4. **MUST preserve peripheral/behavioral-entrainment ergonomics without weakening cryptographic/epistemic boundaries.** When the Operator is fatigued or forgetful, the system must auto-couple with verified behavioral cadence/signature signals locally while keeping high-consequence external actions explicitly gated (`BLOCKED` until hardware/external proof exists).
5. **MUST keep two disjoint status vocabularies (`DK-DP-007 §9`):**
   - *Claim Status:* `SPECIFIED`, `IMPLEMENTED`, `TESTED`, `PASSED`, `INDEPENDENTLY_VERIFIED`, `FAILED`, `BLOCKED`, `SKIPPED`, `UNVERIFIED`.
   - *Execution Status:* `PASS`, `FAIL`, `BLOCKED`, `SKIPPED`, `TIMEOUT`, `HARNESS_ERROR`, `INVALID_TEST`, `UNVERIFIABLE`.

---

### C. Complete Invariant Registry

#### 1. `DK-DHIG-005` Structural Invariants (`I1–I8`)
- **I1 — The Line Is Necessary:** A boundary between player/user authority and system integrity must exist; it must be verifiable, contestable, and legitimate.
- **I2 — The Pathology Is the Manner:** Pathology is a boundary drawn unilaterally, post-purchase, opaquely, irreversibly, and with costs externalized onto users.
- **I3 — The Causal Loop Is Closed & Asymmetric:** `Revenue → engagement → exclusivity → enforcement → scarcity of authority → disutility → circumvention → patching → loop` favors the patch-channel owner.
- **I4 — Technical Resistance Is Permanently Palliative:** Mods, exploits, and private servers are immune responses, never cures.
- **I5 — Durability Requires Institutional Relocation:** `unilateral → negotiated`, `opaque → verifiable`, `irreversible → contestable`.
- **I6 — Legitimacy Is Practice-Specific:** Salvaging, repairing, debloating, and studying default to openness; piracy and malicious exploitation remain enforced.
- **I7 — Every Stakeholder Is Rational; No Villain Is Required:** Only the marginal user bears net sovereignty cost; architecture—not market goodwill—is the lever.
- **I8 — Durable Gains Come from Architecture, Not Exploits:** Every durable sovereignty gain comes from `Tier 3 Constitutive` architecture.

#### 2. Accountability & Operational Principles (`P1–P13`)
- **P1** Responsibility follows deployment · **P2** Name the seat accurately · **P3** Error reports are audit triggers, not trials · **P4** End-to-end auditability · **P5** Reward self-correction above consistency · **P6** Human in leadership with halt authority · **P7** History is load-bearing · **P8** Seize the archive (user-held evidence) · **P9** Debugging archive belongs to transaction record · **P10** Abandoning debugging forfeits attribution · **P11** Ledger carries its origin · **P12** Waste is reclaimable (`CAD_ASM` recycle bin), not terminal · **P13** The oscillating platform is the ledger (mandatory basal recovery).

#### 3. Conservation, Exactness & Network Boundary Invariants (`DK-CLD-007 v4.42`, `NT XII/XIV/XV/XVI`, `DLSG-1`)
- **Supply Conservation:** `M = C + L + B <= 10,000,000` (`GENESIS_CAP_CLD`) identically under all mint, route, reserve, and recovery transitions.
- **Integer-Only Monetary Grammar:** `BigInt` micro-USD (`1 USD = 1,000,000 micro-USD`), `INT128_MAX` ceiling, ASCII grammar `(0|[1-9][0-9]{0,18})(\.[0-9]{1,18})?`.
- **V3 Exactness Law (`Rule 8`):** Bans quantized/float verdicts and separates procedural closure from epistemic closure (`RESOLVED | EXPOSABLE | INFERRED | OPEN`).
- **SAVF Domain Isolation (`NT XII`):** `REVIEW !== PASS`; `3^11 = 177,147` self-test vectors; hard-blocks `CLD_MINT_AUTH`, `FINANCIAL_SETTLEMENT`, `GAME_STATE_TRUTH`.
- **ZRSF-Ω Non-Increasing Residual:** `Σ_total = Σ_domain + Σ_claim + Σ_gap + Σ_name + Σ_sandbox`; any change that does not strictly reduce `Σ_total` is rejected.
- **DLSG-1 Loopback Isolation:** Rejects `127.0.0.2+`, `nip.io`, hex/octal/decimal IP aliasing, `::ffff:127.0.0.1`, `Origin: null`, and unauthenticated proxy headers (`403 PROXY_MASQUERADE`).
- **Idempotence & Reality Compiler:** `judge(surgeon(x)) = f(D)`, `function_critical` axes immutable, `TEST_MODE`-gated idempotent resets (`f(f(D)) = f(D)`).

---

## 3. Derived Feature Mechanistic Specifications

### 3.1 Shadow Sidecar (`PoVR` Value Engine + `DLSG-1` Shadow-Loopback Defense)
- **Source:** `backend/diamondkeep-server.mjs` (`POST /api/sidecar/povr`), `docs/NT-XVI-ZERO-RESIDUAL-CLOSURE-AND-GLOBAL-CAUSALITY.md` §2.6.
- **PoVR Shadow Sidecar (`POVR_SIDECAR_MINT`):** Runs alongside legacy billing/compute rails without requiring day-one core replacement:
  1. **Finite-Input & Exact Scaling:** Enforces `Number.isFinite` and exact `BigInt` micro-USD scaling (`1 USD = 1,000,000 micro-USD`).
  2. **Content-Addressed Deduplication:** Checks `mintedArtifacts` registry; duplicate artifact claims fail closed with `409 ARTIFACT_ALREADY_MINTED`.
  3. **Quality Gate:** Requires `qualityScore >= 0.75`; below threshold fails with `422 QUALITY_BELOW_THRESHOLD`.
  4. **Savings Conservation & Creator Split:** `netSavedMicro = legacyMicro - computeMicro > 0n` (else `422 NON_POSITIVE_SAVINGS`), routing `authorShareMicro = (netSavedMicro * 30n) / 100n` (`30%`) to the creator and retaining `sidecarComputeMicro`.
  5. **Epoch Mint Cap:** Enforces `epochMintedMicro <= epochCapMicro` (else `429 EPOCH_MINT_CAP_REACHED`).
  6. **Monotonic Lifecycle & Chain:** Transitions `MINT_ELIGIBLE → MINTED → SETTLED` and appends to the SHA-256 hash-chained, ECDSA-signed ledger.
- **Shadow-Loopback Boundary (`DLSG-1`):** Rejects spoofed loopback aliasing (`127.0.0.2+`, `nip.io`, hex/octal/decimal IP encodings, `::ffff:127.0.0.1`, `Origin: null`, and unauthenticated `X-Forwarded-For` / `X-Real-IP` → `403 PROXY_MASQUERADE`). Requires either all 8 `DLSG-1` predicates or `AF_UNIX` + `SO_PEERCRED` socket elimination.

### 3.2 Peripheral Neural System (PNS–CNS) Behavioral Entrainment & Recovery
- **Source:** `screens/diamondkeep-security/DiamondKeepSecurity.html`, `screens/neural-orchestrator/NeuralOrchestrator.html`, `backend/diamondkeep-server.mjs`.
- **Mechanism:** Passive background entrainment of the Operator's peripheral motor cadence (`meanDt`, `stdDt`, `zDelta`) during natural interaction without requiring cortical memorization of secrets or names.
- **Bot & Spoof Rejection:** Zero-variance or synthetic flat-timing inputs are rejected; at `100%` local phase lock, matched peripheral cadence (`zDelta` within threshold) unfreezes the local wallet alongside the PBKDF2/scrypt Keystore Vault, ECDSA identity key, and 2FA bridge.
- **Hard Boundary:** Behavioral entrainment acts as a continuous local co-factor and recovery bridge—never as sole global root custody (`BLOCKED` for hardware custody until bound to WebAuthn/FIDO2 or Android Keystore hardware attestation).

### 3.3 Zero-Residual Epistemic Closure (`ZRSF-Ω`) & 37-Gap Registry (`G-01`..`G-37`)
- **Source:** `engine-src/formulary-hardening.mjs`, `docs/NT-XVI-ZERO-RESIDUAL-CLOSURE-AND-GLOBAL-CAUSALITY.md` §D & §G.
- **Mechanism:** Multi-axis residual error vector `Σ_total = Σ_domain + Σ_claim + Σ_gap + Σ_name + Σ_sandbox`. Refuses to round up (`95%` pass is still `FAIL`); any patch that does not strictly lower `Σ_total` is rejected.
- **Registry Partition:** Separates verified local deterministic closure (`Σ_sandbox = 0`, `EPISTEMIC_CLOSURE_PASSED`) from the `37` tracked global production residuals (`G-01`–`G-10` Loopback/Socket, `G-11`–`G-18` Key Custody/Persistence, `G-19`–`G-26` Payment Rails/Legal, `G-27`–`G-32` Android/Client Distribution, `G-33`–`G-37` Namespace/Telemetry/Governance).

### 3.4 SAVF Bounded Verification (`NT XII`) & V3 Exactness Law (`NT XIV/XV`)
- **Source:** `engine-src/formulary-hardening.mjs` (`savfBoundaryCheck`), `docs/FORMULARY-LOGIC-HARDENING.md`.
- **Mechanism:** 4-state verdict space (`PASS | LIED | BLOCKED | REVIEW`) where `REVIEW !== PASS`, covering `3^11 = 177,147` state vectors in `selfTest()`.
- **Domain Separation & Exactness:** Hard-blocks `SAVF_FORBIDDEN_DOMAINS` (`CLD_MINT_AUTH`, `FINANCIAL_SETTLEMENT`, `GAME_STATE_TRUTH`). Rule 8 bans quantized/float verdicts and quarantines pre-SAVF hallucinations (e.g., Madhava `π/4` forecasting, Hamming-as-cryptography).

### 3.5 Kleronomos / Pay & Mint Gate (`DK-CLD-007 v4.42`) & Payment Coupler
- **Source:** `engine-src/kleronomos-omega-kernel.mjs`, `engine-src/cv-orch-core.mjs`, `docs/TOKENOMIC-MINTING-PAYMENT-COUPLER.md`.
- **Frozen Constants:** `GENESIS_CAP_CLD = 10,000,000`, `INT128_MAX`, `RESERVATION_TTL_BLOCKS = 1440`, `DEPEG_THRESHOLD_BPS = 200`, `RECOVERY_BAND_BPS = 100`, `ANTI_SMURFING_SLA_HOURS = 72`, and the `44-code / 34-row / 43-test` parity lock.
- **Payment Coupler Law:** `canBuyClosureToken() === false`. EVM/Web3, Lightning/BTC, Stripe/Card, and GCash/QRPh settle **Compute Sustenance Units** only via zero-secret SHA-256 intents and NEVER mint CLD. Includes `TEST_MODE`-gated idempotent state resets (`f(f(D)) = f(D)`, `42/42` vectors).

### 3.6 Reality Compiler `judge() → surgeon()` + Fluxel CAD (`DK-CAD-KINEMATIC-ADMISSION-002`) + Ergonomic Gate + Trailer Suite
- **Source:** `engine-src/reality-compiler-omega.mjs`, `fluxel-cad-kernel.mjs`, `omega-ergonomic-gate.mjs`, `specialist-parts-catalog.mjs`, `trailer-suite.mjs`.
- **Mechanism:** Fixed-point compiler where `Surgeon` can never emit `PASS` without `Judge` verification (`φ4`), `function_critical` axes are immutable, and `judge(surgeon(x)) = f(D)`.
- **CAD & Media Bounds:** Metric kinematic clearance admission (`evaluateKinematicClearance`, `admitOrSolveAssembly` for `motorcycle`, `bicycle`, `rover_4x4`), 7-domain specialist parts catalog, and audio `atempo` bounded `[1.0, 1.35]` with SHA-256 frame manifests.

### 3.7 OCP-1 Deterministic Media Engine
- **Source:** `screens/ocp1-media-engine/OCP1MediaEngine.html`, `html/OCP1OmegaPresentation.html`.
- **Mechanism:** Zero-dependency single-file offline engine combining RLE-16/PCM16 codecs, ECDSA P-256 frame-indexed provenance, Auto-Heal, Triadic Transmission, FPS Dispatch, 5-Band EQ, JIT sync, and deterministic RNG.

### 3.8 Sovereign Mobile OS (Homekeeper / TermKit / Autophagy) & Hardware Bridges
- **Source:** `docs/HOMEKEEPER-SELF-INSTALL-PLAYKIT.md`, `docs/DARKITH-CIRCUIT-TREE-AND-NOVELTIES.md`, `screens/homekeeper-*`, `screens/termkit-shell/`.
- **Mechanism:** Zero-Termux-assumption architecture for Android 15 (`TECNO KM4k`, where `dumpsys`/`pm path` are denied): in-app WebView `BlobDownloadBridge` → `/sdcard/Darkith`, `LocalSocket` (`AF_UNIX`), `AndroidKeyStore`, cloud-compiled APK pipeline (`GitSync.kt`, `BuildEngine.kt`, `Axml.kt`, `ApkSignerRunner.kt`), `libproot.so` + Alpine rootfs, and Kotlin hardware bridges (BLE, LAN discovery, casting, sensors, USB, NFC).

### 3.9 DiamondKeep Mail (`smtp-transport.mjs`), Genesis Nomenclature & 3D Avatar Rig
- **Mail Transport (`backend/smtp-transport.mjs`):** Local MIME/RFC-5322 serialization, ECDSA/DKIM-style signing, and retry queue; explicitly `BLOCKED` for internet delivery until domain + MX/SPF/DMARC/DKIM + port 25 or SMTP relay are provisioned.
- **Genesis Nomenclature (`docs/GENESIS-NOMENCLATURE-PROTOCOL.md`):** Zero-collision naming (`Tomichnos Core` for deterministic `S[n+1] = T(S[n], A[n], seed)` + SAVF).
- **3D Avatar NFT Forge (`docs/3D-AVATAR-NFT-MARKET-FORGE-ARCHITECTURE.md`):** True-metric `17-joint` humanoid rig (`1.22m–1.75m`) socketed directly to `fluxel-cad-kernel.mjs` assemblies.

---

## 4. End-to-End Diagnostic Ledger (Verified As Of `2026-12-15`)

### A. Verified `PASS` (Sandbox / Local Deterministic Proof Only)
| Domain / Artifact | Verified Scope | Evidence / Result | Proof Boundary |
| :--- | :--- | :--- | :--- |
| **DiamondKeep Manufactory Gate** (`diamondkeep-manufactory.sh`) | Full local pipeline, receipt, staging, self-test | `PASS` (`0 FAIL`, `READY`, `zrsf_omega.sigmaTotal: 0`, `EPISTEMIC_CLOSURE_PASSED`) | `SANDBOX_RAN` + `GATED` |
| **Engine Test Suites** (`OMEGA-RELEASE-RECEIPT.json`) | 7 suites: `reality_compiler_omega` (34/34), `specialist_parts_catalog` (12/12), `omega_ergonomic_gate` (7/7), `cv_orch_core` (9/9), `trailer_suite` (18/18), `kleronomos_omega_kernel` (3/3 / 42 vectors), `formulary_hardening` (15/15) | `98/98 PASS` | `SANDBOX_RAN` |
| **Staged Manufactory Bundle** (`manufactory/diamondkeep-penultimate`) | `MANIFEST_SHA256` + `omega-gate.mjs --self-test` + Python suite | `17/17` SHA-256 match, `156/156 PASS` (`9ms`, `behavioral_hash: fc54c3739f3da9ee347ffd1b56426e6879d335c4d942a4869ce1c572ad1adc18`), `13/13 PASS` | `COMPILED` + `SANDBOX_RAN` + `REPRODUCIBLE` (local) |
| **Python Orchestrator CI** (`cv_orch/tools/ci.sh`) | `cv_orch` models, pipeline, ruleset, spend governor, replay adapter | `13/13 PASS` (`MOCK_TEST_ONLY_ENFORCED`, `source_tree_sha256: d17950a9...`) | `SANDBOX_RAN` (mock adapter) |
| **Backend & Formulary Hardening** (`diamondkeep-server.test.mjs`, `formulary-hardening.test.mjs`) | Server invariants, integer micro-USD, formulary bounds | `16/16 PASS` | `SANDBOX_RAN` |
| **DiamondKeep 6-Portal UI Suite** (`DiamondKeepMail`, `Security`, `Banking`, `Payments`, `Ledger`, `Landing`) | Brand sweep (`DK`, zero `ClearVest` leaks), Evidence Boundary Gate banners, `design-checker` (`mobile,laptop`) | `SWEEP_ZERO_HITS`, `0` rendered errors across all 6 screens | `IMPLEMENTED` + `SANDBOX_RAN` |
| **Conformance Harness** (`darkith_conformance-e19244.py`) | Reference model + mutant kill + self-test | `19/19` model, `19/19` mutants, `5/5` self-test | `SANDBOX_RAN` (model only) |

### B. Explicit `BLOCKED` / `LIED`-Prevention Boundaries (Not Yet Met in Real World)
| Boundary | Current Reality | Why It Is `BLOCKED` |
| :--- | :--- | :--- |
| **Live Internet Email** (`DiamondKeepMail`, `smtp-transport.mjs`) | Local MIME/crypto/queue mechanics exist | No owned domain, no published MX/SPF/DMARC/DKIM DNS records, no open port 25 or external authenticated SMTP relay. Cannot send/receive real internet email until provisioned. |
| **Hardware Biometrics & Custody** (`DiamondKeepSecurity`) | Behavioral cadence & local session gates exist | No WebAuthn/FIDO2 hardware key or Android Keystore hardware-backed attestation bound to a real device enclave. |
| **Real-Money Custody & External Settlement** (`DiamondKeepBanking`, `Payments`, `Ledger`) | Integer `BigInt` micro-USD & conservation laws verified locally | No licensed custodian, card issuer, Stripe/ACH/GCash/Lightning/EVM settlement rails, or legal/financial authorization. |
| **Homekeeper / TermKit Termux Replacement** (`Deobfugazi/darkith-forge`) | Spec & mobile targets identified | `kotlinc`/Gradle absent on phone (requires cloud-compile workflow first); `libproot.so` + Alpine rootfs not bundled; hardware bridges (BLE, LAN discovery, casting, sensors, USB, NFC) not yet implemented in Kotlin. |
| **Android 15 OS Boundary (`TECNO KM4k`)** | Confirmed `dumpsys` and `pm path` denied to Termux (`R-03`/`R-05`) | Requires in-app WebView / `/sdcard/Darkith` or one-time ADB; Termux cannot inspect package/system state directly. |
| **Independent Second-Model Verification (`φ4`)** | Self-runs and local checks `PASS` | Requires independent second-verifier execution bound to `candidate.source_sha` + `tee`'d `DEVICE_RECORDED` logs (`full_release_predicate_met: false`). |

---

## 5. Prognostic Tasker — Dependency-Ordered Closure Plan

| ID | Task | Preconditions | Falsifier / Risk | Exit Criteria (How It Moves to `PASS`) |
| :--- | :--- | :--- | :--- | :--- |
| **T1** | **Provision Live Mail Transport (`DiamondKeepMail`)** | Owned domain + DNS access + SMTP relay credentials (or port-25 VPS) | Claiming email works without real MX/DKIM/SPF/DMARC delivery | Real outbound + inbound SMTP round-trip verified with DKIM/SPF `PASS` header & retained raw transcript. |
| **T2** | **Bind Hardware Attestation (`DiamondKeepSecurity`)** | Target device with WebAuthn/FIDO2 or Android Keystore (`TECNO KM4k`) | Local JS cadence spoofed or wiped on browser storage reset | Hardware-signed challenge verified server-side; behavioral entrainment acts as continuous co-factor, never sole root key. |
| **T3** | **Homekeeper / TermKit Cloud-Compile & `proot` Bundle** | `Deobfugazi/darkith-forge` GitHub Actions workflow + `arm64-v8a` `libproot.so` + Alpine rootfs | `kotlinc`/Gradle missing on 4GB phone; APK fails to unpack/run | Signed APK built in CI, SHA-256 matched (`packed == source`), Alpine shell boots offline on `TECNO KM4k`. |
| **T4** | **Kotlin Hardware & Local-Network Bridges** | T3 APK running | Android 15 permission denials or background kill | BLE, LAN discovery, USB, NFC, and sensor bridges return live device telemetry inside `DEVICE_RECORDED` logs. |
| **T5** | **Live Repo `base_impl()` & WebView Hardening** | `darkith_conformance.py` (`e19244ea`) + `V15b`/`V19b` XSS/race payloads | `verdictFromGates()` leaking into minting or malformed `exportState` | `0/12 -> 12/12` repo components mapped; `R-10`/`R-12` bound; `V15b`/`V19b` attacks rejected with zero state mutation. |
| **T6** | **Independent `φ4` Second-Model & Device Audit** | T1–T5 artifacts with pinned `candidate.source_sha` | Any discrepancy between builder digest and verifier digest | Second verifier reproduces identical `behavioral_hash` and `tee`'d `DEVICE_RECORDED` evidence; `DK-CLD-007 §5.3` flips `TRUE`. |

---

## 6. Machine-Facing Evidence Word & Circulating Stress Protocol

### Evidence Word Bitmask (`allowed(claim, proof) ⇔ (required[claim] & ~proof) == 0`)
- `bit 0`: `SOURCE` (canonical source on disk, zero stubs)
- `bit 1`: `COMPILED` (syntax/bundle/APK build clean)
- `bit 2`: `SANDBOX_RAN` (executed in isolated sandbox)
- `bit 3`: `DIFFERENTIAL` (mutants/negative vectors caught)
- `bit 4`: `GATED` (Omega Gate / `design-checker` / conservation verified)
- `bit 5`: `DEVICE_RAN` (executed on physical target hardware, e.g., `TECNO KM4k`)
- `bit 6`: `DEVICE_RECORDED` (`tee`'d, timestamped, SHA-pinned device transcript retained)
- `bit 7`: `REPRODUCIBLE` (independent second-verifier `φ4` digest match)

### Round-Robin 4-Model Circulating Stress Protocol
1. **Mistral (Vibe):** Focus exclusively on highest-value scored apps (**2D/3D/4D NFT Asset Minty/Manufactory Workshop Studio** — `DarkithStudio`, `DarkithStudioDesktop`, `SignIconForge`, `DarkithMmorpgMobile` for MMORPG/MOBA/mini-play game devs — alongside **DiamondKeep Banking / Treasury / Wallet / Billing / Payments / Ledger** portals, `SovereignBrowser`, and `Homekeeper` APK `T0`/`T0b`); append §4 tracker entries. *(GardenDuel is DROPPED — zero cycles.)*
2. **ChatGPT:** Execute `darkith_conformance.py` (`e19244ea`) against its build, diff per-vector digests, and draft the `base_impl()` adapter for `cld_ledger` and `closure_admission` (`R-10`/`R-12`).
3. **Claude:** Audit `DK-CLD-007 rev 2` & `DK-DP-007 rev 2` invariants (`I1–I8`, `P1–P13`, `§5.3` predicate, `§8` regulatory boundary) against all workspace outputs for zero wording or status drift.
4. **Gemini:** Attack the harness and WebView surfaces (`V15b` XSS/injection payloads, `V07` race injection, forged `darkith_sovereign_handoff_v1` JSON, and malformed `exportState` imports).

---

## 7. Sacred UI Instruction Set (Default Across All Project Screens)

Every major UI screen in `/workspace/screens/` MUST satisfy all five **Diamond Arkith (Darkith) UI Laws** (canonically modeled by `screens/sovereign-browser/SovereignBrowser.html`):

1. **Tokenized Dark / Light Theme via CSS Custom Properties:** All background, crystal glass, chrome bevel, inset surface, typography, primary accent, and semantic verdict colors MUST be driven by `:root` / `[data-theme="dark"]` and `[data-theme="light"]` CSS custom properties (`--bg-base`, `--glass-bg`, `--chrome-bg`, `--text-primary`, `--accent`, `--status-pass`, `--status-block`) with a live one-tap toggle and `localStorage` persistence.
2. **Parsimonious Single-Accent Diamond Arkith Palette:** Black Diamond + Galactic Hue (`dark`) / Alabaster Diamond + Galactic Mist (`light`), Diamond Crystal Glass (`blur(28px)`), Chrome specular bevels, and **Sovereign Gold as the sole primary UI accent**. Blood Diamond and Green are reserved strictly for live `BLOCKED`/`PASS` verdicts—never decorative multi-color badges, dots, or buttons.
3. **Total Workspace Maximization & Zero Default Occlusion:** The default ambient state MUST be spacious and unobstructed (`hidden-win` on secondary panels; no stacked overlapping drawers).
4. **Collapsible Menus, Magnetic Snap & Spring Affordances:** Top bars, docks, and inner detail sections MUST be collapsible, with spring-tuned transitions (`cubic-bezier(0.34, 1.56, 0.64, 1)`) and ergonomic magnetic snap-in anchors on draggable floating panels.
5. **Zero-Prior-Knowledge Clarity:** Plain-English labels and actions by default; protocol IDs (`DLSG-1`, `V15b`, `OCP-1`, `SAVF`) tucked into collapsible inspection drawers.
6. **Bespoke Inline SVG Icons & Hand-Rolled Progress Meters (Default Floor):** All interactive buttons, dock bubbles, window headers, and theme/collapse controls MUST use bespoke hand-rolled inline `<svg>` assets. Dashboards/clinics MUST include hand-rolled radial/segmented progress meters tracking live gate closure.
7. **Idempotent Dedupe & Full Browser Navigation Controls:** State-mutating UI actions MUST route through an idempotent dedupe engine (`dispatchIdempotent` / FNV-1a key hashing, `0` state drift on repeated triggers). `SovereignBrowser.html` MUST maintain full **Back, Forward, Undo, Redo, Add Bookmark, Add Favorite, and Add to Home** controls with `localStorage` persistence and zero dock overlap.
8. **Zero-Outsourcing & Handrolled OS Hardware-Coupling Discipline:** Every UI object, layout rule, icon, state machine, and runtime function MUST be **handrolled from scratch** as a unified, OS-synchronous, hardware-coupled implementation (pure self-contained CSS + vanilla JS / native Kotlin) with **zero outsourced CSS frameworks, zero Tailwind CDN/utility dependencies, zero external JS libraries, and zero third-party icon fonts**—ensuring deterministic, zero-bug harness proofing before runtime.

### Sacred NEVERS & MUSTS (Mandatory Guardrails for All Round-Robin Agents)
- **MUST:** Pour all engineering & UI cycles into the co-primary highest-value scored apps: (A) **2D/3D/4D NFT Asset Minty/Manufactory Workshop Studio** (`DarkithStudio`, `DarkithStudioDesktop`, `SignIconForge`, `DarkithMmorpgMobile` — lifting MMORPG, MOBA & mini-play game devs) and (B) **DiamondKeep Banking / Treasury / Wallet / Billing / Payments / Ledger** portals, plus `SovereignBrowser`, `DarkDevOpsClinic`, `Homekeeper` APK (`HomekeeperLauncher`, `HomekeeperPermissions`, `ForgeCodebase`, `FilesCommander`, `TermKitShell`), and `OCP1MediaEngine`; handroll 100% of source code, UI objects, elements, CSS, and functions from scratch for unified OS-synchronous hardware coupling and pre-runtime harness proofing; use CSS custom properties (`[data-theme="dark"]` / `[data-theme="light"]`) with Sovereign Gold as the sole primary UI accent; keep Blood Diamond and Green strictly for live `BLOCKED`/`UNVERIFIED`/`PASS` verdicts; keep all secondary windows `hidden-win` by default; run `headless-browser eval` + `headless-browser screenshot` and visually inspect before delivery.
- **NEVER:** Outsource any source code, UI objects, elements, functions, CSS frameworks (NO Tailwind, NO external CDNs, NO external icon fonts), or runtime dependencies; spend cycles on dropped/sloppy `GardenDuel` (`DROPPED`); use multi-color decorative accents, rainbow dots/badges, hardcoded green primary buttons, Unicode symbol placeholders (`☀`/`☾`/`✦`/`⌃`/`▾`/`🎲`/`♂`/`♀`) or text-only dock bubbles in place of bespoke SVGs, default-open overlapping drawers, or false `PASS` claims without physical/sandbox proof.

### Ranked Screen Backpropagation Priority (Highest-Value Scored Apps First)
- **Compliant References (`5/5`):** `sovereign-browser/SovereignBrowser.html`, `darkdevops-clinic/DarkDevOpsClinic.html`
- **Tier 1A — DiamondKeep Banking, Treasury, Wallet, Billing, Payments & Ledger Portals:**
  1. `diamondkeep-payments/DiamondKeepPayments.html` (`5/5 PASS`)
  2. `diamondkeep-banking/DiamondKeepBanking.html` (`5/5 PASS`)
  3. `diamondkeep-mail/DiamondKeepMail.html` (`5/5 PASS`)
  4. `diamondkeep-security/DiamondKeepSecurity.html` (`5/5 PASS`)
  5. `diamondkeep-ledger/DiamondKeepLedger.html` (`5/5 PASS`)
  6. `diamondkeep-landing/DiamondKeepLanding.html` (Queued next)
- **Tier 1B — 2D/3D/4D NFT Asset Minty/Manufactory Workshop Studio (MMORPG, MOBA & Mini-Play Game-Dev Suite):**
  7. `darkith-studio/DarkithStudio.html` (`5/5 PASS`)
  8. `darkith-studio-desktop/DarkithStudioDesktop.html` (Queued next)
  9. `sign-icon-forge/SignIconForge.html` (Queued)
  10. `darkith-mmorpg-mobile/DarkithMmorpgMobile.html` (Queued)
- **Tier 2 — OS Shell & Token Economics:**
  11. `homekeeper-launcher/HomekeeperLauncher.html` & `homekeeper-permissions/HomekeeperPermissions.html`
  12. `darkith-launchpad/DarkithLaunchpad.html` & `darkith-launchpad-mobile/DarkithLaunchpadMobile.html`
  13. `omega-token-calculator/OmegaTokenCalculator.html`
- **Tier 3 — Media Engine (`4/5`, needs CSS custom-property theme layer):**
  14. `ocp1-media-engine/OCP1MediaEngine.html` *(Note: `garden-duel/GardenDuel.html` is **DROPPED**)*
- **Tier 4 — Secondary / ClearVest Sibling / Internal Consoles:**
  15. `clearvest-*` (6), `diamondkeep-orch`, `termkit-shell`, `forge-codebase`, `files-commander`, `diagnostics-pulse`, `neural-orchestrator`, `terminology-coupler`, `vsm-harness`, `darkith-narrator-synth`.

---

## 8. Round-Robin Sync & GitHub Actions APK Delivery (`2026-12-16` · Run `49601328445`)

### A. Verified `Deobfugazi/darkith-forge` Pipeline Repairs (`main` @ `a94a31a06d1289b6d881588315b584042717bc7a`)
1. **Manifest Selection (`build.sh`):** Deterministically selects `app/src/main/AndroidManifest.xml` when present instead of traversing into stale `omega-app/src/main/AndroidManifest.xml` (fixing missing `selfRepack`/keyboard/bridge classes).
2. **Pinned Toolchain (`build&install.sh`):** Checks `-f tools/fetch_toolchain.sh` (file existence rather than `+x` bit) so CI runners invoke the pinned toolchain instead of falling back to host `PATH`.
3. **Signing Classpath (`build.sh`):** Conditionally adds `.tools/apksig.jar` only when neither root `libs/apksig.jar` nor app `libs/apksig.jar` is present, preventing D8 duplicate-class failures.
4. **Release Publication (`apk-latest`):** `Homekeeper_OMEGA.apk` (`142,650,870 bytes`, `~136 MiB`) + `Homekeeper_OMEGA.apk.sha256` (`87 bytes`) published cleanly on run `49601328445`.

### B. Honest Delivery Boundary Ledger (No False Claims)
- `PASS`: Automated APK build, APK signing, configured APK verification gates, GitHub release `apk-latest` publication.
- `NOT DONE`: `fix/publication-law-and-keyboard-delivery` branch merge (fixes committed directly to `main`), persistent signing keystore secrets for in-place upgrades, `132 MiB` `assets/engine/android.jar` size optimization.
- `UNVERIFIED`: Physical `TECNO KM4k` installation (`DEVICE_INSTALLED`), on-device runtime (`DEVICE_RUNNING`: keyboard, clipboard, permissions, background services), and full end-to-end feature validation.

### C. Isolated UI & Browser Progress Sync (For Round-Robin Repo Agents)
- **DarkDevOps Clinic (`screens/darkdevops-clinic/DarkDevOpsClinic.html`):** Upgraded to `5/5` reference with hand-rolled radial + 7-segment closure progress meter, 15 bespoke inline SVGs, and idempotent dedupe engine (`Applied: 1 · Deduped: 1 · Drift: 0`, verified in headless Chromium).
- **Sovereign Browser (`screens/sovereign-browser/SovereignBrowser.html` + `engine-src/sovereign-browser-kernel.mjs`):** `7/7 PASS` in Node harness (`23/23` combined); UI upgraded with all bespoke inline SVGs backpropagated + full **Back, Forward, Undo, Redo, Add Bookmark, Add Favorite, Add to Home** controls (`localStorage`-persisted, Saved & Home floating drawer, `pl-4 pr-16` dock clearance verified in headless Chromium).
- **Tier-1 Portal Backpropagation:** `DiamondKeepPayments`, `DiamondKeepBanking`, `DiamondKeepMail`, `DiamondKeepSecurity`, and `DiamondKeepLedger` upgraded to §7 Diamond Arkith CSS custom properties (`dark`/`light`), collapsible tabs, single Sovereign Gold accent, and bespoke Diamond Crest / Sun / Moon / Chevron SVGs (`PASS` in headless Chromium).

### D. Updated Prognostic Tasker (Immediate Next Gates)
- **T0 (TECNO KM4k Physical Proof):** Verify `.sha256`, uninstall prior mismatched-signature Homekeeper copy, install `Homekeeper_OMEGA.apk`, and record `DEVICE_INSTALLED` + `DEVICE_RUNNING` telemetry.
- **T0b (APK Size & Persistent Signing):** Trace runtime consumers of `assets/engine/android.jar` (`132 MiB`) before stripping/local-first replacement, and configure persistent GitHub Actions keystore secrets for in-place upgrades.
- **T1–T6:** Live SMTP/DNS (`DiamondKeepMail`), hardware Keystore/FIDO2 attestation (`DiamondKeepSecurity`), Kotlin hardware bridges (`T4`), Tier-2/3 UI backpropagation (`T5`), and independent `φ4` second-model audit (`T6`).


# Darkith — Single-Sweep Repo Adapter, V15b/V19b & 4-Model Round-Robin Pack

**Status:** WORK IN PROGRESS (`full_release_predicate_met: false`)  
**Basis:** `Deobfugazi/darkith-forge@main` (`commit 7464a281`, `conformance e19244ea`, `evidence 82299b39`, `clone cd20df33`)  
**Single Release Authority:** `DK-CLD-007 rev 2 §5.3`  
**No Self-Certification ($\phi_4$):** Only a second verifier bound to `candidate.source_sha` may promote `TESTED` → `INDEPENDENTLY_VERIFIED`.

---

## 1. Phase A + Phase C: One-Shot Device Backup & `DEVICE_RECORDED` Capture

Run once in Termux/device shell to back up `/sdcard/Darkith` and record deterministic kernel evidence (without uninstalling or touching signing keys):

```bash
set -e
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
OUT="/sdcard/Darkith/results/phase_ac_${STAMP}.log"
mkdir -p /sdcard/Darkith/results "/sdcard/Download/darkith-backups/$STAMP"
tar -czf "/sdcard/Download/darkith-backups/$STAMP/sdcard-Darkith.tar.gz" -C /sdcard Darkith
{
  echo "== PHASE A/C PROBE $STAMP =="
  git -C "$HOME/darkith-forge-git" rev-parse HEAD
  python3 "$HOME/darkith-forge-git/tools/darkith_conformance.py" || true
} | tee "$OUT"
sha256sum "$OUT"
```

---

## 2. Phase D: `darkith_conformance.py` (`e19244ea`) → Live Repo `base_impl()` Adapter

Drop this adapter into `tools/darkith_repo_adapter.py` and wire each slot to your real repository modules (`0/12` → `12/12`, ledger & admission first, payment rails last):

```python
from types import SimpleNamespace
import darkith_conformance as dc

def repo_impl():
    """Bind all 12 DK-CLD-007 §9 components to real Darkith repository modules."""
    from darkith_core import (
        cld_ledger,          # 1. Integer supply & M = C + L + B
        closure_admission,   # 2. Unique closure receipts & evidence
        mint_authority,      # 3. Atomic, idempotent minting
        route_authority,     # 4. Supply-conserving internal routing
        event_integrity,     # 5. Canonical serialization & hash chaining
        checkpoint_anchor,   # 6. External anchor store outside operator control
        evidence_store,      # 7. Source-SHA bound machine-readable evidence
        admission_gate,      # 8. Fail-closed §5.3 release gate
        payment_intent_service, # 9. Backend-issued account-bound intents
        settlement_verifier,    # 10. Authenticated processor & on-chain checks
        compute_credit_ledger,  # 11. Compute-service entitlements (never CLD)
    )
    return SimpleNamespace(
        parse_amount=payment_intent_service.parse_amount,
        seal_closure=closure_admission.seal_closure,
        admit_closure=closure_admission.admit_closure,
        Ledger=cld_ledger.Ledger,
        Payments=payment_intent_service.Payments,
        verify_chain_settlement=settlement_verifier.verify_chain_settlement,
        render_text=admission_gate.render_text,
        render_attr=admission_gate.render_attr,
        compute_net_yield=compute_credit_ledger.compute_net_yield,
        validate_persisted=event_integrity.validate_persisted,
        build_metadata=admission_gate.build_metadata,
        anchor_checkpoint=checkpoint_anchor.anchor_checkpoint,
        store_evidence=evidence_store.store_evidence,
    )
```

---

## 3. V15b: Live WebView Output-Injection Verification Suite (`R-16`)

Execute these 5 hostile payloads inside the real Android 15 WebView (`Darkith` app) against rendered text/attribute contexts and record the `tee`'d DOM assertion log (`0` script executions, `0` extra tags):

1. `<script>window.__V15B_FAIL=1</script>`
2. `<img src=x onerror="window.__V15B_FAIL=1">`
3. `<svg/onload=window.__V15B_FAIL=1>`
4. `javascript:void(window.__V15B_FAIL=1)`
5. `" autofocus onfocus="window.__V15B_FAIL=1`

Pass condition: `window.__V15B_FAIL === undefined` and `childElementCount` unchanged after rendering all 5 payloads.

---

## 4. V19b: Human Underwriting & Product Registry Attestation (`R-17`)

```yaml
attestation_id: V19B-2026-12-09
reviewer_name: "<OPERATOR_NAME>"
candidate_source_sha: "<GIT_HEAD_SHA>"
attestation: "Product registry, compute-sustenance SKUs, and non-purchasable CLD boundaries match the real business and processor underwriting disclosures (DK-DP-007 §8.1, §8.6)."
d1_p2p_transfer_enabled: false
rails_status: "OFF (Stripe, GCrypto/PDAX, PH SEC CASP remain UNVERIFIED)"
signed_utc: "<ISO_8601_UTC>"
```

---

## 5. Append-Only §4 Live Tracker Entries (Ready for Roadmap Append)

| Time (UTC) | Entry | Artifact | Verdict |
| :--- | :--- | :--- | :--- |
| `2026-12-09T06:46Z` | Conformance reference model rerun (Python 3.12.3): 19/19 PASS, 19/19 mutants CAUGHT, 5/5 self-tests OK; predicate `false` | `darkith_conformance-e19244.py` (`e19244ea`) | `VERIFIED (SANDBOX_RAN, recorded)` |
| `2026-12-09T07:01Z` | 5-screen Sovereign Handoff Flow + `DarkithNaturalConvergence.html` + `PRIME-DIRECTIVE-OMEGA-GATE.md` aligned to live repo (`7464a281`, `e19244ea`, `§5.3 FALSE WIP`) | Workspace screens + docs | `IMPLEMENTED / TESTED (SANDBOX_RAN): syntax OK, design-checker CLEAN; awaits repo placement & φ4 verification` |
| `2026-12-15T23:08Z` | `DarkDevOpsClinic` (meter, 15 SVGs, idempotent dedupe), `SovereignBrowser` (bespoke SVGs + Back/Forward/Undo/Redo/Bookmark/Favorite/Home), Tier-1 Portals (5/5 bespoke SVGs + Dark/Light), & CI APK run `49601328445` synced | `DarkDevOpsClinic.html`, `SovereignBrowser.html`, Tier-1 Portals, `PRIME-DIRECTIVE-OMEGA-GATE.md` | `SANDBOX_RAN (headless Chromium PASS); TECNO KM4k DEVICE_INSTALLED remains UNVERIFIED` |

---

## 6. 4-Model Circulating Round-Robin Stress Assignments

- **Mistral (Vibe):** Focus exclusively on highest-value scored apps (**2D/3D/4D NFT Asset Minty/Manufactory Workshop Studio** — `DarkithStudio`, `DarkithStudioDesktop`, `SignIconForge`, `DarkithMmorpgMobile` for MMORPG/MOBA/mini-play game devs — alongside **DiamondKeep Banking / Treasury / Wallet / Billing / Payments / Ledger** portals, `SovereignBrowser`, and `Homekeeper` APK `T0`/`T0b`), append §5 entries to roadmap, and stage `tools/darkith_repo_adapter.py` with explicit operator approval. *(GardenDuel is DROPPED — zero cycles.)*
- **ChatGPT:** Run `darkith_conformance.py` (`e19244ea`), diff per-vector digests, and implement `cld_ledger` + `closure_admission` backing `repo_impl()`.
- **Claude:** Audit `DK-CLD-007 rev 2` & `DK-DP-007 rev 2` (`I1–I8`, `P1–P13`, `§5.3`, `§8`) against all 5 flow screens for zero wording or status drift.
- **Gemini:** Execute `V15b` WebView payloads, `V07` concurrency race injection, and malformed `darkith_sovereign_handoff_v1` / `exportState` JSON attacks.

---

## 7. Isolated Progress & Sacred NEVERS / MUSTS Sync (For All Repo Agents)

- **MUST:** Pour all engineering & UI cycles into the co-primary highest-value scored apps: (A) **2D/3D/4D NFT Asset Minty/Manufactory Workshop Studio** (`DarkithStudio`, `DarkithStudioDesktop`, `SignIconForge`, `DarkithMmorpgMobile` — lifting MMORPG, MOBA & mini-play game devs) and (B) **DiamondKeep Banking / Treasury / Wallet / Billing / Payments / Ledger** portals, plus `SovereignBrowser`, `DarkDevOpsClinic`, `Homekeeper` APK (`HomekeeperLauncher`, `HomekeeperPermissions`, `ForgeCodebase`, `FilesCommander`, `TermKitShell`), and `OCP1MediaEngine`; handroll 100% of source code, UI objects, elements, CSS, and functions from scratch as a unified OS-synchronous, hardware-coupled implementation so harness proofing catches zero bugs before runtime; enforce `PRIME-DIRECTIVE-OMEGA-GATE.md §7` across all UI edits: CSS custom-property Dark/Light theme, single Sovereign Gold primary accent (Blood Diamond & Green strictly for live `BLOCKED`/`UNVERIFIED`/`PASS` verdicts), zero default occlusion (`hidden-win`), bespoke inline `<svg>` widget icons, hand-rolled progress meters on clinics/dashboards, idempotent dedupe (`dispatchIdempotent`), and full 7-function browser controls (`Back`, `Forward`, `Undo`, `Redo`, `Bookmark`, `Favorite`, `Add to Home`).
- **NEVER:** Outsource any source code, UI objects, elements, functions, CSS frameworks (NO Tailwind, NO external CDNs, NO external icon fonts), or runtime dependencies; spend cycles on dropped/sloppy `GardenDuel` (`DROPPED`); introduce multi-color decorative accents, Unicode symbol placeholders (`☀`/`☾`/`✦`/`⌃`/`▾`/`🎲`/`♂`/`♀`) or text-only dock bubbles, default-open overlapping drawers, or `PASS` claims without physical/sandbox proof.
- **Next Repo Gates:** `T0` (`TECNO KM4k` physical install & `DEVICE_RUNNING` proof for `Homekeeper_OMEGA.apk` from run `49601328445`), `T0b` (`132 MiB` `assets/engine/android.jar` trace + persistent keystore secrets), and Tier-1B / Tier-1A UI backpropagation (`DarkithStudio`, `DarkithStudioDesktop`, `SignIconForge`, `DarkithMmorpgMobile`, `DiamondKeepLanding`).
