# Omega Blueprint Roadmap

**Canonical standard:** `DK-SG-4.41 / DK-OMEGA-ENDPOINT-FINAL`
**Blueprint revision:** `v4.41-FINAL / Rev 1.4`
**Baseline source SHA:** `d87e25393c07d445c0925886a39507c365d4c523`
**Machine-readable form:** [`OMEGA-BLUEPRINT-ROADMAP.json`](OMEGA-BLUEPRINT-ROADMAP.json)
**Roadmap gate:** [`tools/omega_roadmap_gate.py`](../tools/omega_roadmap_gate.py)
**SAVF spine (NEVER #35 / MUST #54 / FM-13):** [`savf.py`](../savf.py) · [`savf.html`](../savf.html) · [`tools/absolution_admission.py`](../tools/absolution_admission.py) · [`proof/session_omega_claims.json`](../proof/session_omega_claims.json) · [`docs/DARKITH-OMEGA-INVARIANT-ARTIFACT.md`](DARKITH-OMEGA-INVARIANT-ARTIFACT.md) (`INV-01`–`INV-08`)

## 1. Admission verdict

| Dimension | Current state | Meaning |
|---|---|---|
| ZD design | `CLOSED` | The Rev 1.2 execution contract is internally specified. |
| ZS source | `NOT_CERTIFIED` | The live source and mandatory gates need a clean, exact-candidate pass. |
| ZR runtime | `NOT_CERTIFIED` | The TECNO KM4k and exact-APK runtime proofs are absent. |
| P01-P14 | `NOT_READY` | The acceptance inventory is not currently supported by P03-P14 evidence. |
| P15 | `NOT_RUN` | The Owner has not admitted an exact candidate. |

This roadmap does not promote sandbox, reference-model, compile-only, or
local-APK evidence into repository, independent, or physical-device proof.

## 2. Execution order

| Phase | Work | Accountable agent | Independent reviewer | Canonical venue | Current state |
|---|---|---|---|---|---|
| T00 | Freeze authority and candidate source | A01/A04 | A03 | V02 | `BLOCKED` until the baseline tree is clean and the candidate SHA is frozen |
| T01 | Build the invariant resolution register | A01/A07 | A03 | V02/V06 | `NOT_RUN` |
| T02 | Revalidate live Absolution and Autophagy coordinates | A02/A05 | A03 | V02/V03/V04 | `FAIL` — live residue and CI evidence remain |
| T03 | Repair registry, ownership, ordering, fixed point, and Git carriage | A02 | A03 | V03/V02 | `NOT_RUN` |
| T04 | Repair completeness semantics and source-bound receipts | A02/A08 | A03 | V03/V07 | `NOT_RUN` |
| T05 | Attack Absolution and Autophagy with A-ABS-01..14 | A03/A08 | A08 replay independent of A02 | V03/V07 | `NOT_RUN` |
| T06 | Complete DK-SIC-001 source and K-01..K-14 deterministic suite | A02 | A03 | V03/V02 | `NOT_RUN` |
| T07 | Execute keyboard and Homekeeper behavior on the physical device | A06 | A03/A07 | V01/V06 | `NOT_RUN` |
| T08 | Build exact candidate and run mandatory CI | A04/A05 | A03 | V04/V03 | `FAIL` — required CI is not fully green |
| T09 | Independent replay and evidence reconciliation | A03/A08/A07 | A01 reconciles | V02/V03/V06/V07 | `NOT_RUN` |
| T10 | Admit the exact source and artifact | Owner | N/A | V02/V06 | `NOT_RUN` |

T00 is the entry gate. T02 is already supported by a failing live run, but that
run does not close T02. T03-T07 remain blocked until their predecessors are
implemented and reviewed. T08-T10 cannot succeed from reference or sandbox
evidence alone.

## 3. Work streams

### A. Absolution and verification

- anchor every gate, harness, invariant, and honest contradiction onto the **SAVF spine** (`savf.py ledger --run` via `tools/absolution_admission.py` and `proof/session_omega_claims.json` + `proof/session_omega_reconciliation.json`) — zero standalone grading silos (`NEVER #35 / MUST #54 / FM-13`);
- keep `docs/DARKITH-OMEGA-INVARIANT-ARTIFACT.md` (`INV-01`–`INV-08`, fixed count) carried verbatim and `DARKITH.md` policy block synced via `python3 tools/policy_block.py --write`;
- repair the live pulse and generated-doc residue classes;
- remove stale or missing evidence from the Absolution receipt chain;
- prove producer fixed point and Git carriage on a clean exact candidate;
- run complete Autophagy coverage with zero residue and mandatory probes;
- execute A-ABS-01..14 with positive, negative, and mutant controls.

### B. Bridge and runtime certification

- retain the unified 111-method bridge map as the source-derived leaf set;
- use real Android bridges only under named isolation and safety adapters;
- prove read-only, sandbox, refusal, permission, and mutation behavior
  separately;
- do not label a missing or mocked device action `LIVE`;
- bind every bridge receipt to `BRIDGE_ROOT`, source SHA, APK SHA, and physical
  device identity.

### C. Homekeeper and Omega artifact

- close the exact-APK build and asset-parity chain;
- close signing-custody and release provenance;
- verify native sync, streaming terminal, and local/Alpine runtime claims
  through real source and device gates;
- keep L0-L4 backup, encryption, scatter, and recovery evidence separate
  from the Android UI evidence.

### D. Knowledge and publication

- make this roadmap the only human roadmap for the endpoint;
- keep `DARKITH.md` authoritative for governing laws;
- keep `TASKS.md` authoritative for executable live tasks;
- reconcile the knowledge index and immutable evidence records after source
  changes;
- publish only a candidate whose exact source, artifact, replay, and device
  evidence are attached.

## 4. Dependency graph

```text
T00 -> T01 -> T02 -> T03 -> T04 -> T05 -> T06
                                            \
                                             -> T07 -> T08 -> T09 -> T10
T08 can run only after T05/T06 source closure is committed.
P15 can run only after P01-P14 are evidenced.
```

Independent work is allowed only when ownership does not overlap and source
identity, evidence ownership, and integration order remain explicit.

## 5. Residual register

| Residual | Class | Exact coordinate | State | Required closure |
|---|---|---|---|---|
| Omega CI/build residual | R-SOURCE / R-REPRO | `proof/ci_last.log`; live autophagy and updater gates | `OPEN` | Clean T08 exact-candidate CI and complete artifact receipt |
| Absolution/Autophagy residual | R-SOURCE / R-KNOWLEDGE | `proof/absolution.json`; live Absolution cycle | `OPEN` | T02-T05 fixed-point, adversarial, and receipt closure |
| TECNO KM4k runtime residual | R-DEVICE | No target-device receipt in this workspace | `OPEN` | T07 exact APK plus device receipt |
| Signing custody residual | R-SECURITY | Existing delivery/key policy and A04 custody review | `OPEN` | Owner-controlled signer continuity, no secret in source or APK |
| Worktree drift residual | R-KNOWLEDGE | Baseline worktree changes | `OPEN` | T00 clean candidate freeze and carriage check |
| Snapshot missing CI tools / log | R-SOURCE / R-REPRO | `proof/ci_last.log` absent; 37/138 `tools/ci.sh` refs absent in this snapshot (`C-MISSING-CI-TOOLS`) | `OPEN` | Restore full checkout and execute T08 CI + SAVF ledger without stubs |

The residual table is not a completion list. A residual closes only with a
passing gate, SAVF ledger witness (`savf.py ledger --run`), and source-bound evidence reference.

## 6. Status law

Every phase and predicate uses the four execution values `PASS`, `FAIL`,
`SKIP`, `INACTIVE`, or a named execution state such as `NOT_RUN`,
`TIMEOUT`, `BLOCKED`, or `ERROR`.

`SKIP` is never PASS. `NOT_RUN` is never PASS. `IMPLEMENTED` is never
`INDEPENDENTLY_VERIFIED`. `TESTED` is never `ADMITTED`. P15 is a separate
Owner-only decision.

## 7. Source anchors

- [`DARKITH.md`](../DARKITH.md) — single source of truth and governing laws (incl. `NEVER #35 / MUST #54`)
- [`DARKITH-OMEGA-INVARIANT-ARTIFACT.md`](DARKITH-OMEGA-INVARIANT-ARTIFACT.md) — Root Law + 8 Convergent Invariants (`INV-01`–`INV-08`, fixed count)
- [`savf.py`](../savf.py) / [`savf.html`](../savf.html) — canonical SAVF-1 verification spine (`savf.py ledger --run`)
- [`proof/session_omega_claims.json`](../proof/session_omega_claims.json) / [`proof/session_omega_reconciliation.json`](../proof/session_omega_reconciliation.json) — active SAVF claims & `EXPOSABLE` reconciliation ledger
- [`FAILURE-MODE-LEDGER.md`](FAILURE-MODE-LEDGER.md) — historical failure-mode ledger (incl. `FM-12`, `FM-13`)
- [`TASKS.md`](../TASKS.md) — executable live board
- [`ARCHITECTURE-OMEGA.md`](ARCHITECTURE-OMEGA.md) — Omega terminal architecture
- [`OMEGA-CONVERGE.md`](OMEGA-CONVERGE.md) — convergence semantics
- [`ONLINE-SYNC-DK-OMEGA-009.md`](ONLINE-SYNC-DK-OMEGA-009.md) — native sync boundary
- [`KEYBOARD-DK-SIC-001.md`](KEYBOARD-DK-SIC-001.md) — keyboard implementation record
- [`public/assets/aistudio/HOMEKEEPER_OMEGA_ZERO_RESIDUAL_ADMISSION_BLUEPRINT_1.2_efd435d6.md`](../public/assets/aistudio/HOMEKEEPER_OMEGA_ZERO_RESIDUAL_ADMISSION_BLUEPRINT_1.2_efd435d6.md) — admission contract
- [`public/assets/aistudio/BRIDGE_MAP_BLUEPRINT_v2_e4a367d2.md`](../public/assets/aistudio/BRIDGE_MAP_BLUEPRINT_v2_e4a367d2.md) — bridge certification contract
