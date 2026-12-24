# HOMEKEEPER OMEGA — ZERO-RESIDUAL ADMISSION BLUEPRINT

Revision 1.2 · 2026-12-22 · Execution-authoritative specification · Additive to Rev 1.0 and Rev 1.1

Status: DESIGN-CLOSED / EXECUTION-READY / SYSTEM-ADMISSION-BLOCKED UNTIL EVIDENCE
Authority: Owner
Supersession: This revision consolidates execution mechanics only. It does not silently amend Rev 1.0 invariant meanings or Rev 1.1 authority boundaries. Where this document conflicts with either, Rev 1.0 controls invariant meaning and Rev 1.1 controls coordination and delegation. The conflict must be recorded; no agent may resolve it by assumption.

## 0. THE ZERO-RESIDUAL CONTRACT

The resolver's deliverable is a corrected, executable candidate whose every applicable requirement has an implementation, an executable acceptance test, an adversarial falsifier, an evidence destination, an accountable contributor, and a named execution venue. The resolver must correct the system, not merely improve its detectors.

“Zero residual” is split into three independently computed quantities:

- ZD — Zero Design Residual: no unresolved requirement, ownership ambiguity, dependency ambiguity, acceptance ambiguity, evidence-schema ambiguity, or venue ambiguity remains inside this blueprint.
- ZS — Zero Source Residual: every applicable source-level requirement is implemented on one exact canonical source revision and passes its required deterministic and adversarial gates.
- ZR — Zero Runtime Residual: every required built artifact and physical/runtime behavior is verified in its required environment, with source-to-artifact-to-device binding.

ZD can be closed by this specification. ZS and ZR cannot be declared closed by prose, model output, a reference model, a CI label, or a proposed patch. They require executed evidence. System admission requires ZD=0, ZS=0, and ZR=0 for the declared release scope. Any SKIP, timeout, unavailable venue, missing receipt, stale evidence, unknown source SHA, or untested mandatory path prevents the corresponding zero claim.

No hidden residual bucket exists. Every item is either (a) a requirement with a closure proof, (b) a named blocked residual with owner, venue, dependency, and falsifier, or (c) formally descoped by the Owner with boundary and consequence. “Not applicable” requires a machine-checkable applicability predicate and an explicit reason. Exit code 3 / SKIP is never PASS.

## 1. AUTHORITY AND NON-DELEGABLE DECISIONS

Owner is the sole authority for canonical admission, amendments to governing invariants, release, signing custody, external disclosure, resource commitments, risk acceptance, and scope descoping. No AI agent, CI workflow, repository maintainer bot, device, or coordinator may exercise those powers by implication.

A01 is the operational coordinator and principal architect. A01 may sequence work, assign contributors, reject incomplete submissions, stop unsafe work, and recommend admission. A01 cannot change the blueprint, waive a gate, accept risk, sign a release, or mark Owner admission complete.

Every task has one accountable agent, one reviewer independent of the implementation, one canonical venue, one evidence venue, and one acceptance owner. The implementer cannot approve its own work. A01 cannot convert an agent's assertion into evidence.

## 2. DISTRIBUTED AI LABOR — A01 THROUGH A08

| Agent | Mandate | Owns | Must not do | Required output |
|---|---|---|---|---|
| A01 — Foreman / Principal Architect | Cross-domain orchestration; dependency graph; task contracts; conflict escalation | Task queue, dependency graph, resolution register, integration order, admission recommendation | Implement and self-approve the same change; override Owner; waive failed gates | Task packet, owner/dependency map, integration decision, exact blocker coordinates |
| A02 — Implementer | Correct source implementation for assigned task | Code, tests, migration, local run logs, source diff | Change governing invariants or claim independent verification | Minimal patch, tests, before/after behavior, changed-file inventory |
| A03 — Adversarial Reviewer | Independent attack and falsification | Mutation set, negative controls, exploit reproductions, review verdict | Repair the implementation during the independent attack pass; accept developer-supplied PASS without replay | Attack report, reproducible failing inputs, proof that bad variants are rejected |
| A04 — Repository / Release Operator | Git integrity, branch/commit discipline, artifact custody, publication mechanics | Branches, commits, tags, artifact manifests, release staging | Expose secrets; sign without Owner authorization; publish unadmitted artifacts | Canonical SHA, clean-tree proof, artifact digests, provenance chain |
| A05 — Deterministic Gate Executor | CI and local deterministic gates; complete status accounting | Gate registry, execution matrix, test logs, machine-readable gate receipt | Treat SKIP as PASS; suppress failing commands; use `|| true` for mandatory gates | Full PASS/FAIL/SKIP/INACTIVE/TIMEOUT inventory and exit decision |
| A06 — Physical Device Executor | Real hardware, install, permission, lifecycle, input, performance, and runtime evidence | Device runbook, device receipts, observations, artifact-to-device binding | Claim device behavior from emulator, JVM, browser, or build-only evidence | Device model/build identity, Android version, APK hash, commands, observations, raw receipt |
| A07 — Knowledge Curator / Evidence Registrar | Canonical documentation, index, manifest, receipt reconciliation, append-only history | Knowledge index, source manifest, evidence register, contradiction register | Rewrite evidence state, erase failed history, promote drafts without admission | Reconciled manifests, immutable evidence links, provenance and change record |
| A08 — Independent Computational Researcher | Formal models, invariant derivation, differential analysis, independent replay tooling | Reference models, property tests, mathematical checks, reproducibility scripts | Represent model conformance as repository or device conformance | Model boundary statement, vectors, independent replay results, limitations |

### 2.1 Agent handoff protocol

Every handoff is a structured record containing: task_id; governing_invariant_ids; parent_task_ids; exact input revision; assigned agent; independent reviewer; venue; source paths; expected outputs; acceptance predicate; adversarial vectors; evidence paths; resource ceiling; deadline or cycle boundary; failure policy; and status.

Allowed task states: PROPOSED → ASSIGNED → IMPLEMENTED → REVIEWED → GATED → REPRODUCED → DEVICE_EXECUTED (when required) → ADMISSION_RECOMMENDED → OWNER_ADMITTED. Terminal alternatives: BLOCKED, REJECTED, QUARANTINED, SUPERSEDED, DESCOPED_BY_OWNER. State transitions require their own evidence. No agent may jump directly from IMPLEMENTED to ADMITTED.

## 3. EXECUTION VENUES — V01 THROUGH V08

| Venue | Canonical purpose | Runs here | Cannot prove by itself |
|---|---|---|---|
| V01 — Owner physical device: TECNO KM4k, Android 15 | Device truth; install, launch, input, permissions, lifecycle, storage, performance, hardware-specific behavior | A06 runbooks; signed/unsigned candidate install only under Owner policy; keyboard and Homekeeper runtime checks | Other device families, desktop compatibility, independent source review |
| V02 — Canonical GitHub repository: `Deobfugazi/darkith-forge` | Source authority, history, branches, PRs, tags, canonical commit SHA | A02 changes; A03 review; A04 Git operations; A07 docs; protected CI | Device runtime, hosted environment equivalence, proof of untested paths |
| V03 — GitHub Codespaces / reproducible development workspace | Clean checkout, controlled toolchain, builds, tests, patch rehearsal | A02/A03/A05/A08; deterministic scripts; reproducible local environment | V01 device behavior; hosted CI identity unless same workflow evidence is used |
| V04 — GitHub Actions | Required repository gates, matrix builds, retained workflow artifacts | A05; branch protection; immutable run logs; artifact upload | A06 device truth; tests omitted from workflow; steps masked with `continue-on-error` |
| V05 — Cloudflare / public web edge | Public docs/site delivery, endpoint and deployment checks | Public documentation build and smoke tests; cache/deployment validation | Private repo correctness, Android APK behavior, unexposed backend state |
| V06 — Local-first storage on device/workstation | SQLite, JSON, Markdown, Git-backed local evidence, offline operation | A06/A07; offline persistence and recovery; local receipts | External independent anchoring unless an external anchor is explicitly supplied |
| V07 — Isolated research compute | Heavy property testing, fuzzing, concurrency/race analysis, formal/reference models | A03/A08; repeatable attack corpus; bounded compute tasks | Production implementation correctness unless bound to exact source and adapter |
| V08 — Distribution / recipient environment | Release artifact verification and recipient-side install/update | A04/A06; package/signature/hash checks; update path | Claims beyond the tested recipient/device matrix |

Venue rules: a task may use multiple venues, but exactly one venue is its canonical execution venue. Evidence records list every venue actually used. No cloud venue is mandatory for core operation. If V04/V05/V07 is unavailable, the task remains blocked or uses an Owner-approved offline equivalent with equivalent evidence; it does not silently pass. No paid API, subscription, hosted VM, GPU, proprietary runtime, or third-party database is a mandatory dependency of the core system.

## 4. CANONICAL EXECUTION GRAPH

Owner → V02 canonical source + governing blueprint → A01 task decomposition → task queue → A02 implementation → A03 independent adversarial review → A05 deterministic gates at V03/V04 → A04 canonical commit and artifact provenance → A08 independent replay where required → A06 physical-device execution at V01 → A07 evidence/index reconciliation at V02/V06 → A01 admission recommendation → Owner admission.

Required dependency edges:

G0. Authority and source revision are fixed before work begins.
G1. Every invariant maps to source paths, tests, and evidence before implementation is accepted.
G2. Implementation and its tests are committed as one reviewable unit; generated outputs are regenerated from canonical sources, not hand-edited to fake consistency.
G3. Adversarial review uses the candidate commit, not an earlier worktree.
G4. CI executes the candidate commit and reports every mandatory gate.
G5. Build artifacts identify the exact source commit and build environment.
G6. Device tests install the exact artifact whose digest is recorded.
G7. Evidence reconciliation happens after all required executions; it may not mutate the tested source revision without restarting the chain.
G8. Owner admission references the exact source SHA, artifact hashes, and evidence bundle.

Any source change after G4 invalidates downstream G4–G8 evidence unless the changed paths are formally proven irrelevant by a deterministic dependency analysis and A03 approves the exclusion. Default rule: rerun.

## 5. RESOLUTION REGISTER — REQUIRED SCHEMA

One row per invariant, not one row per file. Required fields:

`invariant_id, governing_revision, source_clause, applicability_predicate, source_paths, implementation_symbol, dependency_ids, owner_agent, independent_reviewer, canonical_venue, evidence_venue, acceptance_test_ids, adversarial_test_ids, expected_result, actual_result, source_sha, artifact_sha256, evidence_refs, execution_status, claim_status, falsifier, residual_coordinate, disposition, owner_decision_ref`.

Claim status and execution status are separate vocabularies.

Claim status: SPECIFIED, IMPLEMENTED, TESTED, PASSED, INDEPENDENTLY_VERIFIED, FAILED, BLOCKED, SKIPPED, UNVERIFIED, DESCOPED, SUPERSEDED.
Execution status: PASS, FAIL, SKIP, INACTIVE, TIMEOUT, NOT_RUN, ERROR.

A row may say `claim_status=IMPLEMENTED` and `execution_status=NOT_RUN`; it may not say PASSED. A test result without a source SHA is not admissible evidence. A source SHA without an artifact SHA does not prove the delivered binary. A binary hash without a device receipt does not prove device behavior.

## 6. ABSOLUTION — CORRECTED EXECUTION CONTRACT

### 6.1 Purpose and boundary

Absolution is a source-output reconciliation and fixed-point admission mechanism. It determines whether declared producers have produced their owned outputs deterministically, whether those outputs are carried by the canonical Git revision, whether producer ownership is respected, and whether the evidence is complete. It is not a generic “clean” label and cannot absolve a producer merely because a detector returned no residue.

### 6.2 Canonical producer registry

The registry is the single source of truth. Each producer record must contain:

- stable producer_id and version;
- executable command as an argument vector (never shell-concatenated user input);
- applicability predicate and proof of applicability;
- declared owned output paths (exact paths or constrained globs);
- declared read inputs and generated dependencies;
- deterministic environment contract;
- accepted exit-code map, where exit 0 is success, exit 3 is SKIP only when applicability is false and the reason is recorded, and all other nonzero codes fail;
- output normalization policy, if any;
- fixed-point policy and maximum pass count;
- producer-specific tests and negative controls.

No producer may write outside its declared ownership. Shared outputs require an explicit ownership arbitration rule and deterministic serialization. Registry duplicates, overlapping ownership without arbitration, undeclared outputs, missing executables, or empty test sets fail registry validation before producers run.

### 6.3 Coordinator: no ignored operations

The coordinator executes each required operation as a typed step and retains: command, start/end time, exit code, stdout/stderr digest and raw log, timeout state, changed paths, before/after hashes, and dependency result.

A failed, skipped, timed-out, or missing mandatory step is a failed cycle. The coordinator must not discard return codes or output. It must not continue into receipt emission as though the cycle succeeded. It may run independent diagnostic steps after a failure, but those steps cannot change the final failure verdict.

`heal_once()` contract: return a structured result containing every step; `ok` is true only when all required steps pass; no exception or subprocess status may be swallowed. The caller must inspect the result and propagate failure to the top-level exit status.

### 6.4 Correct generation order

The dependency graph, not a hand-maintained list, determines execution order. For the known knowledge-index chain:

1. ingest and normalize approved source events;
2. propagate canonical source changes;
3. regenerate `docs/INDEX.md` and `docs/kb_manifest.json` from the canonical tracked-file set;
4. reconcile the generated manifest against disk and declared counts;
5. run all dependent consumers;
6. run Autophagy completeness and residue examination;
7. run Absolution twice or to a proven fixed point;
8. emit the source-bound receipt only after all required steps pass.

This order corrects the known inversion in which `kb_reconcile --write` may precede `kb_index --write`, causing a generated manifest to be stale immediately after reconciliation. Before implementation, A02 must verify the live dependency graph and enumerate all producers that mutate manifest inputs; the sequence above is mandatory unless a machine-checked dependency graph proves an equivalent topological order.

### 6.5 Fixed-point and Git-carriage predicate

For each producer P and owned output set O(P):

- Capture canonical source SHA and clean/dirty baseline.
- Execute P in an isolated worktree or bounded scratch area.
- Capture output bytes and hashes for every owned path; detect deletions, additions, symlinks, path traversal, and writes outside O(P).
- Execute P again with identical declared inputs and environment.
- Require byte-identical output tree and no second-pass mutation. If the producer is intentionally nondeterministic, it is not eligible for Absolution until its nondeterminism is removed or a formally specified canonicalization makes outputs deterministic.
- Require every owned output to be present in the candidate commit and byte-identical to the committed blob (`git show <candidate_sha>:<path>`), unless the output is explicitly classified as ephemeral and excluded by a governing invariant. Ephemeral outputs cannot satisfy a required carried-output obligation.
- Require no foreign writes and no unowned path mutation.

Verdicts:
`ABSOLVED` = applicable producer, successful execution, fixed point, ownership clean, Git-carried bytes match.
`CARRIAGE_REQUIRED` = fixed point and ownership clean, but committed output absent or differs.
`UNSTABLE` = repeated execution changes output.
`OWNERSHIP_VIOLATION` = producer writes outside ownership or overlaps without arbitration.
`PRODUCER_FAILED` = nonzero failure, timeout, missing command, or malformed output.
`SKIPPED_NOT_APPLICABLE` = applicability predicate is false and independently checked; excluded from absolved numerator and reported separately.
`INDETERMINATE` = examination incomplete or evidence missing; never maps to CLEAN or ABSOLVED.

### 6.6 Autophagy completeness rule

Autophagy must report both examination coverage and residue. CLEAN is permitted only if every mandatory probe executed, every probe returned a complete result, all required classes were examined, no timeout occurred, no required probe was skipped, and residue count is zero. `exit 3`, missing logs, missing classes, unavailable probes, parse errors, and partial traversal produce INDETERMINATE or BLOCKED, never CLEAN.

The tuple is `(coverage_complete, residue_count, skipped_count, timeout_count, error_count)`. CLEAN predicate:
`coverage_complete == true AND residue_count == 0 AND skipped_count == 0 AND timeout_count == 0 AND error_count == 0`.

A zero residue count with incomplete coverage is INDETERMINATE. A corrected detector is not a corrected system. Autophagy must independently test its own completeness detector with deliberately omitted probe classes, exit-3 probes, timeouts, corrupt receipts, and synthetic residue.

### 6.7 Absolution receipt

Receipt schema versioned and canonical JSON. Required fields:
`schema, run_id, timestamp_utc, repository, branch, source_sha, dirty_tree, toolchain, environment, registry_sha256, coordinator_sha256, autophagy_sha256, producer_records[], step_records[], owned_output_hashes[], fixed_point_results[], git_carriage_results[], ownership_violations[], probe_coverage, skipped[], timed_out[], failures[], raw_log_digests[], harness_sha256, adversarial_suite_sha256, final_verdict, exit_code`.

Receipt must be generated from actual execution data. It is immutable after creation; any correction creates a new receipt referencing the superseded one. A receipt is invalid if the source tree changes after the recorded source SHA, any required raw log is missing, a producer is omitted, or a PASS verdict conflicts with a failed/skipped mandatory step.

### 6.8 Absolution mandatory adversarial vectors

A-ABS-01: Producer exits nonzero; coordinator returns failure and records exact step.
A-ABS-02: Producer exits 3 while marked applicable; cycle is INDETERMINATE/FAIL, not PASS.
A-ABS-03: Producer exits 3 with applicability false; result is SKIPPED_NOT_APPLICABLE and never increments absolved count.
A-ABS-04: Producer writes outside owned paths; OWNERSHIP_VIOLATION.
A-ABS-05: Producer rewrites different bytes on second run; UNSTABLE.
A-ABS-06: Output fixed point but absent from candidate Git tree; CARRIAGE_REQUIRED.
A-ABS-07: Output committed but differs from generated bytes; CARRIAGE_REQUIRED/FAIL.
A-ABS-08: Autophagy returns zero residue with one skipped mandatory probe; INDETERMINATE.
A-ABS-09: Autophagy omits a mandatory class; INDETERMINATE.
A-ABS-10: Receipt claims PASS while one step is failed/skipped/timed out; receipt verifier rejects.
A-ABS-11: Registry has duplicate producer IDs or overlapping ownership; registry validation rejects.
A-ABS-12: Source SHA changes after run; receipt verification rejects stale binding.
A-ABS-13: Log truncation or missing stderr digest; receipt verification rejects.
A-ABS-14: Negative control with all valid producers and committed deterministic outputs; only then may producer-level ABSOLVED be returned.

### 6.9 Current known failure coordinates to carry forward

These are prior observations from an uploaded repository snapshot, not claims about current live main. They remain mandatory re-checks:
- `tools/absolution_phase.py`: `heal_once()` discarded ingest/repair exit codes and output.
- `tools/absolution_phase.py`: `residue()` mapped Autophagy exit 3 with residue 0 to clean.
- INGEST order placed `kb_reconcile --write` before `kb_index --write`; generated manifest could become stale after reconciliation.
- `tools/absolution.py`: producer registry included `kb_reconcile`, `kb_index`, and `chat_gatekeeper`; chat gatekeeper exit 3 was allowed. Applicability and whether a SKIP is compatible with the required Absolution profile must be explicitly specified.
- Snapshot run: `kb_reconcile` reported 85/88 matched and three drifted entries; `kb_index --write` could not run in an extracted archive without `.git`. This archive limitation is not evidence of a live repository defect.

A02 must re-evaluate each coordinate against the exact live candidate SHA. If already fixed, record source and test evidence and close it; do not reapply stale fixes.

## 7. DK-SIC-001 — KEYBOARD SINGULAR INVARIANT ADMISSION

The keyboard is one native IME integrated into the existing Homekeeper/Darkith input method. No second competing IME is introduced. The invariant is behavior, not merely the presence of Kotlin source or a green JVM test.

Required source-level mapping:
- Key layout model and geometry → canonical key-layout source; deterministic layout tests.
- Number-row and `?123` page transitions → state machine; exhaustive page/key mapping tests.
- Key dispatch → Android input connection path; event-level tests and physical typing.
- Preferences → typed persistence with defaults, migration, validation, and corruption recovery.
- Settings UI → every exposed setting changes the active keyboard behavior and survives restart.
- Long-press symbols and alternate keys → deterministic mapping, accessibility labels, cancellation behavior.
- Clipboard/pinned behavior → explicit retention limits, privacy boundary, clear semantics, and no hidden unbounded retention.

Mandatory keyboard vectors:
K-01 letters type expected characters in all supported layouts.
K-02 number row types every digit correctly.
K-03 `?123` page 1 and page 2 transitions are reversible and every key maps correctly.
K-04 shift/caps state transitions and one-shot reset behave correctly.
K-05 backspace repeat, cursor interaction, and deletion boundaries behave correctly.
K-06 enter/action key reflects editor action and does not silently insert an unintended newline.
K-07 space and punctuation dispatch correctly.
K-08 long-press symbols match the declared mapping and cancel safely.
K-09 preference toggles and key-height changes persist across process death/restart.
K-10 malformed or unavailable preferences recover to safe defaults without crash.
K-11 clipboard permission/retention and clear actions match visible UI language.
K-12 accessibility labels and touch targets remain usable at supported display sizes.
K-13 keyboard switcher, lifecycle, orientation, and editor changes do not strand state.
K-14 no network permission or external service is required for core typing unless explicitly justified by an Owner-approved invariant amendment.

A06 must install the exact APK hash built from the admitted candidate SHA on V01 and record the device's Android build, package/version, IME selection, test inputs, observed outputs, failures, and raw receipt. JVM, emulator, screenshots, or source inspection cannot satisfy DEVICE_EXECUTED.

## 8. DETERMINISTIC GATE AND RECEIPT CONTRACT

Every gate is registered with stable ID, command, working directory, prerequisites, timeout, applicability, expected exit semantics, required evidence, and failure owner. The runner captures exact command, environment, stdout, stderr, exit code, duration, and artifact digests.

Mandatory gate outcomes: PASS, FAIL, SKIP, INACTIVE, TIMEOUT, ERROR. Only PASS satisfies a mandatory gate. SKIP is accepted only when the gate is formally optional or its applicability predicate is false; the reason and evidence are retained. INACTIVE is not a PASS. A timeout is not a pass. A missing gate is a registry failure.

The top-level CI exit code is nonzero if any mandatory gate is not PASS. No `|| true`, `continue-on-error`, broad exception swallowing, or final summary that checks only FAILED while ignoring SKIPPED is permitted for mandatory gates. Optional diagnostic commands may be non-blocking but must be labelled OPTIONAL and cannot contribute to closure.

Negative-control requirement: every critical gate must be shown to fail when its protected invariant is deliberately broken. The test suite must include at least one known-bad fixture per gate family. A gate that has never demonstrated rejection is UNVALIDATED, even if it prints PASS on the current source.

## 9. EVIDENCE BINDING AND REPRODUCIBILITY

Evidence chain:
`blueprint_revision → task_id → source_sha → toolchain/environment → test/harness_sha → raw_logs → artifact_sha256 → device_receipt (when required) → independent_replay → Owner_decision`.

Every evidence record is immutable and content-addressed. Corrections append a new record; they do not overwrite history. A summary can point to evidence but cannot replace it. Hashes establish byte identity, not truth; independent execution establishes reproducibility, not correctness outside tested scope.

Required evidence bundle per candidate:
1. canonical repository URL, branch, commit SHA, and clean-tree status;
2. complete diff and changed-file inventory;
3. toolchain versions and environment facts;
4. gate registry digest and complete gate inventory;
5. all raw logs, including stderr and exit codes;
6. adversarial harness source digest, vector inventory, and mutant outcomes;
7. build artifact digest and signing identity metadata without exposing private keys;
8. device receipt for each device-required invariant;
9. independent replay record against the same source SHA;
10. resolution register and contradiction/descoping records;
11. final verdict computed from machine-readable evidence, not manually typed.

## 10. RESOURCE AND SECURITY INVARIANTS

Core development, verification, local execution, and evidence inspection must remain possible without mandatory paid services, subscriptions, hosted virtual machines, external GPUs, paid model APIs, proprietary runtimes, or third-party databases. AI agents are optional labor accelerators; the repository and local toolchain remain authoritative and usable without them.

Secrets never enter source, logs, public receipts, model prompts, or evidence bundles. Signing keys remain under Owner-controlled custody and least privilege. A build that falls back to a different signing identity must be labelled accordingly and cannot be treated as an update-compatible release without explicit signer continuity proof. Private knowledge is not exported to public venues without explicit Owner authorization.

## 11. TASK GRAPH AND ASSIGNMENT ORDER

The following order is binding; parallelism is permitted only across independent tasks with declared non-overlapping ownership.

T00 — Freeze authority and candidate revision. A01 + A04. Venue V02. Output: source SHA, branch, clean-tree proof, blueprint digest. Block all implementation if source identity is ambiguous.

T01 — Inventory governing invariants and map them to source/tests/evidence. A01 + A07; A03 samples the mapping. Venues V02/V06. Output: complete resolution register with applicability predicates.

T02 — Revalidate Absolution and Autophagy defects against live source. A02 inspects; A03 independently reproduces; A05 runs current tests. Venues V02/V03/V04. Output: exact failure coordinates or evidence-backed closure of each known coordinate.

T03 — Correct producer registry, ownership, dependency ordering, coordinator failure propagation, fixed-point and Git-carriage logic. A02. Venue V03, commit to V02. Output: patch + focused tests.

T04 — Correct Autophagy completeness semantics and source-bound receipt verifier. A02 + A08. Venues V03/V07. Output: implementation + schema + reference/property tests.

T05 — Attack Absolution and Autophagy with A-ABS-01..14. A03 owns attack; A08 supplies independent model; A02 does not self-certify. Venues V03/V07. Output: all negative controls rejected, positive controls accepted, raw logs retained.

T06 — DK-SIC-001 source mapping and keyboard regression suite. A02. Venue V03/V02. Output: implementation and all K-01..K-14 deterministic tests.

T07 — Keyboard physical execution. A06. Venue V01. Output: exact APK digest and device receipt. No emulator substitution.

T08 — Full candidate CI and build. A05 + A04. Venue V04, reproducible mirror V03. Output: all mandatory gates PASS; artifact hash; provenance.

T09 — Independent replay and evidence reconciliation. A03/A08 replay; A07 reconciles; A01 computes recommendation. Venues V02/V03/V06/V07. Output: complete evidence bundle and zero-residual calculation.

T10 — Owner admission. Owner only. Venue V02, with evidence retained in V06. Output: signed/recorded admission decision bound to exact source and artifact hashes.

## 12. ACCEPTANCE PREDICATE — NO DISCRETIONARY GREEN

A candidate is ADMISSION-READY only if all conditions hold:

P01. Governing blueprint revision and source revision are explicit.
P02. Every applicable invariant has one resolution-register row and no unresolved applicability ambiguity.
P03. Every required source correction is implemented; no detector-only substitution is counted.
P04. All required producer ownership and dependency edges validate.
P05. All required producers reach fixed point and Git-carried output equality.
P06. Coordinator records and propagates every failure.
P07. Autophagy examination is complete; zero residue; zero skipped mandatory probes; zero timeouts; zero errors.
P08. All mandatory deterministic gates PASS.
P09. All mandatory adversarial vectors and negative controls execute and reject deliberately broken variants.
P10. Independent replay succeeds against the exact candidate SHA.
P11. Build artifact digest is bound to the exact source SHA and toolchain.
P12. Every required device test passes on the named physical device with exact artifact hash.
P13. Evidence bundle is complete, immutable, and independently verifiable.
P14. No secret exposure, unauthorized signing, or unapproved external disclosure occurred.
P15. Owner explicitly admits the exact candidate.

`ADMISSION_READY = AND(P01..P14)`.
`ADMITTED = ADMISSION_READY AND OWNER_DECISION(P15)`.

A zero in the residual register is computed only when every applicable predicate is supported by evidence. Unknown is not zero. Empty test inventory is not zero. A gate that never ran is not zero. A test that passed on a reference model is not repository proof. A successful build is not device proof.

## 13. RESIDUAL ACCOUNTING

Residual classes:
- R-DESIGN: requirement, authority, dependency, acceptance, or venue ambiguity.
- R-SOURCE: missing or incorrect source implementation, registry, test, or gate.
- R-REPRO: incomplete independent replay, missing logs, unbound source or artifact.
- R-DEVICE: missing or failed physical-device evidence.
- R-SECURITY: secret, signer, privilege, or provenance violation.
- R-RESOURCE: mandatory dependence on an unavailable or prohibited external resource.
- R-KNOWLEDGE: stale index, manifest drift, contradictory records, or missing evidence registration.

Every residual record has: residual_id, class, invariant_id, exact failure coordinate, impact, source SHA, assigned agent, venue, dependency, correction, acceptance test, falsifier, evidence path, and state.

Residual closure requires a passing test and evidence reference. “Fixed in code” is IMPLEMENTED, not CLOSED. “Test passed locally” is TESTED, not INDEPENDENTLY_VERIFIED. “CI green” is insufficient if mandatory gates were skipped. “Installed” is insufficient if the required behavior was not exercised.

## 14. CURRENT ADMISSION STATE AT REVISION 1.2

Blueprint design state: ZERO DESIGN RESIDUAL CLAIMED for the execution contract defined in this document. The contract supplies authority boundaries, agent labor, venues, execution graph, Absolution semantics, keyboard vectors, evidence schema, task order, and deterministic admission predicate.

Repository/source state: NOT CERTIFIED ZERO. The live canonical source must be frozen and the T00–T06 tasks executed. Prior observations from an uploaded November snapshot are not live-main proof.

CI/build state: NOT CERTIFIED ZERO. A complete mandatory gate inventory and source-bound build evidence are required.

Physical-device state: NOT CERTIFIED ZERO. A06 must execute the required keyboard and Homekeeper tests on the TECNO KM4k using the exact candidate APK hash.

Independent replay: NOT CERTIFIED ZERO until A03/A08 replay the candidate SHA and retain results.

Owner admission: NOT GRANTED by this document. This document is an execution-authoritative blueprint and does not self-admit the system.

The first executable milestone is T00–T05: freeze the live main SHA, revalidate known Absolution coordinates, implement the coordinator/Autophagy/receipt corrections, then run the full adversarial suite. No unrelated feature work may preempt these tasks unless Owner changes priority.

## 15. FINAL OPERATING RULE

The blueprint governs the work. The repository contains the implementation. The gates test the implementation. The adversary tests the gates. The device establishes device facts. The evidence bundle binds the claims. The Owner admits the result.

No agent may replace one layer with another. No missing evidence becomes a favorable assumption. No unresolved mandatory residual is renamed “complete.”

ZERO means every applicable requirement has passed its required proof on the exact candidate revision. Anything less is a precisely located residual, not a victory label.
