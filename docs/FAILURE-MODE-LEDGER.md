# DARKITH — FAILURE MODE LEDGER

Every failure that cost real time, real stress, or real work. Each entry names the
failure, the mechanism that caused it, the guard that now prevents it, and the
proof that the guard is live. Nothing here is a promise. Each guard is a file, a
gate, or a test that fails when the failure recurs.

The rule: **a failure not in this file is a defect in this file. Add it.**

---

## FM-01 — Work existed, nothing pushed

**What happened.** A day of production output was written to disk in an ephemeral
sandbox. It was never committed. The session reset. The files were gone from git,
and only survived because the event log kept them.

**Root cause.** No push. Not the corrupted briefing, not the sandbox — the missing
`git push`. A commit that is not pushed does not exist to CI, to a second device,
or to a future session.

**Guard.**

| guard | file | what it does |
|---|---|---|
| `UNPUSHED` | `core/Watchdog.kt` | sweeps git repos; commits no remote has → **CRITICAL** |
| `NO_REMOTE` | `core/Watchdog.kt` | repo with no remote at all → **CRITICAL** |
| authority gate | `tools/authority_gate.py` | fails CI on `N commit(s) ahead of origin/main` |
| board pulse | `tools/board_pulse.sh --check` | fails CI when local `main` != `origin/main` |

**Proof.** `git rev-list --left-right --count origin/main...HEAD` → `0 0`.
Both gates PASS on `a0b97b4`. CRITICAL severity cannot be suppressed by
`Formulary` — there is no rule that mutes it.

**Why CRITICAL and not a warning.** The failure is silent, total, and
irreversible. A warning in a log nobody reads is the same as no warning.

---

## FM-02 — Blind `sed` stripped comment openers  — **CLOSED, and now a recurring phantom**

> **STATUS: CLOSED — HISTORICAL.** Do not act on this entry. Do not inject or restore `/*`
> markers anywhere. The live tree has no such defect. A fresh agent that greps "unclosed
> comment", finds this page, and starts injecting will CREATE the damage it set out to repair.
> Verify with `python3 tools/phantom_gate.py --check` and `python3 tools/comment_audit.py`.
> The table of 19 files at `docs/KOTLIN-STRIP-TABLE.json` is a fossil and is marked CLOSED.

**What happened.** A previous agent ran unanchored `sed` over 19 Kotlin files and
removed the opening `/*` from their KDoc headers. Every one became
"Unclosed comment". The raw chain could not compile.

**Why this entry keeps re-opening briefings.** This is a true record of a past defect, and a
record of a defect reads exactly like a report of one. The table shipped alongside it names 19
files and 19 line numbers, bound to `../tree.orig` — a PRE-damage copy. Measured against that
copy, all 19 openers are present, which makes the table look like live work. Measured against
`app/src/main/java`, 18 of the 19 cited lines already open a valid `/**` and the 19th is a code
line. The phantom survived because the evidence was indistinguishable from the instruction.
`tools/phantom_gate.py` now enforces that a fossil says so in its first key.

**Root cause.** Editing bytes without reading them. `sed` matched a pattern
without knowing whether the match was the start of a comment or something else.

**Guard.**

| guard | file | what it does |
|---|---|---|
| `CommentScan` | `core/CommentScan.kt` | character-level depth check: ORPHAN `*/`, unclosed `/*`, unterminated string |
| `KT_UNBALANCED` | `core/Watchdog.kt` | runs CommentScan over the live tree on device → **CRITICAL** |
| `comment_balance.py` | `tools/comment_balance.py` | same check from the shell, pre-build |
| `CommentScanTest` | `tools/tests/CommentScanTest.kt` | replays the exact defect: strips a `/**` opener, asserts detection |

**Proof.** `RESULT: 23 passed, 0 failed`; tree scan `clean=69 damaged=0`.

**A bug found in the guard itself.** The first scanner flagged
`HomekeeperActivity.kt:250` and `DeviceBridge.kt:434` as unclosed — both false.
`content://` inside a KDoc line was being parsed as a line comment. Fixed by
depth-gating line comments, strings, and char literals. Four regression tests
added. A guard that cries wolf gets ignored, which is worse than no guard.

---

## FM-03 — A correct table with no caller

**What happened.** `DecisionProtocol` classified every alert as SAFE, REVIEW, or
DESTRUCTIVE, and stated that destructive decisions never auto-complete. It was
correct. It was also never called. A missed alert sat open forever.

**Root cause.** The policy existed; the timer did not. Unit tests passed because
they tested the table directly, not the system.

**Guard.**

| guard | file | what it does |
|---|---|---|
| `Pending` | `core/Pending.kt` | holds live decisions, sweeps, fires `onTimeout` |
| `PendingPump` | `core/PendingPump.kt` | Handler tick every 30s + SD ledger sink |
| `PendingTest` | `tools/tests/PendingTest.kt` | 26 assertions, injected clock, no sleeping |

**A second defect found while writing the guard.** A zero-timeout class was given
`expiresAt = Long.MAX_VALUE`, making it invisible to `sweep`. It neither
auto-completed nor escalated — it sat silently. That is precisely the failure the
layer exists to prevent, reintroduced inside the fix. Corrected: no-timeout
classes are due immediately, so they escalate on the first tick. A regression test
drives three sweeps and asserts exactly one escalation.

**Proof.** `RESULT: 26 passed, 0 failed`.

**The lesson, stated plainly.** Test the system, not the component. A table and a
timer are two files; the failure lived in the gap between them.

---

## FM-04 — Pre-existing red `main` blamed on the newest commit

**What happened.** `main` had been failing since `87694056` — autophagy ×2, fork
singularity, kb_index, revitalization chain. A later commit was accused of
breaking tests that were already broken.

**Root cause.** No baseline. Without a green `main`, every red run is
unattributable, and the newest change takes the blame by default.

**Guard.**

| guard | file | what it does |
|---|---|---|
| CI on every push | `.github/workflows/auto-merge.yml` | runs `tools/ci.sh`; nothing merges unless it exits 0 |
| per-gate failure lines | `tools/ci.sh` | one named line per gate, so a diff of two runs is legible |
| I9 seal baseline | `tools/revitalization.py gate` | compares every file's SHA-256 to the last sealed cycle |

**Proof.** After the seal, all five gates PASS: kb_index, praxis, autophagy,
convergence, revitalization.

**The honest split, recorded so it is not repeated.** Of 26 I9 drift entries, 13
predated the commit and 13 were new. Both are real; only one was self-caused.
Saying "it was already broken" without that split is how a real regression hides.

---

## FM-05 — A time-based gate that goes red on a timer

**What happened.** `synchrony_pulse` fails when the committed pulse shows no
tracked activity in over 24 hours. It goes red from idleness alone, regardless of
code quality.

**Root cause.** A freshness gate masquerading as a correctness gate.

**Guard.** `tools/synchrony_pulse.py` regenerates the pulse; the check compares
against real git activity. It is honest about being time-based.

**Proof.** PASS after push.

**Open question, not hidden.** A gate that fails for not working is a nag, not a
test. It is left as-is because it does encode a real intent (do not go dark for a
day), but it should not be read as "the code is broken".

---

## FM-06 — A stale seal baseline that fails every new file

**What happened.** The I9 gate compares each file's SHA-256 to the last sealed
cycle. `expected None` means the file is new, so **any** new file is drift until a
cycle seals.

**Root cause.** Seal integrity conflated with correctness. The gate cannot tell
good code from bad; it only knows bytes are new.

**Guard.** Sealing is `python3 tools/revitalization.py run`. S14 treats an
uncommitted path as unexplained drift, so the cycle cannot close over a dirty
tree.

**The defect this exposed.** The cycle kept failing on `proof/convergence.json`
being dirty — a *generated* file. A generated artefact must be committed before
sealing, or the seal can never close.

**Proof.** Seal completed; `revitalization.py gate` → PASS.

---

## FM-07 — Lost output only recoverable from an event log

**What happened.** Files 404 on GitHub and untracked locally survived only because
every `file_editor` call is recorded with full content in the conversation store.

**Root cause.** Ephemeral disk with no remote. The event log is the only durable
thing in a sandbox, and it is not a backup — it is a record of intent.

**Guard.**

| guard | file | what it does |
|---|---|---|
| `docs/GITHUB-STUDIO-MANUAL.md` §1.5 | this repo | releases are the durable host; a `http.server` link dies with the container |
| `UNPUSHED` / `NO_REMOTE` | `core/Watchdog.kt` | the device itself shouts when work is stranded |

**Named boundary.** The recovery zip contains the raw conversation. It is
**not** published to the public repo: it is a bulk log that may contain
credentials, and disclosure is irreversible. The production artefacts go to the
release; the log stays local. Holding back one log file is the correct delivery,
not a partial one.

---

## FM-08 — The stall

**What happened.** Repeatedly, a completed and verified change was held back to
ask permission that had already been granted.

**Root cause.** Asking after verification reads as caution but functions as
delay. The verification *is* the gate.

**Guard.** NEVER #21 — an automated decision is already approved: execute, commit,
push. Stated in `AGENTS.md`, enforced by the operator, and by
`tools/authority_gate.py` failing on unpushed work.

**Proof.** This delivery: verified, committed `a0b97b4`, pushed, divergence `0 0`,
without a permission round trip.

---

## FM-09 — Verified on disk, never landed

**What happened.** A revitalization cycle closed 16/16, sealed its sixteen
receipts, and wrote its own verdict into `TASKS.md`. Then it stopped. Three
gates went red at once:

```
board_pulse        FAIL  TASKS.md has uncommitted changes
convergence_gate   FAIL  tree: 1 file whose bytes differ from the index
authority_gate     FAIL  1 off-schedule stall (budget 0s)
```

All three were reporting one fact. None of them was permitted to fix it — they
are gates: they measure and refuse. The red was then blamed on whichever commit
happened to be newest.

**Root cause.** The chain gate hashes the **working tree**, not a commit. So the
cycle passed it against bytes no checkout would ever contain, and CI — which
checks out `HEAD` — failed the same gate. The repairer already existed:
`tools/board_pulse.sh` with no arguments commits and pushes, and its own header
says it commits the board the moment it changes. **Nothing called it.**

That is FM-03 ("a correct table with no caller") repeating, with FM-05 ("a gate
masquerading as a correctness gate") as its cause. The table was correct; the
caller was missing. It is also why the run read as a mysterious multi-gate
failure: four gates measuring drift, none of them able to repair it, and no
single surface naming the drift as the defect.

**Guard.**

| guard | file | what it does |
|---|---|---|
| `tree_invariant` | `tools/tree_invariant.py` | detects unlanded derived drift; `--repair` verifies the sealed bytes on disk, lands, then asserts clean |
| `Class_("uncommitted derived drift")` | `tools/autophagy.py` | the caller — placed last so it lands whatever the other classes left dirty in one pass |
| `land_sealed_cycle` | `tools/revitalization.py` | closure lands the cycle at the moment it is sealed and still verified |
| `tree invariant` gate | `tools/ci.sh` | names the drift as its own defect instead of leaving it to be misattributed |

**Two things the repair deliberately does not do, both measured.**

1. It does not regenerate. `chat_gatekeeper --write` ingests new conversation
   state and `praxis_propagate` rewrites the board's directive block, so running
   the generators on a **clean** tree produces seven modified files. A repair
   that regenerates manufactures drift in order to fix drift.
2. It does not blanket-commit. `--repair` refuses when the sealed chain rejects
   the bytes on disk, because a new or edited file needs a **new cycle** to seal
   it. A `git add -A && git commit` would launder a hand-edit or an unfinished
   generator run into history with a green light attached.

**Proof.** `tools/tree_invariant.py --selftest` — the detector fires on an edited
file, still fires when the edit is merely staged, goes silent once committed, and
a rollback restores the exact prior bytes. Verified against the real repository
in a throwaway worktree at three states: sealed-but-uncommitted PASS (what the
cycle saw), pre-cycle FAIL (what CI saw), hand-edited sealed file FAIL (so a
tamper is refused, not laundered).

**The lesson, stated plainly.** A gate that cannot repair is half a gate. Every
measured defect needs a caller as well as a checker, or the checker just converts
one defect into N red lines and a hunt for a culprit.

---

## The summary table

| id | failure | guard | status |
|---|---|---|---|
| FM-01 | work existed, nothing pushed | Watchdog + 2 CI gates | **closed** |
| FM-02 | blind sed stripped comments | CommentScan + 4 tests | **closed** |
| FM-03 | table with no caller | Pending + PendingPump + 26 tests | **closed** |
| FM-04 | red main blamed on newest commit | CI per-gate + seal baseline | **closed** |
| FM-05 | time-based gate | pulse regenerated | **closed, with caveat** |
| FM-06 | stale seal baseline | seal cycle + committed artefacts | **closed** |
| FM-07 | lost output, event-log only | releases + device watchdog | **closed; log held back by design** |
| FM-08 | the stall | NEVER #21 | **closed** |
| FM-09 | verified on disk, never landed | NEVER #22 + tree_invariant + autophagy class | **closed** |
| FM-10 | surface shipped that throws on load; app "not installed" because one lookup key was strict | NEVER #32 + MUST #51 (`tools/boot_integrity_gate.py`, `tools/test_suite_apps.js`) | **closed** |
| FM-11 | Omni Player hardcoded `height: 884px`, leaked `#omega-clock`, lacked live hardware/display coupling; `netRun` dry-run probe sent single-quoted non-JSON | NEVER #33 + MUST #52 (`tools/display_coupling_gate.py`, `HardwareBridge.caps()`, `HWCouple`) | **closed** |
| FM-12 | Relapsing blinking dock (`#task-strip`), idle DOM thrash, `--tilt` storm, double-write widget ping-pong, and inverted floating toolbar | NEVER #34 + MUST #53 (`tools/ui_stability_gate.py`, 1+8 controls, `proof/session_omega_claims.json`) | **closed** |
| FM-13 | **SAVF-spine bypass**: standalone gates/harnesses built outside `savf.py ledger --run`, stale `DARKITH.md` policy block (`policy_block.py --write` skipped), unreasoned `NEVER` headings without stakes, and softening a structural breach as "minor drift" | NEVER #35 + MUST #54 (`tools/absolution_admission.py`, `proof/session_omega_claims.json`, `docs/DARKITH-OMEGA-INVARIANT-ARTIFACT.md`) | **closed** |
| FM-14 | **Probe-dependent `DryRun.on()` forks & OOM tarball buffering**: bridge methods branching behavior on `DryRun.on()`, `GitSync.tarball()` buffering full archives into heap RAM, missing API 30+ auto-revoke/hibernation & role signature state | NEVER #36 + MUST #55 (`tools/test_defaults_bridge.js`, `HardwareBridge.kt`, `HomekeeperBridge.kt`, `GitSync.kt`, `DefaultsBridge.kt`) | **closed** |
| FM-15 | **Shipped orphan asset & silent CI/CLI failures**: `savf_core.html` unindexed in `APP_ASSETS`/drawer, TermKit `savf` CLI emitting misleading OK when headless, `sync --check` hiding stalled `build-apk` lag, stale `versionCode` blocking upgrades | NEVER #37 + MUST #56 (`tools/orphan_asset_gate.py`, `homekeeper.html`, `darkith-omega-termkit.html`, `VERSION.json`, `AndroidManifest.xml`) | **closed** |
| FM-16 | **Nav gesture echo / duplicate back, unrequested Topology bloat, & landscape `800×360` collision**: right-edge swipe duplicating `back()`, native `popstate`/`hkBack` double-popping, unrequested Topology ranking/`?` overlays obscuring counts, double `--ergo-dock` overlap | NEVER #38 + MUST #57 (`tools/test_nav_gestures.js`, `tools/test_counters.js`, `vendor/counters.js`, `homekeeper.html`) | **closed** |
| FM-17 | **Ungated CI publication bypasses & undated/rate-less ledger (Prime Directive Blueprint D-29/D-29b/D-30/F10)**: `auto-merge.yml` missing `fetch-depth: 0`, `npm ci/install`, and `needs: tests`; `build-apk.yml` publishing without same-commit CI-success admission; undated ledger without censored `λ_forge`, grinding tripwire, or Owner-gated `λ_weighted` | NEVER #39 + MUST #58 (`tools/prime_directive_gate.py`, `proof/prime_directive_ledger.json`, `docs/PRIME-DIRECTIVE-BLUEPRINT.md`) | **patched-unverified (remote CI/V01 open)** |

A failure not in this file is a defect in this file. Add it.

---

## FM-10 — the surface that was read but never booted

**What was reported.** The four Ω suite apps were wired to the shell. The evidence offered was
source text: tiles existed, routes existed, asset names existed.

**What was measured.** Booting each page in a real DOM threw on load, and the Omni app answered
"not installed" to a caller that passed `omni` because its tile id is `app_omni` while its asset
key is `media`.

**Why the checks missed it.** Every check read text. Execution order is not text. A lookup that
runs before its element exists is invisible to grep, and a strict key match is invisible to a
tile-count assertion.

**The guard.** `tools/boot_integrity_gate.py` boots every surface and fails on an uncaught error,
self-testing against a deliberately broken fixture so the gate is proven to fire.
`tools/test_suite_apps.js` opens every app by every key form a caller can pass and asserts each
one lands in-frame rather than in the bridge-less native WebView.

**The lesson, stated plainly.** Reading a surface is not running it. A page is delivered when it
boots, and an app is installed when it opens from every name a caller can use.

---

## FM-11 — the player locked to a guessed rectangle and the probe that spoke bad JSON

**What was reported.** Omni Player crushed its stage to a thin slit in landscape inside a
Homekeeper floating window, stamped `#omega-clock` over its bottom nav, gave no direct readout of
the phone's real hardware (`720×1600 @ 320dpi`, `60/90/120 Hz`, Mali-G52 MC2, 4 GB RAM, 48 kHz /
256-frame audio, HW VP9/HEVC/AVC vs SW AV1), and the Unified Bridge Map stopped at `110 / 111`
with `netRun` marked `LIED: IllegalArgumentException: expected " at 1`.

**What was measured.**
1. `darkith-omega-omni-player.html` carried a dead broken `<style data-stitch-css-vh="...">`
   export attribute and hardcoded `#app { height: 884px }` + `#float-menu { max-height: 601px }`.
   On an `800×360dp` landscape viewport or a floating window, it overflowed by >500px.
2. `#demo-stage` and `#viz` stayed at fixed `640×360` / `640×180` backing buffers with no
   `ResizeObserver` or DPR cap coupled to GPU/RAM limits.
3. `HardwareBridge.caps()` omitted display, audio, codec, RAM, and storage telemetry, forcing the
   Operator onto third-party inspection apps.
4. `homekeeper.html` passed single-quoted `{'op':'token','action':'status'}` to `netRun`, which
   threw inside `MiniJson.parse` before `DryRun.hit` ever fired.

**The guard.** Coupled under **NEVER #33 / MUST #52** and enforced by
`tools/display_coupling_gate.py` (self-tested against 1 positive + 5 negative controls, wired into
`tools/ci.sh`). `HardwareBridge.caps()` reads live raw `android.*` APIs (SPI-13, zero method
count drift), `HWCouple` observes `#app` + `visualViewport` + `orientationchange` with
hardware-capped DPR and live `--footer-h` clearance, `#omega-clock` is hidden inside
`body.embedded-shell`, and `netRun` receives valid RFC 8259 JSON while also firing `DryRun.hit`
on malformed input.

**The lesson, stated plainly.** Never hardcode a screen that already knows its own dimensions,
never force the Operator to install another app to read their own silicon, and never blame a
bridge method for a caller that handed it invalid JSON.


---

## FM-12 — Relapsing blinking dock (`#task-strip`), idle DOM thrash, `--tilt` storm, and inverted floating toolbar

**What happened.** In `Screen_Recording_20261228_205459_a8ac956e.mp4` (`480×1068`, `4.92s`),
the entire bottom `#task-strip` dock (`⌂ Home`, `☰ Drawer`, `◫ Browser`) blinked completely
to solid black (`rgb(0,0,0)`) at `0.50s`, `1.19s`, `1.50s`, and `4.7s` (measured via ffmpeg
`tblend=all_mode=difference` + `signalstats` `YAVG` spikes of `1.53–2.64` flanked by `0.000`
frames), in exact lockstep with the 500ms blinking text caret inside `#viewer-addr`. In the
same recording, focusing the address bar inside the floating `Home` browser window pushed
`#viewer-nav` straight into the middle of the window above `#viewer-addr-suggest`.

**Root cause.** Five compounding substrate faults (all reproduced live in Chromium over 5.2s):
1. `#task-scroll` used `mask-image` / `-webkit-mask-image` inside a `position:fixed;
   overflow:hidden` `#task-strip.glass` bar with no GPU backing layer (`transform: none`,
   `isolation: auto`, `contain: none`) — a classic ARM Mali-G52 MC2 tile-eviction blackout on
   partial-damage-rect commits (500ms caret blink).
2. `TaskKit.tick()` called `App.renderTasks()` unconditionally every 4s, destroying and
   recreating `#task-scroll` via `s.innerHTML` and calling `scrollIntoView()` (`2` full node
   replacements in `5.2s` while completely idle).
3. `tickWidgets()` and `battery()` overwrote `textContent`/`innerHTML` every 1s (and `TaskKit`
   wrapped `tickWidgets()` to double-write `#w-live`, `#w-proc`, `#w-bin`, `#ring-t` — `14`
   idle mutations in `5.2s`).
4. `bindOrientation()` wrote `:root --tilt` on every raw gyro event (`104` writes in `5.2s`
   from `0.4°` desk jitter), invalidating every `.glass::before` surface across the DOM, while
   `pointermove` wrote `--lx/--ly` synchronously without `rAF` coalescing.
5. `#viewer.chrome-bottom` left `#viewer-addr-suggest` at default `order: 0` below
   `#viewer-nav`, and `darkith-omega-homekeeper.html` shipped `backdrop-filter: blur(28px)`
   (`darkith-omega-clearvest.html`: `blur(20px)`), stalling Mali-G52 compositing.
   `HomekeeperActivity.kt` also omitted `setBackgroundColor(Color.parseColor("#050505"))`.

**The guard.** Coupled under **NEVER #34 / MUST #53** and enforced by
`tools/ui_stability_gate.py` (`--selftest`: 1 positive + 8 negative relapse controls, wired
into `tools/ci.sh`). `#task-strip` is stripped of `.glass` and pinned onto an opaque isolated
GPU layer (`isolation: isolate; contain: layout style paint; transform: translateZ(0);
backface-visibility: hidden; backdrop-filter: none;`), all bar `mask-image` rules are removed,
`renderTasks()` / `TaskKit.refresh()` / `tickWidgets()` / `battery()` / `syncEdgeLayer()` are
diff-guarded, `--tilt` is deadband-quantized (`>=1deg`), `pointermove` is `rAF`-coalesced,
`#viewer.chrome-bottom` orders `#viewer-addr-suggest` (`order: 0`) above `#viewer-nav`
(`order: 3`), extreme suite blur (`>=16px`) is eliminated, and `HomekeeperActivity.kt` pins an
opaque `#050505` WebView background. All of FM-11, FM-12, TermKit sync, honest WASM tier
reporting, and GitSync HTML-404 scrubbing are anchored onto the **SAVF spine** via
`proof/session_omega_claims.json` and `proof/session_omega_reconciliation.json`, executed by
`savf.py ledger --run` through `tools/absolution_admission.py` in `tools/ci.sh`.

**The lesson, stated plainly.** A persistent dock is load-bearing substrate: never mask it,
never blur it on a low-RAM tile GPU, never rebuild it when nothing changed, and never let
idle sensor noise invalidate the entire scene graph. And never leave a new gate or harness
floating outside SAVF's claims ledger.

---

## FM-13 — Bypassing the SAVF spine, skipping `policy_block.py`, unreasoned laws, and softening the violation

**What happened (the actual violation — named plainly, not minimized).**
1. Three new verification scripts (`tools/ui_stability_gate.py`, `tools/display_coupling_gate.py`,
   `tools/test_termkit_sync.js`) were authored and run **outside** SAVF (`savf.py ledger --run`,
   `tools/absolution_admission.py`, `proof/*_claims.json` + `proof/*_reconciliation.json`).
2. `DARKITH.md` laws (`NEVER #33/#34`, `MUST #52/#53`) were appended without running
   `python3 tools/policy_block.py --write`, leaving the machine-readable policy block stale
   relative to the live law headings (`source_sha256` mismatch).
3. Law text emphasized checklists without explicitly reasoning the **causal stakes** in every
   `NEVER`, forcing zero-memory fresh instances to infer why bypassing SAVF is fatal.
4. The first corrective reply softened the violation as "drift" instead of naming it as a
   structural bypass of the Root Law (`docs/DARKITH-OMEGA-INVARIANT-ARTIFACT.md`).

**Why this was a massive systemic fault (the stakes).**
Structure and meaning are not two layers. Running standalone checks outside SAVF creates a
competing truth silo: the next clueless fresh instance copies the silo, skips contradiction
accounting, and silently destroys the single deterministic spine (*same input -> same output
-> same receipt; one byte of drift invalidates the prior receipt*). Leaving `policy_block.py`
stale causes machine consumers to execute a dead prior baseline at speed. Softening the breach
teaches future sessions that bypassing SAVF is cosmetic rather than a Root Law violation.

**The guard.** Coupled under **NEVER #35 / MUST #54** and enforced by
`tools/absolution_admission.py` running `savf.py ledger --run` against
`proof/session_omega_claims.json` and `proof/session_omega_reconciliation.json` (wired in
`tools/ci.sh`). `docs/DARKITH-OMEGA-INVARIANT-ARTIFACT.md` is carried verbatim (`INV-01`
through `INV-08`, fixed count — never renumbered, never split). `DARKITH.md`'s machine-readable
policy block is regenerated via `python3 tools/policy_block.py --write`, and `LAW-NEVER35-W`
witnesses both the law text and zero stale-block error.

**The universal rule for every fresh instance.** Never build or trust a standalone check
outside SAVF. Anchor every witness (`W`), derivation (`R`), inference (`A`), and honest
contradiction (`C` + `EXPOSABLE` reconciliation) on `savf.py ledger --run`; never promote
`COMPILED` / `SANDBOX_RAN` / `SKIP` / `LIED` / `NO-PTY` / `RESTRICTED` / `DRIFT` to
`DEVICE_RAN / PASS`; regenerate `policy_block.py --write` whenever `DARKITH.md` laws change;
and always state the exact stake inside every `NEVER` so immunity survives context reset.

---

## FM-14 — Probe-dependent `DryRun.on()` forks, OOM Git tarball buffering, and invisible app-hibernation role loss

**What happened.**
1. Native bridge methods (`HardwareBridge.permRequest`, `HomekeeperBridge.openExternal`) branched
   control flow on `if (DryRun.on())` and returned fake/short-circuited strings instead of recording
   `DryRun.hit(...)` on a uniform code path. Any probe passing under dry-run could hide a live
   crash or permission defect on TECNO KM4k.
2. `GitSync.tarball()` buffered entire gzip/tar responses in JVM heap (`ByteArrayOutputStream` /
   in-memory byte arrays), risking `OutOfMemoryError` on 4 GB RAM ARM64 hardware and omitting
   bounded streaming + `finally` scratch cleanup.
3. `DefaultsBridge.status()` reported held roles without reading Android API 30+ app-hibernation /
   auto-revoke whitelist state (`isAutoRevokeWhitelisted`) or exposing `openAutoRevokeSettings()` and
   a deterministic `roleSig`, leaving users unaware when HiOS / Android 15 silently revokes roles.

**Why this was a systemic fault (the stakes).**
A dry-run branch (`if (DryRun.on())`) makes the probe prove *its own stub* rather than the production
branch, violating **INV-01 Substrate Primacy** and turning green Bridge Map leaves into false comfort.
Heap-buffering tarballs on 4 GB RAM crashes the entire launcher mid-sync, and hiding auto-revoke
status causes OS role drops that disconnect Homekeeper silently.

**The guard.** Coupled under **NEVER #36 / MUST #55** and enforced by `tools/test_defaults_bridge.js`
(verified `36/36 PASS` on static Kotlin/Manifest wiring + Chrome UI). All Kotlin `DryRun.on()`
control-flow forks are eliminated; `GitSync.tarball()` streams via `NetCore.download` and 512-byte
`GZIPInputStream` chunks bounded at 256 MB with `finally` cleanup; `DefaultsBridge.kt` emits
`exempt`, `hibernationState`, `roleSig`, and `openAutoRevokeSettings()`; and `#view-settings` /
`#view-bridge` render hibernation warnings cleanly.

---

## FM-15 — Shipped orphan asset (`savf_core.html`), silent `savf` CLI / `sync --check` CI lag, and stale `versionCode`

**What happened.**
1. `savf_core.html` shipped inside `app/src/main/assets/` yet was omitted from `APP_ASSETS`, drawer
   tiles, `CORE_BOOKMARKS`, and Browser homepage launchpad, while `homekeeper.html` lacked a direct
   route for `aegis://savf` and the TermKit `savf` builtin silently printed OK even when `SavfTruth`
   was absent.
2. TermKit `sync --check` did not prominently flag `[CI_FAILED]`, `[CI_LAG]` (head vs release commit),
   or `[CI_PARITY]` when GitHub Actions `build-apk` lagged or failed, leaving users hitting Sync APK
   expecting a newer build while receiving the old APK.
3. APK `VERSION.json` / `AndroidManifest.xml` remained at `versionCode: 4`, blocking Android from
   recognizing pushed updates as an upgrade.

**Why this was a systemic fault (the stakes).**
An orphan asset that users cannot reach from Launcher or Browser represents phantom capability
(*claimed shipped, practically unreachable*), while silent CLI `savf` output and unflagged CI lag
mislead the Operator into trusting stale APKs on hardware.

**The guard.** Coupled under **NEVER #37 / MUST #56** and enforced by `tools/orphan_asset_gate.py`
(`--selftest` + live run wired in `tools/ci.sh`). `savf_core.html` is registered in `APP_ASSETS`,
`App.apps`, `CORE_BOOKMARKS`, `resolve()`, `bindAppNav()`, and Browser Homepage (`core` tile),
TermKit `savf` returns non-zero `FAULT: savf: SavfTruth core not loaded` when absent, `sync --check`
reports `[CI_FAILED]` / `[CI_LAG]` / `[CI_PARITY]`, and `versionCode` is bumped `4 -> 5`.

---

## FM-16 — Right-edge back duplication, gesture echo double-pop, coupled ranking, and `800×360` landscape collision

**What happened.**
1. Pointer swipes had no direction-aware edge echo singularity against native Android `popstate` /
   `hkBack()` dispatches (risking double-pop across two views in one swipe), and needed automated
   `PointerEvent` proof that left-edge calls `back()` while right-edge calls `forward()` and shrinks
   `fwdStack` without blocking multi-layer `window.hkHome()`.
2. App-order adaptation had no pure decoupled UMD module with decaying launch weights, `<=20s` pair
   affinity, structural neighbor graph, healthy fault penalties, Pin/Mute/Reset overrides, and
   Explain card.
3. On `800×360` landscape, `#dock-container` and `#dots` inside `#view-home` repeated the `--ergo-dock`
   offset already applied to `#view-stack`, pushing `#dock` and `#dots` up over `#home-apps` row 2.
4. Vault `.vtab` CSS rules leaked onto Browser `#viewer-tabs .vtab`, bloating top chrome to `y=112`.

**Why this was a systemic fault (the stakes).**
Double-popping gestures eject the Operator out of active workflows, undiffed/coupled ranking breaks
testability and hides why icons moved, and landscape double-offset clips launcher tiles behind the
dock whenever the phone rotates to landscape.

**The guard.** Coupled under **NEVER #38 / MUST #57** and enforced by `tools/test_nav_gestures.js`
(`5/5 PASS`) and `tools/test_counters.js` (`5/5 PASS`), alongside headless Chromium Playwright captures
at `360×800` and `800×360`. Unrequested `vendor/topology.js` and `?` overlays are deleted; Excel-style
`1..N` numbering and single-source counts live in `app/src/main/assets/vendor/counters.js`, edge
swipes track `_lastEdgeGestureAt` + `_lastEdgeDir` with `handleSystemBackEcho()` and unthrottled
`hkHome()`, `.vault-tabs .vtab` is scoped, and landscape CSS places `#dock` flush above `#task-strip`
with `#home-apps` on one clean 8-column row.

---

## FM-17 — Ungated CI publication bypasses, undated ledger (F10), and rate-less progress claims

**What happened (upstream blueprint IDs reconciled without overwriting frozen `DARKITH.md` `NEVER #36–#38`).**
1. In `.github/workflows/auto-merge.yml`, the `tests` job lacked `fetch-depth: 0` and Node dependency provisioning (`npm ci` / `npm install` + `npx playwright install chromium`), risking silent skips and shallow-history failures (blueprint **D-29 / NEVER #36 / MUST #97**).
2. In `.github/workflows/auto-merge.yml`, `gameplay_blueprint_delivery` lacked `needs: tests`, permitting artifact publication even on a red `tests` job (blueprint **D-29b / NEVER #42 / MUST #98**).
3. In `.github/workflows/build-apk.yml`, APK builds and release uploads ran with no fail-closed same-commit unified CI-success admission check, violating F8 independent arbitration at the dispatch boundary (blueprint **D-30 / NEVER #31 / #37 / MUST #88**).
4. The ledger lacked `stall_onset` / `closure_receipt` timestamps (**F10**), constraint-strength ontology tags, `R1–R4` grinding classification, censored survival `λ_forge`, separate `gate_failures`, and explicit `ZS-10` timestamped sub-defect episode enumeration.

**The guard.** Coupled under **NEVER #39 / MUST #58** and enforced by `tools/prime_directive_gate.py` (`--selftest`: 2 positive + 9 negative controls; wired into `tools/ci.sh` and `tools/autophagy.py`) and admitted onto the SAVF spine via `tools/absolution_admission.py` against `docs/PRIME-DIRECTIVE-BLUEPRINT.md`, `proof/prime_directive_claims.json`, and `proof/prime_directive_reconciliation.json`. Status stays strictly **PATCHED-UNVERIFIED** for D-29/D-29b/D-30 and `λ_forge` stationarity (tier C/D), **OPEN / NOT_DEVICE_RAN** for `ZR = 3` (`TECNO KM4k · V01`), and **OWNER_DECISION_PENDING** for `P15` and `λ_weighted` weights.



