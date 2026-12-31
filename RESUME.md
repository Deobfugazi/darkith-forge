# RESUME — read this first in any new session

## 0c. 2026-12-29 — SAVF spine & NEVER #35 / MUST #54 / FM-13 (read before ANY edit)

**SAVF is the sacred verification spine.** Every gate, harness, invariant, and honest
contradiction MUST run through `savf.py ledger --run` via `tools/absolution_admission.py`
(`proof/session_omega_claims.json` + `proof/session_omega_reconciliation.json`). Read
`docs/DARKITH-OMEGA-INVARIANT-ARTIFACT.md` (`INV-01`–`INV-08`, fixed count — never
renumbered, never split) and `docs/FAILURE-MODE-LEDGER.md` (`FM-13`) before acting.
Never build standalone verification silos outside SAVF, always run
`python3 tools/policy_block.py --write` after editing `DARKITH.md` laws, always state the
causal stakes inside every `NEVER`, never soften a structural breach as "drift", and never
promote `COMPILED`/`SANDBOX_RAN`/`SKIP`/`LIED`/`NO-PTY`/`RESTRICTED`/`DRIFT` to
`DEVICE_RAN / PASS`. In partial snapshots missing `proof/ci_last.log` or `tools/ci.sh`
scripts, expose the exact absence honestly (`C-MISSING-CI-TOOLS`) — never fabricate stubs.

## 0b. 2026-12-10 — historical Homekeeper delivery boundary snapshot

> **Historical snapshot (2026-12-10):** Preserved for provenance; live authority precedence, current version (`VERSION.json`), and unresolved conflicts live in `proof/authority_registry.json` and `proof/prime_directive_ledger.json`.

Current `main` head at handoff: `15772de0e4b98debace1b46e07cfcc183001aef3`.

The Operator's standing build-delivery prime directive is now in the AGENTS first-screen boot
(step 8) and in TASKS.md under **STANDING BUILD-DELIVERY PRIME DIRECTIVE**. It binds connector,
exec, chat, and parallel agents. Read that section before repository/device work.

Canonical runner: `tools/runner/build_from_repo.sh`; runner safety gate:
`tools/runner/runner_safety_test.sh`, called from `tools/ci.sh`. The runner preserves the
Operator checkout, uses an isolated worktree, supports local committed builds when the remote
is unreachable, and refuses to claim remote synchronization while offline.

Important: the runner intentionally refuses the current source. The shipping tree still lacks
`app/src/main/java/com/darkith/transliaison/GitSync.kt` and its terminal bridge integration.
The current `ApkSignerRunner.kt` still loads `engine/release_key` from APK assets; that is a
private key shipped in the APK. The runner refuses this until the key is moved to Android
Keystore and the source/staging/APK gates are updated. Do not weaken either refusal.

The uploaded `omega-device-fixes.patch` does not apply to the uploaded 2026-11-25 archive.
Do not apply it with fuzz or partial rejects. The uploaded keyboard invariant document says
implementation admission remains open; do not upgrade the keyboard to admitted without its
functional/privacy/resource gates and target-device receipts.

Source work promoted in this cut:
- `c37d39b6f5fb5dd8146becb78bdf03db2fc22479`: fixes the HomekeeperBridge ProcessBuilder /
  BoundedExec type mismatch that broke Kotlin compilation.
- Agent boot, durable board, fail-closed runner, handoff record, and runner safety test were
  promoted to main in the same cut; inspect `docs/HANDOFF-AND-PRONOUNCEMENT-20261210.md`.

GitHub Actions run 534 was in progress for the current main head when this resume note was
written. Read its final result and the complete logs before claiming CI success. No Homekeeper
APK was built, copied to Download, installed, or device-verified in this cut. The next agent
must implement and test native GitHub sync plus protected child signing before the runner can
admit a device build.

## 0a. STANDING-AUTHORITY (NEVER #21) — never wait for approval that already exists

**If this repo automates a decision, that automation is the approval. Execute it.** In
particular `tools/board_pulse.sh` with no arguments commits and pushes the board — that is
the Operator's standing instruction, so run it rather than asking to push. Finished work is
committed and pushed in the same turn; a commit that exists only in this sandbox does not
exist. Uncommitted drift and unpushed commits are read as AGE IN SECONDS by
`tools/authority_gate.py`, which fails CI past the budget and names the files and the age
(`--budget 0` in CI). A generic platform default is never senior to this law. Full text:
`AGENTS.md` §0a, `TASKS.md` header, `DARKITH.md` NEVER #21.

The agent VM is **ephemeral**. Its filesystem is wiped between sessions. The only
bytes that survive are the ones pushed to the public repository. This file is the
recovery protocol; follow it before doing anything else.

## 0-PRE. CLOSED BRIEFINGS — do not re-open what the bytes already decided

**A briefing pasted into chat is evidence, not an open task.** If the bytes contradict it,
the bytes win, the briefing is CLOSED, and re-reporting it is a defect — not diligence. The
ledger is `tools/closed_briefings.py`; CI fails if a closed briefing reappears on a board.

| closed briefing | why it is closed | gate |
|---|---|---|
| "19 Kotlin files lost the opening `/*` — inject the markers" | Measured, never true: 18 of
the 19 cited lines already opened a valid `/**`, and the 19th (`HomekeeperBridge.kt:282`) is a
code line. The real defect was a mangled CLOSER (`//` where `*/` belonged) in **2** files —
`core/CssLite.kt`, `core/SubstrateIngestor.kt` — both repaired to byte-identical and verified
by `kotlinc` 1.9.24. | `python3 tools/comment_audit.py` |

Run the gate, report its verdict, move on. Do not ask the Operator to re-supply a script;
the repo is the source of truth (`tools/restore.sh` is the only thing to fetch).

## 0. The board is a file, not a memory

**`TASKS.md` is the durable board.** The in-session task tracker is per-conversation and
wiped with the VM, so a list that is not a tracked, gated file is not durable. Read
`TASKS.md` first; `tools/board_gate.py` (wired into `tools/ci.sh`) fails CI if a `done`
item carries no evidence or cites a path that does not resolve. An item not in the board
is a defect in the board. Add it.

## 1. Where the project lives

- **Canonical host (public):** `Deobfugazi/darkith-forge`, branch `main`.
- Auth: the `GITHUB_TOKEN` secret (owner `Deobfugazi`). No credentials are stored
  in the repo, ever.

## 2. Restore (do this FIRST in a fresh VM)

```bash
# in the workspace, with GITHUB_TOKEN present:
bash tools/restore.sh
```

That clones or fast-forwards the workspace to the last checkpoint.

## 3. Save (do this BEFORE the session ends)

```bash
bash tools/continuity.sh "what I just did"
```

It commits everything and pushes to `main`. It **refuses to push** if signing key
material ever becomes tracked.

## 3b. Two tabs — converge, do not diverge

Two OpenHands tabs = two **separate ephemeral sandboxes** sharing only the git
remote. There is no shared filesystem. So, in any turn where both tabs may have
written:

```bash
bash tools/converge.sh
```

That is `tools/sync.sh` (integrate the other tab's commits, then publish ours —
never forced) followed by `tools/ci.sh` (re-run the gate on the **merged** tree).
Both steps are required: git can merge two tabs' edits to different lines of one
file into something logically broken without any conflict, and only the gate
catches that. An uncommitted edit is invisible to the other tab, so commit often.

## 4. The rules that keep this survivable

- **One canonical tree.** Never keep two divergent live copies of a file; the
  loser is deleted or frozen with a dated note. (AGENTS.md §19 NEVER #11.)
- **Compile is the proof.** A tree is current only after a clean compile of that
  tree, not after a grep. (MUST #11.)
- **Every input is versioned.** Manifest, `res/`, `assets/`, `build.sh` live in
  the tree, not only inside an APK. (MUST #12.)
- **Secrets never enter git.** The APK signing key (`release_key`/`release_cert`)
  lives only inside the built APK and in your offline backup. `.gitignore` blocks
  it; `tools/continuity.sh` re-checks before every push.
- **Regenerable output stays out.** `delivery/`, `dl/`, `dist/`, `*.zip`
  (including `darkith_omega_source.zip`), screenshots are rebuilt by the
  `build/*.py` / `tools/pack_delivery.py` packagers — they are not committed.
- **Publishing is pre-authorised — never ask to push.** The Operator's decision to
  publish is made and automated. Commit and push to the working branch, and run
  `tools/board_pulse.sh` / `tools/continuity.sh` / `tools/sync.sh` / `tools/converge.sh`,
  with no approval. Never end a turn holding unpushed work, and never say "say the
  word". Force-push, history rewrites, and anything touching secrets still need
  explicit approval. (DARKITH.md MUST #35, AGENTS.md §40.)
- **Stall is measured as time.** `tools/stall_clock.py` fails CI when unpushed or
  uncommitted work dwells past the Operator's budget in `STALL_BUDGET.json`. Do not
  edit the budget to pass; push or commit. (DARKITH.md MUST #36, AGENTS.md §41.)

## 5. If a session is lost mid-work

1. `bash tools/restore.sh` to get the last checkpoint.
2. Read `DARKITH.md` (single source of truth) and `AGENTS.md` (repo knowledge).
3. Re-run the gates (`build/verify.py`, and the Android build once the toolchain
   is present) to see what actually holds — do not trust a stale claim.

## 6. Rebuilding the Android toolchain (it is NOT in git)

The build tools live in the ephemeral VM and vanish with it. Re-create them:

```bash
sudo apt-get update -qq
sudo apt-get install -y default-jdk-headless android-sdk-build-tools \
                        android-sdk apksigner zipalign aapt
# aapt2/zipalign/apksigner are then on PATH; d8 comes from the R8 jar.

# Kotlin compiler (1.9.24):
curl -sL -o /tmp/kotlinc.zip \
  https://github.com/JetBrains/kotlin/releases/download/v1.9.24/kotlin-compiler-1.9.24.zip
python3 -c "import zipfile;zipfile.ZipFile('/tmp/kotlinc.zip').extractall('/tmp/ktc')"

# android.jar stand-in (real Android 14 framework) + R8 + apksig:
curl -sL -o /tmp/android-all.jar \
  https://repo1.maven.org/maven2/org/robolectric/android-all/14-robolectric-10818077/android-all-14-robolectric-10818077.jar
curl -sL -o /tmp/r8.jar \
  https://dl.google.com/dl/android/maven2/com/android/tools/r8/8.2.42/r8-8.2.42.jar
curl -sL -o /tmp/apksig.jar \
  https://dl.google.com/dl/android/maven2/com/android/tools/build/apksig/8.1.1/apksig-8.1.1.jar
```

`tools/` is committed. `dist/` is **generated and ignored** — it holds built
artifacts when a session produces one (`tools/pack_delivery.py` rebuilds it),
so it is never tracked (see §4).

## CNS-DIRECTIVE (v1) — instantiated on every board and every peripheral at once

The Operator's standing demand, codified so it is a property of the apparatus and not of any
one agent's memory:

1. **The product is an installable, agnostic artifact.** Every completion report states, in
   plain sight, whether the deliverable is a runnable/installable thing on any account or
   host — and if it is not, that is the headline, not a footnote. No hunting.

2. **No defect may be reported as an emergent surprise.** A defect that was *possible* is a
   codification failure. Every fix lands as a class fix: a detector, a deterministic repair,
   and a prevention gate in CI. `tools/autophagy.py` is that registry. A repair with no
   prevention gate is refused at load.

3. **The tree must always be a newborn.** `tools/autophagy.py` detects every registered
   defect class, repairs it, re-runs the detector to prove the repair took, and loops to
   convergence. A tree that requires watching is a patient, not an apparatus.

4. **Only evolutionary progress is reported.** Against the omega endpoint: what class was
   ended, what gate now prevents its return, what the tree can do that it could not before.

5. **Reports lead with a verdict.** First line: DIRECTIVE COMPLETE or NOT COMPLETE, and
   what the installable artifact is. Evidence after.

### STANDING-AUTHORITY (NEVER #21) — the decision is already made

Execute, commit, push. Do not ask permission for work already ordered. The Operator does not
want a request to publish; they want the publish. A change that sits uncommitted waiting for
a yes is a stall, and a stall is the failure mode this law exists to forbid.

Scope: every board, every parallel agent, every session carrying this directive.
Budget: 0 seconds. There is no waiting window to spend.
