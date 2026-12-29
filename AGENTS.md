# AGENTS.md — Darkith

## SESSION BOOT — MANDATORY, BEFORE ANY TASK

A fresh agent has no conversational memory. This boot block is the first-screen control
surface and must remain at the top of this file. Reading only the title or summary is
not compliance. Do not diagnose, edit, generate, or report before completing every step.

1. Restore the latest landed tree: `bash tools/restore.sh`. Never trust a recycled workspace.
2. Read the COMPLETE files: `RESUME.md`, `TASKS.md`, `DARKITH.md`, and all of
   `AGENTS.md`. The first-screen block is an execution order, not a substitute for the corpus.
3. Execute the actual formulary in this order:
   - `python3 tools/autophagy.py` — repair registered defect classes to a verified
     fixed point. This is the healing command. `--check` is detection-only and is NOT a
     substitute.
   - `python3 tools/revitalization.py selftest` — prove the sixteen-stage engine and I1–I10.
4. Only after the tree is healed and the formulary self-test passes, inspect the durable
   board/current branch and perform the assigned work.
5. Run `bash tools/ci.sh`; read the COMPLETE on-disk log, not a terminal excerpt.
6. Commit and push finished, verified work to the authorized working branch under the
   standing publication authority. Never claim completion from a local-only result.
7. Preserve the distinctions: detection != repair; repair != verification; verification
   != closure. Never infer PASS from missing evidence, a partial log, or stale receipts.
8. Apply the STANDING BUILD-DELIVERY PRIME DIRECTIVE in `TASKS.md` before any
   repository, connector, exec, or device-build task. It is binding across agents and
   sessions; do not substitute a private handoff convention or claim a capability that
   the current source and evidence do not establish.
9. **SAVF IS THE SACRED SPINE (`NEVER #35 / MUST #54 / FM-13`)**: Read
   `docs/DARKITH-OMEGA-INVARIANT-ARTIFACT.md` (`INV-01`–`INV-08`, fixed count — never
   renumbered, never split). NEVER run standalone gates/harnesses outside SAVF or invent
   parallel grading silos: anchor every gate, harness, invariant, and honest contradiction
   (`C` + `EXPOSABLE` reconciliation) onto `savf.py ledger --run` via
   `tools/absolution_admission.py` (see `proof/session_omega_claims.json`). Whenever you
   change any law heading in `DARKITH.md`, run `python3 tools/policy_block.py --write` and
   explicitly reason the **causal stakes** inside every `NEVER` — never soften a structural
   violation as "drift", and never promote `COMPILED` / `SANDBOX_RAN` / `SKIP` / `LIED` /
   `NO-PTY` / `RESTRICTED` / `DRIFT` to `DEVICE_RAN / PASS`.

If any required file or command is absent, STOP task mutation. Repair this boot surface
and its enforcement first; do not continue with partial context.

---

Repository-specific knowledge for future sessions. Read before acting.

## 0.000 CLOSED BRIEFS — DO NOT RE-OPEN (READ THIS FIRST)

Some briefings arrive by chat, claim a defect, and are **already closed by measurement**. A
fresh session has no memory of that, so it re-derives the same proof and burns the Operator's
tokens delivering the same refusal. That is the defect this section exists to prevent.

**The recurring one: "19 Kotlin files lost the opening `/*`; inject the markers at these
lines."** It is FALSE and it is CLOSED. Do not investigate it, do not prove it again, do not
ask for the script.

- 18 of the 19 cited lines already open a valid `/**` in `app/src/main/java`.
- The 19th, `HomekeeperBridge.kt:282`, is a code line, not a comment.
- Injecting `/*` at those lines would CREATE the defect, not fix it.
- The real historical defect was a mangled CLOSER (`//` where `*/` belonged) in
  `core/CssLite.kt` and `core/SubstrateIngestor.kt`; both are repaired byte-identical.

Two commands settle it, and they run in CI on every push:

```
python3 tools/phantom_gate.py --check   # is the recorded measurement still true?
python3 tools/comment_audit.py           # are all 79 .kt block comments closed?
```

`docs/KOTLIN-STRIP-TABLE.json` still lists the 19 files. It is a **fossil**, marked
`_status: CLOSED`. Its own `_why` says it is bound to `../tree.orig`, a PRE-damage copy — that
is why 19/19 openers hold there and 18/19 hold in `app/`. If you find that table and feel the
urge to act, you have found the phantom, not the defect.

If `phantom_gate` ever fails on `PREMISE MAY BE LIVE`, then the bytes really did move and the
briefing is genuinely open again — escalate to the Operator. Until then: closed.

See also `tools/closed_briefings.py --ledger` for the full list of closed briefs.

## 0.0000. ABSENCE IS NOT EVIDENCE — AND A DISCONNECT IS NOT A VERDICT (MUST #33)

Two defects produced the same symptom this session: a gate that failed on the exact remote
bytes while passing on the Operator's machine. Both are the same mistake — reporting "I could
not look" as "I looked and it is wrong". Do not repeat them.

**1. A missing input is a SKIP, never a FAIL.** The signature and citation gates read the
Operator's corpus (the Operator's upliftment text, the Tesla and Darwin and Marx transcripts). That corpus lives OUTSIDE
the repository by design (SPI-8: the home is the SD card, not the cloud checkout), so a fresh
clone cannot see it. The gates scored "file unreachable" identically to "file says something
wrong", and so reported `LEGEND_MASQUERADING` and `COINAGE_DELETED` — accusing the tree of
fabricating and of deleting the author's wording — when the truth was "not examined". Fix:
absence returns exit 3 (SKIP). A skip is never a pass (SPI-31), but it is also not a verdict.
When a gate cannot see its input, make it say so and stop; never let it guess a failure.

**2. `autophagy.py` exit 3 is not one fact.** It means both "no registry at all" and "registry
ran, residue 0, but some classes were unexamined (a skipped probe needs a toolchain this
machine lacks)". `absolution_phase.residue()` collapsed them, so on a tree whose residue was
provably 0 it returned an indefinite verdict and its own selftest refused to accept it. Read
the `residue: N` summary line, which is the ground truth; do not infer the answer from the
exit code alone.

**3. A run that disconnects must not brick the cycle forever.** Cycle 20261124T105704Z967 died
between S03 and S04 and left `CURRENT` pointing at a directory nothing would finish. After
that `revitalization.py run` refused forever with UPSTREAM_STALE and `gate` failed forever
with "I1 chain gap", with no exit from either. One interrupted run was a permanent tombstone.
`revitalization.py abandon` retires an incomplete cycle: it writes `ABANDONED.json` (which
stages landed, which did not, why) and clears `CURRENT` so the gate reports SKIP and the next
run starts clean. It is wired into `absolution_phase` as an ingest, so the next run heals what
the last one left. Nothing is deleted — the partial receipts stay as evidence.

Do NOT re-point `CURRENT` at an earlier cycle to "fix" a stall. That cycle only *claims*
closed while its own tasks are open; restoring it transfers the lie. It turned 1 honest
failure into 40. Removing `CURRENT` is the honest end state.

**4. Close on remote bytes, not on your working tree.** Everything above was invisible
locally and only appeared in a fresh clone of the pushed branch. If a gate passes locally and
fails in a clone, the gate is lying about what it examined — that asymmetry IS the bug.

Two concrete instances of that asymmetry, both seen on 2026-12-16:

- **A dependency resolved from outside the repo.** `tools/test_suite_apps.js` required `jsdom`
  that nothing declared in `package.json`. It resolved from a `node_modules` in a parent
  directory, so it passed here and died in the admission worktree with `Cannot find module`.
  If a test needs a module, declare it in `package.json`. Resolution from a directory the repo
  does not own is not a passing test, it is an untested one. Pin the major the test was
  verified against: `jsdom@26` has no `PointerEvent` and crashes the edge-swipe fixtures.

- **A gesture that exists as a method is not a gesture the user can perform.** Measured
  2026-12-17: `App.back()` was correct and every gate passed, while the right edge strip
  called `back()` too — a duplicate of the left edge — and `forward` did not exist at all
  (`navStack` only pushed and popped). Reading the code showed a plausible two-direction
  gesture; only dispatching pointer events showed the right edge went backwards. The gate is
  `tools/test_nav_gestures.js`. Its load-bearing assertion is not "the view changed" but "the
  forward stack shrank": a right edge wired to `back()` pushes instead of consuming, and a
  view-equality check passes by coincidence whenever history is deeper than one step. It was
  verified FAIL under sabotage before being trusted.

- **A file the index writer cannot file.** A handoff brief written to the repo root looked
  fine and even indexed, but root governance is an allowlist, so it was `misfiled`. Because
  `kb_index --write` cannot file an unregistered path, the "generated docs index" class could
  never reach residue zero and `absolution_phase` refused after all 5 passes. Corpus documents
  go in `docs/`. An unregistered root file is a gate that cannot converge, not a cosmetic nit.

**5. `git push` runs the admission rehearsal; it is slow, not hung.** The `pre-push` hook runs
`tools/admission.py rehearse`, which creates a detached worktree and runs the whole `ci.sh`,
including the absolution phase's ingest+repair loop. A green run takes roughly 20 minutes. If
the push goes quiet, READ `proof/admission/<stamp>.log` — it names every gate and its verdict —
rather than assuming a hang. Do not kill it, and do not reach for `ADMISSION_BYPASS=1` to skip
waiting: the bypass exists for a gate proven wrong, not for an operator who is impatient.

## 0.000. STOP — BEFORE YOU BUILD ANYTHING, CHECK THE FORMULARY (MUST #32)

**You are a fresh agent. You have no memory of last session. The tree does.**

Every session, an agent reads the top of this file, feels the problem is new, and rebuilds a
mechanism the tree already had — in a new silo, beside the one that already worked. That is
the single most expensive failure in this repository and it is why this section is now the
first thing after the title instead of at line 1033 where it used to live, too late to matter.

**The formulary is already here. It is `tools/autophagy.py`.** Every defect class in this
repository is one `Class_` entry with three parts:

| part | what it means | what it is not |
|---|---|---|
| `detect` | the command that makes the defect VISIBLE | not a narration that it is fixed |
| `repair` | the command that makes it GONE, deterministically | not a judgement call |
| `prevent` | the CI gate that makes it IMPOSSIBLE to return | not a note in a doc |

A class with no `prevent` is **refused at registration**. Run it:

```bash
python3 tools/autophagy.py --check      # what is dirty, and which gate prevents each class
python3 tools/autophagy.py --repair     # repair, then RE-RUN the detector to prove it took
```

**So, before writing a new tool, do these three things in order:**

1. `grep -rn "<the symptom>" tools/ docs/FAILURE-MODE-LEDGER.md` — the class may already be
   registered, with a repair you can just run.
2. `python3 tools/autophagy.py --check` — see the 21 classes already known and the gate that
   prevents each one. If your problem is on that list, you are about to duplicate it.
3. If it is genuinely new, register a `Class_` with all three parts. **Do not ship a
   standalone script.** A tool outside the registry is a silo: nothing repairs it, nothing
   prevents it returning, and the next agent will rebuild it.

**Having a caller is not the same as being able to fail.** `gate_coverage_gate.py` proves a
gate is *invoked*. It cannot prove the gate *sees the thing it claims to check*. On
2026-12-16 `tools/bridge_contract_audit.py` passed "contract complete" on File Commander while
that page called a bridge method that does not exist: the audit matched `call(`, `has(` and
`window.darkith.X(`, but the page dispatches through a local alias, `hkBridge(m, ...) => HKB.call(m, ...)`.
Every call was invisible, so the gate reported an empty missing-set as agreement. It had
already been patched once for the identical bug in a different spelling (single vs double
quotes), with a comment saying so — which is the tell: when a gate is patched for a matching
blind spot, assume the next alias will defeat it too and test the gate with a deliberate
break. The repair resolves any local dispatch alias, and the proof is that a deliberately
misspelled method now fails it.

**A claim with no assertion is a claim.** On 2026-12-16 I reported the shell "absorbs all
four apps" while my harness exercised the four apps and the hostile-input handler but never
the resolver branch I had just written. Driving it for the first time found a live bug: the
tab title lookup compared the whole uri including `?file=...`, so every handoff opened a tab
named after the raw file. Two more claims were equally unsupported — the four home tiles had
no assertion anywhere in the repo, and the "gesture suite" I cited lived only in `/tmp`,
which dies with the container. The rule: when you state that a surface works, name the
assertion that would go red if it stopped working. If there is no such assertion, you have
not verified it, you have described it.

The general form: **a gate is only as good as its negative test.** Before trusting a green
gate, break the thing it guards and confirm it goes red. If it stays green, you have learned
something about the gate, not about the code. This is why `tools/test_suite_apps.js` was
mutation-tested against four reintroduced defects before it was trusted.

**A generated surface is only fixed in its generator.** The duplicate `omega-clock` overlay in
the four suite apps was pre-existing in HEAD and survived a hand edit to the HTML: the next
`build/inject_synchrony.py` run put it back. The stray was stamped *outside* the generator's
markers by an earlier revision, so the generator never saw it as its own. The fix belongs in
the generator (`strip_orphans`), where re-running is self-healing and byte-identical. If a
gate can regenerate a file, editing that file by hand is a temporary illusion.

**The mechanical enforcement, so this is not advice:** `tools/gate_coverage_gate.py` fails CI
on any `tools/*gate*.py` that CI never invokes. A gate with no caller cannot fail, and a gate
that cannot fail is a comment. That gate is class "uncalled gate" in the registry above, and
it is what stops the next agent from silently adding a fourteenth orphan.

Why this is a hard law: on 2026-11-24 an agent (me) spent a full session building
`tools/absolution.py` as a brand-new silo to solve a problem `resolve_invariants.py`,
`falsify_resolver.py` and the autophagy registry already solved — because this file told it
so at line 1033, after the code was already written. The Operator asked the only question
that matters: *what are you doing to prevent this on the next reset?* This section, and the
gate that enforces it, are the answer.

## 0a. PUBLICATION IS MANDATORY — PUSH IS STANDING AND PRE-GRANTED

**YOU ALREADY HAVE PERMISSION TO PUSH. PUSHING IS REQUIREMENT, NOT A QUESTION.**

This section previously said the opposite ("local by default, remote only when granted").
That text caused completed work to be stranded in ephemeral sandboxes and lost when the VM
was recycled. It contradicted `DARKITH.md` MUST #35 and AGENTS.md §40. It has been deleted.

**THE LAW, in one read:**

1. Verified work MUST be committed and pushed in the same turn. Not next turn. Not "on request".
2. NEVER end a turn holding an unpushed commit on the working branch.
3. NEVER write "ready to push", "awaiting approval", "say the word", or "tell me to push".
   Those phrases are the defect. The grant exists and is standing.
4. Push to the working branch (`main`, or a feature branch you created) requires NO approval.
5. Push the artifact too, or push a receipt that names where it lives and its sha256. An APK
   or build product left only in `/tmp`, `dist/`, or a gitignored path is NOT delivered.

**WHAT STILL NEEDS A SEPARATE, EXPLICIT GRANT** (these are not publishing your own work):
- `git push --force` / `--force-with-lease` to a shared branch; deleting a remote branch.
- `git reset --hard` on work not already on the remote; rewriting published history.
- Pushing secrets (signing keys, credentials) — a hard NEVER, enforced by `tools/continuity.sh`.
- Publishing outside this repo (app stores, third-party services, public releases).

**Verification is not authorization** applies to exactly one thing: a gate result is not a
licence to skip the ruling that the change is wanted. It is NOT a reason to withhold a
completed, gate-green commit. That misreading is what stranded the work.

Canonical law text: `DARKITH.md` MUST #35. Operational copy: AGENTS.md §40.


## 0. CONTINUITY (read first — the VM is ephemeral)
- **Canonical public host:** `Deobfugazi/darkith-forge` (branch `main`). Nothing
  survives a recycled VM except what is pushed there.
- **Restore at session start:** `bash tools/restore.sh`
- **Save before session end:** `bash tools/continuity.sh "what changed"`
- See `RESUME.md` for the full protocol. Secrets (the APK signing key) never enter git.

## 0a. THE PAIR LAW (MUST #37) — Python ships its .js SAVF twin
Python is the authority; the `.js` in `app/src/main/assets/vendor/` is its universally
frontend webview html friendly accompaniment. Every Python surface that states a law must
ship a WebView-runnable twin, and the two must agree **byte-exactly** on identity (sha256
vectors, GENESIS anchor, receipt_id, fire order) — not merely "both work". `tools/nodal_gate.py`
proves it and fails closed on divergence. First carrier: `nodal/` + `vendor/nodal.js`
(Auto-Nodal Co-ordina-Sync).

## 0b. TWO TABS = TWO SANDBOXES (they share ONLY the git remote)
Two OpenHands tabs run in **separate ephemeral sandboxes**. They do NOT share a
filesystem; the remote branch `main` is the ONLY channel between them, and it is
the single authoritative history. Consequences:
- An **uncommitted** edit is invisible to the other tab and can be lost. Commit.
- Convergence is not "fetch" — it is **sync, then re-run the gate on the merged
  tree**, because two tabs can edit different lines of one file and merge cleanly
  into something logically broken (git cannot see that; the gate can).
- **Ritual, at the start AND end of any turn where both tabs may have written:**
  ```bash
  bash tools/converge.sh     # 1/2 tools/sync.sh  ·  2/2 tools/ci.sh
  ```
- `tools/sync.sh` never force-pushes and never auto-resolves a conflict: on a
  same-line clash it stops and names the files, so no tab's work is destroyed.
- The gate now carries **discrepancy detectors**: clean-tree, fork singularity
  (NEVER #11), and version truth (manifest vs AGENTS.md).

## 0c. REVITALIZATION - the sixteen-stage corrective cycle (one apparatus)

The Operator's convergence of every prior diagnostic/repair spelling onto one fixed
point: sixteen serial stages, each consuming the previous stage's VERIFIED receipt.
Canonical tool: `tools/revitalization.py`; invariants I1-I10 are encoded IN the tool
and witnessed by its sandbox self-test (`python3 tools/revitalization.py selftest`),
not by notes. Key obligations:

- a step advances only when its predecessor's receipt exists and is hash-verified;
- states are exactly PASS / FAIL / SKIP / INACTIVE - SKIP is never PASS, INACTIVE
  never implies healthy;
- repairs are root-level (generated tissue is regenerated, never patched) and
  authorization-bounded (detection autonomous; consequential mutation only under an
  AUTO_APPROVED-class plan entry in `proof/revitalization/repair_plan.json`);
- failure routing: same root cause reopens the corrective task; a new root cause
  creates a linked defect (Divergence-9);
- closure is evidence-only: S14 reconcile clean + S15 seal attached + board accurate;
  recurring drift reopens.

Commands: `run` (execute a cycle; writes receipts under `proof/revitalization/`),
`gate` (read-only chain verification; runs in CI), `selftest`, `write-board` (paste
the sealed cycle onto TASKS.md). Exit codes: run 0 closed / 1 defects open /
2 deferred; gate 0 sound / 1 violation / 3 no receipts yet.

## Project
- Android app **Darkith** + an offline web studio. Built on a phone in Termux via the
  **NT IX 7-step raw chain** (`aapt2 -> kotlinc -> d8 -> zip -> zipalign -> apksigner`).
- **Gradle is physically forbidden** (SPI-1: deadlocks the phone's RAM). Never run or suggest it.
- Kotlin sources: `app/src/main/java/com/darkith/transliaison/` (the ONE authoritative tree,
  reconciled into the repo key-free; 55 .kt files). `build.sh` and `res/`/`assets/` sit beside it
  under `app/src/main/`. There is no tree/ or tree_omega/ directory on disk any more — those were the
  forks, and they are gone.

## SPI invariants — POINTER
The law is in `DARKITH.md` (§19 law headings) and nowhere else. Do not restate it: a second
copy drifts, and a reader who trusts the copy treats a stale rule as binding.

Applicable law IDs: `SPI-2`, `SPI-3`, `SPI-4`, `SPI-6`, `SPI-8`.
Enforcing gates: `tools/source_inspector.py` (SPI-2, SPI-6), `tools/convergence_gate.py`
(SPI-3), `tools/stall_gate.py` (SPI-4), `tools/directive_core.py` (SPI-8).
Read them as data: `python3 tools/policy_block.py --dump`.

## Comment defects (resolved)
The original defect was **not** a stripped `/*` opener. It was a mangled **closer**
(a line of just `//` where `*/` belonged), in **2** files: `core/CssLite.kt:3`,
`core/SubstrateIngestor.kt:92`. `tools/kt_comment_scan.py` is a nesting/string-aware
Kotlin lexer; `tools/fix_unclosed_comments.py` repairs only proven-unclosed lines.
The working tree scans **0 defects**. Verify with `python3 tools/comment_audit.py`.

CI now **enforces** this class: `tools/syntax_gate.py` (the "kotlin syntax gate")
scans every tree root and fails on either `UNCLOSED` or `ORPHAN_CLOSE`. It does
not re-implement the lexer — it imports the one canonical `tools/kt_comment_scan.py`
(SPI-27). A stripped opener (`sed` removing `/*`) is exactly an `ORPHAN_CLOSE`, so
that failure mode can no longer reach the raw chain.

### The "19 files" briefing is CLOSED — do not re-issue it
A briefing claiming 19 files lost the opening `/*` and asking for the injector script
is **retired**, not pending. Re-measured 2026-12-16 against the bytes:
`proof/COMMENT_BLOCK_INTEGRITY.md`. 18 of 19 cited lines already opened a valid
comment; the 19th, `HomekeeperBridge.kt:282`, is live code
(`fun shellSetCwd(...)`), and injecting there would comment out 166 lines and
10 `@JavascriptInterface` methods with no error naming the cause. kotlinc confirms
0 `unclosed comment` and 0 `expecting a top level declaration` across all 19.
The ledger entry is `tools/closed_briefings.py` (id `comment-19files`); that gate
fails if the brief reappears on `TASKS.md` or `RESUME.md` without saying CLOSED.
The conversation seed that carried the briefing was replaced with a tombstone on
2026-12-16 so it stops replaying into every reset. If you see the briefing again,
read the ledger before acting on it — the work is done.

## Web studio (offline, no build step)
- `savf.html` — SAVF universal audit engine (`window.SAVF`).
- `app/src/main/assets/vendor/darkterm.js` — **DarkTerm**, a real POSIX-style shell in one
  file (the canonical copy; the studio embeds it byte-identically). Exposes
  `window.DarkTerm` (browser) / `module.exports` (node). `registerCommand(name, fn)`
  adds a builtin. `createSession()` returns a facade with `.exec(line)`.
- `app/src/main/assets/vendor/darktools.js` — handcoded dev toolkits layered on DarkTerm: `task` (task manager),
  `sync` (learnable synchronicity engine + deficit ledger + omega ladder), `tk`
  (toolkit host), `store` (persistence). Installed via `DarkTools.install(session, opts)`.
  `opts.fresh: true` reseeds tasks AND resets the sync engine.
- `app/src/main/assets/darkith_ui.html` is the SAME page as `darkith-inscriber.html` — a
  byte-identical mirror (the app ships the asset; the repo-root copy is for the browser).
  `tools/ci.sh` check D-2b fails the moment the two drift (NEVER #11).
- `darkith-inscriber.html` — the studio app. 4 inline `<script>` blocks:
  0 SAVF, 1 DarkTerm engine, 2 DarkTools, 3 studio layer. **The engine block must stay
  byte-identical to `app/src/main/assets/vendor/darkterm.js`**; re-embed after editing either.
- `darkith-omega-media-player.html` — the Ω **media player** (`window.DarkithMedia`, v1.1).
  Single file, offline, no build. Agnostic: plays whatever the engine decodes and takes any
  source — file, folder, drag/drop, paste, URL, m3u playlist, or a real device path via the
  `darkith` bridge (`fileRoots`/`fileList`/`fileRead`; the wire shapes in `DarkithBridge.kt`
  are the contract, honoured exactly). Ergonomic: keyboard (space/←→/j/l/`,`/`.`/`[`/`]`/`0-9`/
  m/f/p/c/v/e/n/b/s), tap + double-tap gestures, drag-drop, paste-to-add, fullscreen, fit modes
  (contain/cover/fill), speed ladder, frame-step, screenshot, A–B loop, bookmarks, subtitles
  (VTT/SRT, including device subtitles), queue with dedupe + sort, resume-where-you-left-off.
  Coupled: Media Session (lockscreen/headset, incl. position state), Picture-in-Picture, Remote
  Playback (cast), Wake Lock, Web Audio (visualiser + 6-band EQ), BroadcastChannel (cross-tab),
  localStorage (prefs/marks/history), `crypto.subtle` (sha256 provenance). Every capability is
  feature-detected and degrades honestly; a broken item is skipped, never a silent stall.
  Covered by `tools/boot_integrity_gate.py`, which boots `darkith-omega-omni-player.html`
  in a real DOM and asserts it publishes `DarkithMedia`. The standalone player harness was
  removed along with the superseded app pages.

## §36 THE Ω DEFAULT-APP SUITE — handcoded Android apps (binding, 2026-11-10)

The Operator is handcoding the Android default apps. Each app is ONE HTML file, offline,
no build step, exposing a `window.Darkith<Name>` namespace, tested by a DOM-shim harness
that executes the REAL script, and reachable from ONE surface (`darkith-omega-apps.html`).

| app | file | namespace | bridge families |
|---|---|---|---|
| Files | `darkith-omega-files.html` | `DarkithFiles` | `file*`, `fileRoots`, `storageGranted` |
| Player | `darkith-omega-media-player.html` | `DarkithMedia` | `fileRoots`, `fileList`, `fileRead` |
| Phone | `darkith-omega-phone.html` | `DarkithPhone` | `dial*`, `sys*` |
| Messages | `darkith-omega-messages.html` | `DarkithMessages` | `sms*`, `sysRequest` |
| Contacts | `darkith-omega-contacts.html` | `DarkithContacts` | `contacts*`, `dialNumber`, `smsCompose` |
| Camera | `darkith-omega-camera.html` | `DarkithCamera` | `camera*`, `mediaList`, `deviceResult` |
| Clock | `darkith-omega-clock.html` | `DarkithClock` | `clock*` |
| Launcher | `darkith-omega-apps.html` | `DarkithApps` | `version` |

- **THE TWO fileList CONTRACTS.** `DarkithBridge.fileList` answers `[{name,dir,size}]`;
  `HomekeeperBridge.fileList` answers `[{name,type,bytes,mtime}]`. `DarkithFiles.normEntry`
  normalises both, so the UI never depends on which host it runs under. Any new file
  consumer MUST go through `normEntry`/`normList`.
- **BINARY_REFUSAL.** `HomekeeperBridge.fileRead` refuses archives and dex with
  `ERROR: BINARY_REFUSAL` and caps text at 3 MB. The file manager surfaces that as a fact
  ("Binary file — not shown as text"), never as a failure to hide.
- **HONEST CAPABILITY.** No app fakes device access. A missing permission renders as
  "not granted" with a request affordance; a denied query returns an empty list plus the
  reason. `cameraCapture` answers `PENDING:<id>` and is collected by bounded polling of
  `deviceResult(id)` — it gives up and says so, it never hangs.
- **SPI-19, whole families.** `DeviceBridge.kt` adds dial/sms/contacts/camera/clock/media/
  notif/sys as COMPLETE families, forwarded through `HomekeeperBridge` so the JS namespace
  stays the single `darkith` object. Raw `android.*` only (SPI-13): zero `import androidx`.
- Covered by `tools/test_device_apps.js` (40), wired into `tools/ci.sh`. The separate Files
  harness went with the absorbed Files page; the file commander is now gated by
  `tools/boot_integrity_gate.py` (contract assertion on `darkith-omega-file-commander.html`)
  and `tools/test_suite_apps.js`.

## Multi-session gotcha
DarkTerm has one global command table, so app commands resolve their context **per
shell** via `sh._dtctx` (inherited by `fork`). Installing a second session must not
rebind commands to the first session's state.

## Shell sigil gotcha (important)
DarkTerm's lexer treats `#` as a comment start (POSIX), so `task add x #tag` **silently
loses the tag**. The canonical tag sigil is therefore `+tag` (e.g. `task add x +parser`),
which survives the shell. Both `+tag` and quoted `'#tag'` are accepted. Prefer `+tag` in
all docs, banners, suggestions and tests. Priority is `!N` (survives fine).

## Synchronicity engine (darktools.js `sync`)
- score = `sigmoid(w · x)` over 13 features; learns from **explicit** intent
  (`task do|focus|defer`) and **passive** evidence (`SyncEngine.observe` on every real
  command via `sh.onCommand`, wired in `install`). Working in a `+tagged` area credits
  the matching task and reinforces the tag.
- **Deficit ledger** (`DeficitLedger`): the engine never silently stubs and never injects
  a defect. Anything unsyncable (unattributable command, untagged task, dangling id,
  contradiction, unmet capability rung) becomes a named, deduped, actionable deficit.
  `sync deficits` lists them; `sync deficits resolve <id>` clears one.
- **Omega ladder** (`sync omega`): 8 measurable rungs; each unmet rung is auto-raised as
  a `rung` deficit. `deficits-clear` is scoped to non-rung deficits (else self-referential).
- Commands: `sync top|weights|why|signals|deficits|omega|claim|explain|reset`;
  `task add|list|do|focus|defer|tag|next|rm`.

## Verification
- `bash tools/ci.sh` — the one command that runs every suite, provider-neutral. Any CI
  (or a phone) calls this; vendor YAML is only a thin adapter around it. Exit 0 == green.
- `node tools/test_darktools.js` — 49/49 (tasks, explicit+passive learning, ledger, omega,
  tk host, persistence). `NODE_PATH=/tmp/node_modules node tools/test_inscriber.js` — 14/14
  (jsdom drives real Enter keydowns). Both are wired into `tools/ci.sh`.
- jsdom functional test needs `url:` set (localStorage rejects opaque origins).
- Serve: `python3 -m http.server 12000` in the repo root.

## Proof logs on disk
`proof_comment_audit.log`, `proof_darkterm.log`, `proof_toolkits.log`,
`proof/comment_premise_check.txt` (the 19-file comment briefing check, SPI-4).

## OMEGA reconciliation + compile proof (this session)
- **Canonical source tree**: `app/src/main/java/com/darkith/transliaison/` (build.sh layout),
  reconciled from all forks into the repo key-free. The old forks (tree/, tree.orig/,
  tree_omega/) are gone; DARKITH.md Part 2 records the reconciliation.
- **Compile proof (real, not grep)**: kotlinc 1.9.24, `-cp android-all-14.jar:apksig-8.1.1.jar:R-classes`
  -> EXIT=0, 0 errors, 0 warnings, 166 classes. android.jar stand-in: Robolectric
  `android-all-14-robolectric-10818077.jar` (137 MB). apksig: Google maven 8.1.1.
- **R.java** comes from `aapt2 link --java` (build.sh step 2) using `res/` — real, not stubbed.
- **Biggest defect**: W-034 Phantom Activity — `MainActivity`/`HomekeeperActivity` extended
  `Activity()` with no `import android.app.Activity`; ~90 cascading errors. Check imports when a
  base class is unresolved.
- **AndroidX residues stripped** (raw chain cannot see them): registerForActivityResult ->
  startActivityForResult; ContextCompat/ActivityCompat -> raw; FileProvider -> PackageInstaller
  (DarkithBridge) / null (HomekeeperBridge hkUri). Zero `import androidx` remain.
- **authored** (missing in every fork): `AndroidManifest.xml`, `res/`, `assets/` layout,
  `core/IRAuditor.kt`. **purged**: `ComposeEmitter` (HTML->Compose is closed by design; the live
  path is `IRBuilder`/`OmegaRenderer`).
- **Comment checker gotcha**: a naive `/* */` scanner false-flags Kotlin comments containing
  apostrophes (e.g. "renderer's"). Only kotlinc is authoritative (W-023).

## Dependency watching (darkbot — replaces the hosted service)
- `tools/darkbot.py` + `tools/deps.txt` are the source of truth. No vendor config.
  `tools/deps.txt` holds `<ecosystem> <name> <version>` (pypi|npm); `requirements-dev.txt`
  is GENERATED from it by `python3 tools/darkbot.py export` — never hand-edit that file.
- Commands: `report|check` (drift vs the public registry), `update` (bump pins),
  `export` (write requirements-dev.txt), `selftest` (offline, no network — in ci.sh),
  `digest <eco> <name> [ver]` (registry sha256 per artifact), `verify <file> <sha256>`.
- stdlib only: runs on the phone in Termux with no installs. Talks to PyPI/npm, never to a
  CI vendor, so changing code host does not touch it.

  ## Novelty hunting (the Fracture Scout — MUST #30)
  - `tools/fracture_scout.py` + `tools/fractures.txt` are the source of truth. No vendor
    config. `tools/fractures.txt` holds one line per query: `<source> <boolean expr> [weight]`,
    sources `arxiv|nvd|hn|github-issues|ietf|rss`. Edit that file to reconfigure the hunt.
  - Commands: `scan` (query every source, rank by novelty x unresolved-ness, write
    `proof/fracture_scout.json` + a markdown digest), `report` (read the last scan from disk,
    no network), `selftest` (offline, no network — in ci.sh).
  - "Non-naive" = a real boolean parser (parentheses, AND-before-OR, "quoted phrases") that
    produces DNF and fans out per each source's own dialect. A naive topic grep drowns in noise.
  - Scope is the DEEP web (APIs, defect registries, forums, standards trackers, feeds), never
    the dark web: the scout must stay gateable, and a fracture must have a checkable referent.
    A "fracture" is the corpus's own term (NT-V §XIX.15). The scout PROPOSES; the reality check
    ADMITS a survivor to the board as a NOVELTY row.
  - Cadence: `.github/workflows/fracture-scout.yml` (daily cron + `workflow_dispatch`); it opens
    a PR with the digest. stdlib only — runs on the phone in Termux with no installs.
- SECURITY (MUST #31): no credential in the tracked tree. `tools/secret_gate.py` is
    fail-closed — it scans every tracked (and `--staged`) file for token/key/private-key/
    URL-cred/generic-secret shapes and exits non-zero on any hit (no warn-and-continue). Run in
    `tools/ci.sh`. A finding is removed and ROTATED (a rewrite does not un-leak a token) or
    recorded in the gate's ALLOW with a reason. A security fix is never silent:
    `tools/security_alert.py push` opens ONE dedup'd issue (labels `security`, `critical`) and
    GitHub pushes it to the Operator's device app. Autofix of a reversible, well-understood
    security gap needs no permission — the push notice is how it is reported.
  - The git remote is TOKEN-FREE (`https://github.com/...`, no `user:token@`): the credential is
    supplied at run time by a git credential helper that reads `$GITHUB_TOKEN`, so no secret is
    written to `.git/config`. Never paste a token into a remote URL or a tracked file.
- `.github/workflows/auto-merge.yml` is the thin GitHub adapter: tests (tools/ci.sh) then
  merges a dependency PR (Dependabot and darkbot authors). The bot's own bumps are tested
  and committed directly, because a PR opened with GITHUB_TOKEN never triggers a second
  workflow run (approval-required state) — the recursion trap. No PAT, no pull_request_target.

## §19 ANTI-DIVERGENCE LAWS — POINTER ONLY
The law is in `DARKITH.md` (Part 2, §19) and nowhere else. Do not restate it here: a second
copy drifts from the first, and a reader who trusts the copy treats a stale rule as binding.
Read the canonical text at the law heading, and the machine-readable projection:

```
python3 tools/policy_block.py --check     # parses, fresh, ids unique, gates resolve
python3 tools/policy_block.py --dump      # the law rows, as data
```

Applicable law IDs for this section: `NEVER #11`, `NEVER #12`, `NEVER #13`, `MUST #10`,
`MUST #11`, `MUST #12`, `MUST #13`, `SPI-12`, `SPI-13`, `SPI-14`, `SPI-15`.
Enforcing gate: `tools/fork_integrity_gate.sh` (the executable form of §19) and
`tools/law_gate.py` (proves every declared law names a gate that exists).

## The gate (run before declaring any tree current)
```
KOTLINC=/path/to/kotlinc tools/fork_integrity_gate.sh \
  app/src/main/java/com/darkith/transliaison \
  /path/to/android-all.jar  /path/to/apksig.jar
# PASS: all §19 laws held.  (SPI-12/13/14 + MUST-11 compile)
# Without kotlinc/android.jar it now FAILS (never a vacuous PASS); pass --no-compile
# to record the skip explicitly, and delivery_gate.sh then forces L-07/L-10 OPEN.
# CI provisions the toolchain with: bash tools/fetch_toolchain.sh
```

## §20 DELIVERY GATE — the loophole registry (pointer)
The law is `NEVER #14`, `MUST #14`, `SPI-16` in `DARKITH.md`. Read them there; this section
records only how to invoke the gate and what the registry contains.

Enforcing gate: `tools/delivery_gate.sh`. Its registry names all 19 loopholes: L-01 manifest-version,
  L-02 apk-version, L-03 self-report, L-04 artifact-built, L-05 artifact-signed,
  L-06 artifact-aligned, L-07 fork-singularity (§19), L-08 bridge-contract, L-09 asset-parity,
  L-10 currency, L-11 registry-nonempty, L-12 one-surface, L-13 no-doc-dup, L-14 family-whole,
  L-15 signer-identity, L-16 arsc-stored, L-17 native-tools, L-18 install-gate,
  L-19 runtime-render. `--source-only` records the
  APK-dependent checks as named SKIPs on a box with no APK, never a silent pass.

## Version truth (never guess again)
- Truth is AndroidManifest.xml: versionCode=4, versionName=2.1.0-omega. Bridge VERSION=hk-bridge-53.
- One version of record: VERSION.json. `python3 tools/stamp_versions.py` stamps it into every
  terminal surface (darkterm/darktools/termkit/savf/fused pages); `--check` fails if any drifts.
- The app self-reports: `darkith.apkVersion()` -> "bridge=... pkg=... (code)".
- On device: `pm dump com.darkith.transliaison | grep -E 'versionName|versionCode'`.
- From the APK: `aapt dump badging <apk> | grep ^package`.
- DARKITH.md records the current build + the delta vs what is installed.

## Build + deliver (this environment)
```
# build (real APK; android-all.jar works as the aapt2 -I jar too)
ANDROID_JAR=/tmp/android-all.jar R8_JAR=/tmp/r8.jar \
  KOTLINC=/tmp/ktc/kotlinc/bin/kotlinc KOTLINC_XMX=4g bash build.sh . Darkith com.darkith.transliaison
# gate (must print DELIVERED)
KOTLINC=/tmp/ktc/kotlinc/bin/kotlinc tools/delivery_gate.sh . app-signed.apk \
  /tmp/android-all.jar /tmp/apksig.jar
```
Toolchain got: aapt2/zipalign/apksigner via `apt install aapt android-sdk-build-tools`;
d8 via R8 jar (`dl.google.com/dl/android/maven2/com/android/tools/r8/8.2.42/r8-8.2.42.jar`);
kotlinc 1.9.24 (JetBrains zip); apksig 8.1.1 (Google maven). `tools/fetch_toolchain.sh`
provisions all of it into `.tools/` (gitignored) so CI can run the real compile proof.
  - CI FAILS (not skips) when `.tools/` is absent: `ci.sh` forces FAILED=1 so a skipped compile
    proof can never look green. To run CI here, provision `.tools/` first — `bash
    tools/fetch_toolchain.sh`, or symlink an existing cache (`kotlinc`, `jdk-17.0.12+7`,
    `aapt2d`, `apksig.jar`, `android-all-14-robolectric-10818077.jar`). Then L-07/L-10 close.
  - Do NOT run two `kotlinc` compile proofs at once: each takes `-J-Xmx2g`, and two concurrent
    JVMs starve memory and emit spurious `unresolved reference` errors that look like real
    defects. Serialize (let the background CI finish before a manual gate run).

## WHERE THE SCROLLBACK LIVES (recover any prompt the app won't scroll to)
The GUI cannot always scroll back. The full event history is on disk:
- `/var/openhands/conversations/<conversation_id>/events/event-NNNNN-*.json` (one file per event)
- Also mirrored at `workspace/conversations/<conversation_id>/` (TASKS.json + observations).
Extract every user prompt in order:
```
python3 - <<'PY'
import json,glob,os
d=sorted(glob.glob('/var/openhands/conversations/*/events'))[0]
for p in sorted(glob.glob(d+'/event-*.json'),key=os.path.basename):
    e=json.load(open(p))
    if e.get('source')!='user': continue
    lm=e.get('llm_message') or {}
    t='\n'.join(c.get('text','') for c in (lm.get('content') or []) if isinstance(c,dict))
    print(e['timestamp'], t.strip()[:200])
PY
```
The schema: each event = {id,timestamp,source,parent_id,llm_message,kind}; the user text is
`llm_message.content[].text`. `TASKS.json` in the same dir is the agent's last task list.

## §21 CIRCADIAN + ONE-SURFACE (binding)
- The Operator's time is Asia/Manila (UTC+8). Report local time, never machine UTC.
  "N hours back" = N hours before the WAKE MARKER (first event of the active block), not the clock.
  Wake marker 2026-11-17 = 16:56 MN. Anchor must be stated so it can be falsified (MUST #15).
- ONE SURFACE (NEVER #15): never scatter delivery across many links. The delivery is ONE hub URL
  that lists every artifact with `download` + attachment serving (MUST #16, SPI-17).
  Hub = `dist/index.html`; regenerate with `tools/pack_delivery.py` when artifacts change.
- The hub shows version + gate status + sizes + hashes so the Operator verifies before installing.

## §22 DEDUPLICATION + IDEMPOTENCY (binding)
- ONE DOCUMENT (NEVER #16): DARKITH.md is the single canonical record (version + reconciliation +
  deficits + laws). Never fork it. Served/zipped copies are GENERATED by tools/pack_delivery.py.
- IDEMPOTENT (MUST #18): pack_delivery.py has no wall-clock, no self-hash, deterministic zip
  timestamps. Re-run -> byte-identical. Prove idempotency by running twice and diffing.
- Consolidation (SPI-18): tools/consolidate_docs.sh merges overlapping docs; refuses to delete
  unless the canonical doc already holds every law. Idempotent (2nd run is a no-op).
- UNIVERSAL KB INDEX (MUST #29): the readable knowledge-skill base is indexed, not scattered.
  tools/kb_index.py generates docs/INDEX.md (human) + docs/kb_manifest.json (machine) from the
  tracked bytes, in the repo's own registers — A-apparatus (root governance), B-knowledge
  (docs/** corpus), C-skillbase (root web apps), D-asset (app assets), E-evidence (proof/),
  F-config (dependency manifests). The registers are the repo's invariant A∧B∧C∧D applied to the
  filesystem: apparatus separate from content (B), one retrieval surface (C), one canonical copy
  (D). The gate (SPI-15) fails if the index is stale, a readable file is unfiled, two files share
  a hash without a declared mirror (NEVER #11/#15/#16), or a declared mirror has drifted.
  Deterministic: re-running yields byte-identical output (MUST #18).

## §23 NO STALLED DEFICIENCY — POINTER
The law is in `DARKITH.md` and nowhere else. Do not restate it here.

Applicable law IDs: `NEVER #17`, `MUST #19`, `MUST #20`, `SPI-19`.
The operational consequence, which is all this section should carry: a named deficiency is
either closed or descoped in writing before the next delivery, a partial method family is
itself a named entry, and proof is the artifact (the symbol in the compiled dex, the green
gate, the changed hash) — never the source alone.
Enforcing gates: `tools/law_gate.py`, `tools/delivery_gate.sh`.

## §24 TREE INTEGRITY + RECONCILIATION (binding)
- ONE TREE (NEVER #18): exactly one authoritative source tree may exist. Once three existed
  at once (`tree`=50 .kt, `tree.orig`=50, `tree_omega`=55). Measured `tree` vs `tree_omega`:
  of the 50 common files, 39 identical and 11 divergent (`proof/FIELD_REPORT_THIS_TAB.md`);
  `tree_omega` also held 5 files `tree` lacked. (This is a different comparison from the
  earlier 6-fork union in DARKITH.md Part 2, where 6 files diverged — do not read the two
  counts as the same measurement.)
  They are reconciled now: the ONE tree is `app/src/main/java/com/darkith/transliaison/`
  (55 .kt), and the forks are deleted. §19/SPI-12 enforces that no second tree reappears.
- NO DISK-ONLY SOURCE (SPI-20): the app source may not live only on the ephemeral VM disk.
  When this rule was first checked, the canonical repo tracked ZERO of the 55 app .kt files.
  A recycled VM would have lost the app. Reconcile the tree into the repo, key-free, before
  any other work.
- COORDINATE INDEX (MUST #21): every tree gets an addressable index, generated from the bytes,
  not from prose: `tools/tree_index.py <root> [--json f] [--tsv f]` emits file, tier, package,
  every declaration + line, external namespaces, and in-tree deps. Deterministic, so two runs
  diff clean and drift is visible. A tree you cannot enumerate is a tree you cannot account for.
- REPACK LAW (SPI-21): any step that re-zips the APK MUST keep `resources.arsc` and `lib/*.so`
  STORED. Re-adding them to a `ZIP_DEFLATED` archive silently compresses them; Android 11+
  (API 30) mmaps them in place and the installer then fails with a bare "App not installed".
  build.sh step 5 had this defect; proven by running the old logic (DEFLATED) vs new (STORED)
  on the real base.apk. Verify per-entry compression after every repack.
- SCANNER IS NOT A PARSER (W-023 restated): a comment scanner must track string/char literals
  and nested block comments, or it misreads `val t = "*/*"` as an open comment. Only kotlinc is
  authoritative for syntax.
- CLASSIFY ERRORS (SPI-22): before fixing source, classify the compile log. 147 errors here were
  almost all `unresolved reference android` — the classpath lacked `android.jar`, not a source
  defect. Fixing source would have been motion, not progress.

## §25 DELIVERY RECORD — API 30 install fix + pre-run evidence (2026-11-17)
- INSTALL DEFECT FIXED (both shipped APKs): `resources.arsc` and `lib/*.so` were
  DEFLATED, so Android 11+ refused the install ("App not installed"). Repacked
  STORED, `zipalign -f -p 4`, re-signed with the SAME release identity
  (`CN=Darkith Release`). `build.sh` step 5 preserves STORED; `tools/ci.sh` gates
  every `delivery/*.apk`. Real bytes, not claims:
  `darkith-homekeeper-debug.apk` 16,377,082 B `2ea7e1dd…`; `darkith-forged-proof.apk`
  987,679 B `ec17b014…`.
- PRE-RUN (not inferred): `build/omega/ui-test.py` in headless Chromium at 360x800
  -> **OMEGA-UI 26/26 PASS**, 0 console errors, no overflow, in-app browser loads
  its frame. `savf.py selftest` -> ok; in-page SAVF self-test -> 9/9, 0 errors.
- TWO-TAB CONVERGENCE (§0b): `tools/sync.sh` + `tools/converge.sh` proven by a
  real divergence (two tabs, both commits survived, linear history).
- SOURCE ENCODING (fixed): `savf.py` used to read every file as strict UTF-8, so a
  file CPython runs fine — a UTF-8 BOM, or a PEP 263 `coding:` cookie for any
  non-UTF-8 codec — drew a false PARSE finding and flipped the verdict to LIED.
  Both surfaces now decode as CPython does: `savf.py` via `tokenize.open`; the
  browser core via a PEP 263 decoder (BOM, cookie on line 1 or 2 with line 2 only
  when line 1 is blank or a comment, name normalization, a strict ASCII path, and
  `TextDecoder` otherwise). Gate `7/7 encoding` in `build/verify.py` holds
  `savf.py` + the JS core to `ast.parse` over a 12-file corpus.

## §26 DELIVERY RECORD — forensic remediation + hub-generation rule (2026-11-17)
- FORENSIC REMEDIATION (P1–P5). The "vacuous green" family is closed by making each law an
  EXECUTABLE gate (SPI-15), not a note. Nothing here is asserted; every line is a gate result.
  - P1 vacuous green: `tools/fork_integrity_gate.sh` MUST-11 now FAILS CLOSED when kotlinc or
    android.jar is absent (it used to print `SKIPPED` and exit 0). `--no-compile` records the
    skip explicitly. `tools/delivery_gate.sh` forces **L-07** and **L-10 OPEN** whenever the
    compile proof was skipped (12 OPEN, `REFUSED`, exit 1). `build/verify.py` battery returns
    True/False/**None** so a missing playwright is a SKIP, not a FAIL. Proof: with no toolchain
    `tools/ci.sh` exits 1; with `.tools/` present the compile runs for real.
  - P2 gates were notes: `tools/ci.sh` now runs the §19 gate (compile proof), the delivery gate,
    the bridge-contract audit, `consolidate_docs.sh --check`, `doc_path_gate.py`, and the
    darktools/inscriber JS suites. `tools/fetch_toolchain.sh` provisions the raw-chain compilers
    (kotlinc 1.9.24, android-all-14, apksig 8.1.1, aapt2) into gitignored `.tools/`.
  - P3 doc drift: `tools/doc_path_gate.py` resolves every path cited in AGENTS.md/DARKITH.md/
    RESUME.md against `git ls-files` -> PASS. AGENTS.md reconciled: the old tree/ -> the
    one app tree, `tools/app/*` -> `tools/*`, bridge VERSION `hk-bridge-50` -> `hk-bridge-52`,
    registry 11 -> 19 loopholes (L-12..L-17 restored, L-18 install-gate and L-19 runtime-render
    added since).
  - P4 one tree: the fused `darkith forge.html` is now GENERATED and gitignored (F6 source-of-
    truth fixed in `build/refresh-host-artifacts.py`); the asset `savf.html` was renamed to `app/src/main/assets/savf_core.html`,
    removing the basename collision with root `savf.html`; `tools/ci.sh` D-2 now fails on ANY
    divergent same-basename copies (was a hardcoded name list) and D-2b guards the
    `darkith_ui.html` <-> `darkith-inscriber.html` mirror.
  - P5 hygiene: 11 zero-reference tracked files removed; the agent session-memory file untracked (its `.openhands` directory is gitignored now).
  - Real bytes: `kotlinc clean: 0 errors, 55 files` (`proof/kt_compile_proof.txt`);
    `proof/comment_19files_proof.txt` shows 0/19 unbalanced — the 19-file "unclosed comment"
    briefing did NOT match the bytes (the line numbers came from a stale fork), so no `/*` was
    injected. The compile is the proof, not the premise.
- HUB-GENERATION RULE (binding — extends §21 ONE SURFACE):
  - The hub is `dist/index.html`, GENERATED by `tools/pack_delivery.py` (its step 5/5). Never
    hand-edit it; regenerate it when artifacts change. Generation is IDEMPOTENT (§22): no
    wall-clock, deterministic, re-run -> byte-identical.
  - `tools/pack_delivery.py` also emits `dist/SHA256SUMS.txt`, the meta manifest, the source
    zips, and the transcript — the hub links them as forced downloads.
  - `tools/delivery_gate.sh` L-12 (one-surface) ENFORCES the rule: with no `dist/index.html`
    that lists every artifact as a forced download, L-12 is OPEN (delivery is fragmented,
    NEVER #15). The hub shows version + gate status + sizes + hashes (SPI-17) so the Operator
    can verify before installing.

  ## §27 DELIVERY RECORD — the one-shot installer + native-lib packaging (2026-11-17)
  - THE CORE DEMAND: a single, self-contained "build & install" entrypoint that builds
    the whole Keeper Forge tree with the raw 7-step chain and installs it, so the
    Operator can drop Termux after one command. It was REFERENCED but absent: three
    packagers (`make-repo-zip.py`, `make-bundle-zip.py`, `refresh-host-artifacts.py`)
    read `delivery/darkith-one-shot.sh`, and no file wrote it. Verified against the
    bytes (git ls-files, all refs, on-disk): zero `.apk`, zero one-shot, no `delivery/`.
  - FIX (both, executable, not notes):
    - `build&install.sh` (repo root, tracked): the Operator's entrypoint. Provisions the
      raw chain (`tools/fetch_toolchain.sh`), stages the child-forge engine inputs
      (`tools/stage_engine_inputs.sh`), runs `build.sh` (the 7-step chain), then installs
      via `termux-open`/`pm`. Gradle-free (SPI-1).
    - `build/make-oneshot.py` -> `delivery/darkith-one-shot.sh`: the SAME flow as ONE
      self-contained file (sh header + `__DARKITH_PAYLOAD_BELOW__` + ZIP payload). It
      extracts itself, verifies its own payload sha256, provisions, builds, installs.
      Idempotent; `--check` proves the payload matches the tree.
    - NATIVE-LIB DEFECT: the built APK shipped NO `lib/`, so the on-device forge would
      throw ToolFailure("libaapt2.so missing") at runtime. `build.sh` step 5 now packages
      `jniLibs/<abi>/*.so` as `lib/<abi>/*.so`, STORED (extractNativeLibs=true -> mmap+exec).
  - PROOF (real bytes): the one-shot was RUN end-to-end. `--build` printed the full
    1/7..7/7 chain ok, `apksigner verify` v2=true v3=true, `api30 gate ok`, and published
    a 7,992,419 B APK. `delivery_gate.sh` on it: **L-09 CLOSED, L-17-native-tools CLOSED**,
    L-04/05/06/15/16 CLOSED; only L-12 (the generated hub) OPEN. `proof/oneshot_proof.txt`.
  - GATES FAIL CLOSED (anti-lying, §26 spirit): `tools/ci.sh` now gates the one-shot
    (`build/make-oneshot.py --check`) and the entrypoint (`build&install.sh` exists, valid
    bash, Gradle-free). Removing the one-shot -> both gates FAIL and CI: FAIL; restoring
    -> PASS. A delivery APKs that lack lib/*/libaapt2.so fails L-17. Verified.
  - KNOWN-REMAINING (named, not hidden): L-12 one-surface OPEN — the hub `dist/index.html`
    is generated by `tools/pack_delivery.py` from the ONE tree `app/` plus the root docs
    (`DARKITH.md`, `AGENTS.md`, `RESUME.md`, `build.sh`), all of which ARE in the repo, so the
    hub is now reconstructable (`python3 tools/pack_delivery.py`). The legacy `make-bundle-zip.py`
    path is unreconstructable without the old forks. That is the next surface, not this one.

  ## §28 DELIVERY RECORD — install-vs-render audit + launch-crash fix (2026-11-17)
  - THE QUESTION: "after the package installer installs it, does the runtime UI actually
    render?" The install chain and the render chain are DIFFERENT laws. Install success
    (Zygote forks, system_server/AMS+WMS schedules, installer's v2/v3 + STORED + alignment
    checks pass) does NOT imply the Activity starts or paints. Both were audited here.
  - INSTALL LAWS — verified on the shipped APK (real bytes, not claims):
    - apksigner verify: v2=true v3=true. zipalign -c -p 4: OK.
    - resources.arsc + lib/*.so STORED (API30 mmap law). `delivery_gate.sh` on it:
      L-04/05/06/09/16/17 CLOSED.
    - "App not installed" is an INSTALL-chain symptom (signature / arsc compression /
      alignment / minSdk), not a render symptom. All four are green here.
  - RENDER LAWS — what actually paints when the icon is tapped:
    - MainActivity is a WebView host: `setContentView(R.layout.activity_main)` then
      `loadUrl("file:///android_asset/darkith_ui.html")`. Verified against the APK:
      `res/layout/activity_main.xml` + `resources.arsc` carry `layout/activity_main`
      (0x7f030000) and `id/webView` (0x7f020000) — both resolve, so no Resources.NotFound.
    - All manifest-named classes are in classes.dex: MainActivity, HomekeeperActivity,
      core.OmegaActivity, AegisReaper, WifiDirectBroadcastReceiver, DarkithBridge.
    - The asset is byte-identical to what was rendered: `assets/darkith_ui.html` sha
      e0d30f0c (224,224 B) == source. Headless Chromium on the asset: **0 console
      errors**, real painted DOM (editor + terminal + audit widgets, 3067 chars of text).
  - LAUNCH-CRASH DEFECT FOUND AND FIXED (render-fatal on Android 7-10):
    `AegisCircuitBreaker.checkAndRollback` called `getHistoricalProcessExitReasons`
    (API 30) UNGUARDED inside `MainActivity.onCreate`, BEFORE `setContentView`. minSdk is
    24, so on Android 7-10 that throws NoSuchMethodError and the launcher dies before the
    UI paints — invisible to any static resource check. Fixed with a
    `Build.VERSION.SDK_INT >= R` guard (import android.os.Build added).
    PROOF in the dex: disassembly shows `sget SDK_INT` -> `const 16, #30` -> `if-lt`
    branching PAST the `getHistoricalProcessExitReasons` invoke. On <30 the call is skipped.
  - GATE (fail closed, SPI-15): `tools/api_level_gate.py` fails when a curated high-API
    symbol appears in a file with no SDK_INT guard. Wired into `tools/ci.sh`. Verified:
    PASS on the fix, FAIL on the reverted buggy form. A launch crash of this class can no
    longer ship green.
  - STILL UNPROVEN (named, not hidden): a REAL device/emulator launch. This sandbox has no
    adb, no emulator, no /dev/kvm, so "Zygote forks and the window paints on a device" is
    not physically provable here. What IS proven: the APK installs, the classes resolve,
    the resources resolve, and the exact shipped HTML renders with 0 console errors.
  - COSMETIC (not a crash): no launcher icon ships (manifest has no android:icon) -> blank
    icon, correct label "Darkith". Named, not hidden.

## §29 THE BOARD IS A FILE (binding)

`TASKS.md` is the durable board and the read-first artifact alongside this file and
`DARKITH.md`. The in-session task tracker lives at `/workspace/conversations/<id>/TASKS.json`
and is wiped with the VM — it is not a board. On 2026-11-17 the only surviving board held the
`P1–P7` remediation pass and the omega vision (sensing core, one specialist app per developer
domain) had zero hits anywhere durable. Rule: any task, gap, or objective the operator names
is inscribed in `TASKS.md` in the same turn it is named, with a status and evidence.
`tools/board_gate.py` enforces it in CI (a `done` row with no evidence, or a row citing a
path that does not resolve, fails the gate). An item not in the board is a defect in the board.

## §30 THE SYNCHRONY BYLAW (binding, 2026-11-18)

Synchrony IS time tracking, and it is hardcoded into every app and every bot as GENERATED
code — never hand-written per surface. `build/gen_synchrony.py` emits the clock
(`build/gen/omega_time.js` for the browser, `build/gen/omega_time_runtime.py` for bots);
`build/inject_synchrony.py` injects it into every surface under
`app/src/main/assets/*.html` and stamps a live clock readout into each. The studio editor's
`saveDoc` stamps every save with a diachronic ISO key (`YYYY-MM-DDTHH:MM:SS+08:00`) so
documents sort by time; re-saving replaces the header, never accumulates. Bots route output
through the generated clock (`tlog`) so their logs carry the time. Zone is Asia/Manila
(UTC+8) everywhere. `tools/synchrony_gate.py` enforces all of it in CI (a surface with no
clock, or a hand-edited runtime, fails). Law: DARKITH.md §31 (MUST #23/#24/#25, SPI-25).

## §31 NO LAW IS A NOTE (binding, 2026-11-18)

`tools/law_gate.py` FAILS on any `[NOTE: not yet gated]` marker. Every declared
NEVER/MUST/SPI must name an executable gate that exists on disk. If a law cannot yet be
gated, the answer is to build the gate, not to annotate the law. The three laws that were
notes (MUST #15 circadian, MUST #16 forced download, NEVER #17 no-stalled-deficiency) now
have gates: `tools/circadian_gate.py`, `tools/download_gate.py`, `tools/stall_gate.py`.

## §32 CONVERGENCE, COUPLING & REAL-TIME BOARD (binding, 2026-11-18)

Two agents run in parallel; their outputs must CONVERGE in the repo, and the comparison must
be executable, not asserted. `tools/convergence_gate.py` derives the clock, the circadian
phase and the working tree through two independent implementations each and fails on any
divergence (proof -> `proof/convergence.json`). When the board changes, push it in the SAME
action with `tools/board_pulse.sh` (writes `proof/board_pulse.json` as the parallel-worker
ping; `--check` is gated in CI) — never leave the board as a private local view. The clock
AUTOCCOUPLES the edge device's own hardware system time to the global clock and reports
whether the device's zone agrees with the Operator's; every session BOOTS timestamp-aware and
records its boot instant, the user's last activity, and the circadian phase of each
(`tools/synchrony_pulse.py` -> `proof/synchrony_pulse.json`). Law: DARKITH.md §32 (MUST
#26/#27/#28, SPI-26).

## §33 THE SOURCE INSPECTOR & HOMEOKINESIS (binding, 2026-11-10)

`tools/source_inspector.py` is the logical trial examiner: it puts the SOURCE on trial the
way `tools/delivery_gate.sh` puts the ARTIFACT on trial. It carries a registry of 10 named
charges (unclosed comment, foreign `androidx.` import, `!!` assertion, stub `TODO`, swallowed
exception, trailing whitespace, missing final newline, conflict marker, hardcoded secret,
duplicate node function). Every charge is tried on a POSITIVE case (must catch the defect)
and a NEGATIVE case (must not flag clean code); a charge that fails either is a MISTRIAL and
stops the run — because a gate that cries wolf is a broken gate (W-040, §20). The lexer is
the ONE canonical `tools/kt_comment_scan.py` and the closer-restorer is the ONE
`tools/fix_unclosed_comments.py`; the inspector IMPORTS them, never forks them (SPI-27,
NEVER #11).

The equilibrium it enforces is HOMEOKINESIS, not homeostasis (MUST #32). A static tolerated
level is STASIS — the metastatic, autoimmune, carcinomalous malefactor the Operator named.
So the model is a RATCHET: the high-water mark per escrow class may only ever move DOWN; any
class above its HWM is a net addition of debt and FAILS; debt that does not flux downward for
5 deliveries is FORCE-DEGRADED to a blocker; a rise is permitted only by a recorded,
reasoned `--justify` waiver (an apoptotic exception). `source_inspector.py trial` proves the
four ratchet laws on a deterministic simulation, so the claim is executable, not asserted.
The verdict reports the CLEARANCE FLUX — health is the RATE of clearance, not the level.

Severity is the sentencing policy: BLOCKER (fails always), ESCROW (gated as a regression
against the HWM), COSMETIC (autofixed; fatal only with `--fail-on-fixable`). The bounty is
one scalar weighted 100:1:0.1. Commands: `trial` (calibrate + prove), `inspect` (verdict),
`fix` (autofix reversible charges, idempotent), `ratchet` (advance the setpoint one
delivery), `report`. Law: DARKITH.md §33 (NEVER #19, MUST #32/#33, SPI-27, W-048).

## §34 SAVF UTILITY HARDENING + CROSS-SURFACE PROOF (2026-11-18)
SAVF (`savf.py` CLI + `savf.html` offline webapp) is the utility this section governs: a
zero-dependency Python source auditor whose verdict names the rule/fact/computation behind
it. It is a TWO-SURFACE product — the CLI and the browser core must agree byte-for-byte, and
its seals must be portable between them. Verified this session by PRE-RUN, not inference:

- BROWSER BATTERY (real engines, `file://`, network blocked): `build/verify.py` [3/7] now
  runs because playwright is installed (chromium + firefox + webkit). `savf.html` (and the
  fused pages) load with **0 console errors, 0 page errors, net=0**. This was SKIP before —
  install the browsers (`python3 -m playwright install chromium firefox webkit`) to arm it.
- DIFFERENTIAL FUZZ (the strong parity proof): 1200 randomized sources (imports, stubs,
  markers, phantom attrs, swallow, taut asserts, BOM, CRLF, latin-1 cookie, syntax error,
  empty) scanned through the page's OWN contract — `SavfScan.scanBytes(path, bytes, opts)`
  with `window.SAVF_STDLIB` / `SAVF_STDATTRIB` — matched `savf.py scan` **1200/1200**, no
  divergence. Reproduce the surface: extract those two maps from `savf.html` and call
  `scanBytes` exactly as `runAudit()` does. (Passing an empty stdlib map is a HARNESS BUG,
  not a product bug — every stdlib import then reads as phantom.)
- CPYTHON REFERENCE: deep nesting (parens, indentation) and long binop chains agree with
  `compile()` on all three surfaces. CPython's real paren limit is 200 (201 -> SyntaxError);
  the JS core's `bracketDepth > 200` cap is CALIBRATED to it, not arbitrary.
- CRYPTO INTEROP (byte-identical): `SavfAudit.canonJson` == `json.dumps(sort_keys,separators)`;
  `SavfAudit.sealOf` == `hashlib.sha256(canon)`; `SavfHash.sha256Text` and
  `hmacSha256Text` == Python `hashlib`/`hmac`. A contract lock sealed in the browser verifies
  in the CLI and vice versa. Do not change one hasher without the other.
- FAIL-CLOSED VERDICT: garbage/missing phi states -> REVIEW (never PASS); `verdict` returns
  PASS(0)/REVIEW(2)/BLOCKED(3). Ledger is strict (kinds D/N/R/W/C/A/U).
- UI: 7 tabs (audit/gates/axis/ledger/freeze/self/help), no horizontal overflow at
  320–1440px, keyboard-focusable, theme toggle persists. Contrast passes AA in light+dark
  (the `.btn.pri` gradient is dark blue→purple with white text; a naive probe that ignores
  `background-image` will falsely flag it).
- RUNNING STATE: the tool writes its lock/manifest to the CWD (`.savf/`), by design —
  `build/savf-cli-test.py` asserts the repo root stays clean. `.savf/` is now gitignored.
  NEVER run `savf freeze`/`manifest create` with CWD = repo root, or CI's savf-cli test fails
  on the leftover `.savf/`.
- GATES: `build/verify.py` (7 checks incl. battery) and `tools/ci.sh` (45 gates) both PASS.
- TERMINAL SURFACE (Termkit `savf` builtin): defined ONCE in `build/build-forge.py`
  (`TERMINAL_BUILTIN`) and injected into the fused page between `/* SAVF-TERM:START|END */`.
  It calls `globalThis.SavfTruth.auditSource`, so the verdict printed in the terminal is
  the verdict the page and the studio give. Its EXIT CODE mirrors `savf.py`'s
  `EXIT = {PASS:0, REVIEW:2, BLOCKED:3, LIED:4}` — never collapse non-PASS to 1, or `$?`/
  `&&`/`||` in the terminal stop agreeing with the CLI on the same file. Verified in-browser:
  10/10 rule-exact vs `savf.py scan --json`, 6/6 exit-map match.
- ONE-SHOT: `delivery/darkith-one-shot.sh` = bash header + raw ZIP payload after the
  `__DARKITH_PAYLOAD_BELOW__` line. It is NOT valid bash end-to-end (`bash -n` fails on the
  binary tail by design); the header `tail`s the payload out and checks its sha256. On a host
  without the Android toolchain it fails HONESTLY (`apksigner missing`), never fakes a build.
- DUAL-REGISTER HELP: `help` (and `help beginner|novice|novices`) prints the beginner
  register; `help dev|developer|expert|ai|full` prints the developer register; `help CMD`
  stays the one-line `HELP` table; unknown args print an honest error (exit 1). Both
  registers are defined ONCE in `build/build-forge.py` (`HELP_BEGINNER` / `HELP_DEV`) and
  injected between `/* DUAL-HELP:START|END */` over the pristine `HELP_ANCHOR`. Rebuild
  restores `HELP_ANCHOR` first (`restore_dual_help`), so the injection is idempotent.
  LAW: every sample command + expected output in the help is PROBED from the live shell,
  never invented — a first draft claimed `test` runs the battery (it is the POSIX predicate;
  the battery is the `test` CHIP / `TermKit.selftest()`) and that `f(){ return N; }` sets the
  status (it is the LAST command's; a bare `return N` yields 127). Probe before you document.
  The developer register also carries the INVARIANT DEBUGGER (the fixture battery) and the
  FRACTURE CLOSURE (each Linux divergence, its closed form, why it is correct here).
- PARITY GATE (armed, `tools/savf_parity_gate.py`): the durable form of the differential
  proof above. It runs `savf.py` and drives `savf.html` through playwright/chromium and FAILS
  if the two ports disagree on any verdict (all-hard-fail, all-soft-fail, marginal cases) or
  any chart sign (3 charts × 3 axes × 2 moves). Wired into `tools/ci.sh` after the version
  surface gate. Skips loudly only when no browser is present. Run it after ANY change to the
  verdict rule, the chart table, or a hash helper — it is the cheap guard against one port
  drifting from the other.
- THIS SESSION re-verified, by pre-run: selftest 9/9; SHA-256 js==hashlib on 5/5 inputs
  (incl. empty + unicode); `fExp`/`gLog` exact inverse (max err 4.4e-16); freeze→check-freeze
  detects tampering (exit 1); HMAC `manifest create/verify` verifies clean and rejects a
  tampered artifact (exit 1); `scan` on stub/binary/non-UTF8 inputs returns honest findings
  with correct exit codes and no traceback; browser UI renders 0-error at 360–1280px in both
  themes with no horizontal overflow.

## §35 CLIENT-COUPLING UPDATE WATCHER (binding, 2026-11-18)
- THE GAP THIS CLOSES: nothing tracked whether the installed copy was stale against the live
  remote. The app could read its own version (`darkith.apkVersion()`) but never compared it to
  anything, and no version manifest existed for a client to read. Now: `VERSION.json` is the
  manifest of record; `build/updater.js` compares installed-vs-remote and alerts.
- INJECTED AT BUILD TIME, IDEMPOTENT: into the fused page by `build/build-forge.py`
  (markers `/* UPDATE-WATCHER:START|END */`) and into the app surface
  `app/src/main/assets/homekeeper.html` by `build/inject_updater.py`. BOTH strip before
  inject. TRAP (cost a debug cycle): `inject()` in build-forge.py ALREADY wraps the payload
  in the markers — `updater_block()` must return the bare `<script>`, never the markers too,
  or the block nests and the build grows ~25 bytes per run.
- MIRRORS, NOT ONE URL: the repo is PRIVATE, so `raw.githubusercontent.com` and
  `releases/.../download` 404 without auth, and the app's WebView has none. The check walks
  `VERSION.json.manifest_urls` (sovereign runtime host FIRST) via `fetchFirst()`, first answer
  wins; only when EVERY mirror is dead is the state `offline`. `manifest_url` MUST equal
  `manifest_urls[0]` (gated).
- NEVER LIE: offline -> `unknown` ("neither confirmed nor denied"), never a false `current`.
  The alert fires ONCE per new versionCode. `decide()` is pure; only the transport is stubbed
  in tests. Version algebra: versionCode is authoritative, else derived from a dotted name.
- PRESENTATION: `present()` prefers the host `UI.dialog`, else a self-contained overlay
  (`overlay()`, dark panel + gold Ω + one-shot link, fits 360px), else native `alert`. Every
  string is `textContent` — a remote manifest is UNTRUSTED and must never inject markup.
  (At runtime `window.UI` is undefined, so the overlay is the real surface, not the fallback.)
- VERSION TRUTH: bump in ONE place — `VERSION.json` — then run `python3 build/inject_updater.py`
  + `python3 build/build-forge.py`; `tools/update_gate.py` fails CI unless the `var LOCAL`
  stamp in the fused page AND the app surface, the AndroidManifest versionName, and every
  mirror URL in updater.js all agree.
- GATES: `node tools/updater_test.mjs` (38 checks) and `python3 tools/update_gate.py`, both in
  `tools/ci.sh`. Live-verified in headless chromium against the real public mirror (`current`)
  and a bumped mirror (`update`, alert names both versions), 0 page errors.
- GIT HYGIENE (cost two CI cycles): NEVER `git add -A` here. the `tree_omega/`, `dist/` and
  agent-scratch directories, plus `app-signed.apk`, are deliberately untracked; `add -A` commits them and
  then kb_index ("misfiled (no register)"), fork-singularity ("divergent copies") and the
  convergence tree hash all FAIL. Stage surgically: `git add -u` for tracked edits, plus
  explicit paths for new files.
- DEPLOY ORDER for a release that the live app can actually see: `inject_updater.py` ->
  `build-forge.py` -> `kb_index.py --write` -> one-shot/sync/bundle/repo/delivery to fixed
  point -> commit -> PUSH (board_pulse needs HEAD==origin) -> CI -> GitHub Release with
  the one-shot script + `VERSION.json` as assets. The runtime host (port 12000) is a
  moving sandbox: point the PRIMARY mirror at GitHub once the repo is public.
- APK DELIVERY (the shortest path for the Operator, who has no toolchain): the alert leads
  with **Download APK**, then the one-shot. `VERSION.json.apk_urls` (runtime host first) feed
  `DEFAULT_APK_URLS`; `decide()` carries `apkUrl`; `overlay()` shows both buttons. The signed
  build is published to `delivery/darkith-forge.apk` (served, HTTP 200) and as a release asset.
- REBUILDING THE APK: `build.sh` finds `keytool` on PATH, so export JAVA_HOME's bin (and the
  `.tools/bt/android-14` + `.tools/aapt2d` dirs) BEFORE running it, or it dies
  "keytool missing (no JDK)". It needs KOTLINC and ANDROID_JAR exported too. A clean run is
  7/7 and prints "DONE". The checked-in `app-signed.apk` was STALE (1.1.0-omega / code 2);
  after any surface change you must rebuild it or the APK lags the page. Verify with
  `aapt2 dump badging` and by reading the watcher out of the packaged `assets/homekeeper.html`.

## §36 THE OMEGA TERMKIT PRE-RUNNER + CLEARANCELOOP (binding, 2026-11-18)
- WHAT SHIPPED: two offline engines, injected into EVERY surface as one integration step.
  (a) PRE-RUNNER — `app/src/main/assets/vendor/prerunner.js` (canonical). One report contract,
  two engines: a sandboxed offscreen iframe for in-app/WebView, a real headless Chromium for
  node (`tools/prerunner-cli.js`, playwright-core + system `/usr/bin/chromium`, no browser download).
  (b) CLEARANCELOOP — `app/src/main/assets/vendor/clearanceloop.js`. The homeokinetic debt
  ratchet of §33 (`tools/source_inspector.py`) carried into the runtime: per-class friction HWM
  may only flux DOWN, a rise is a regression = FAIL, stasis over `WINDOW`=5 deliveries is
  force-degraded to a blocker, a rise needs a recorded waiver. `absorb(report)` closes the loop
  between them: a pre-run's errors + long tasks become friction debt.
- INJECTED BY `build/integrate-engines.py` (idempotent, marker-delimited: `<!-- PRERUNNER:START|END -->`
  + `<!-- PRERUN-SHIM:START|END -->`). It writes BOTH the surface's own shell AND the `studio-src`
  carrier inside `darkith home forge.html`, because `build-forge.py` regenerates the standalone
  studio AND the fused forge FROM that carrier. Run it BEFORE `build-forge.py`; `build/verify.py`
  (sync step 1) runs its `--check`, so drift fails CI.
- ANCHOR TRAP (cost a cycle): inject AFTER THE FIRST `<script>…</script>`, never after `<body>`.
  `build/make_core.py` extracts the SAVF core from savf.html's FIRST script — a block ahead of it
  is mistaken for the core and the build dies "engine or reference marker missing". Anchoring
  after the first script is also invisible to `build-forge.py` (which injects at the last `</body>`),
  so both `--check`s reproduce byte-for-byte.
- `</script` TRAP (cost two cycles): the carrier round-trips its payload through a `text/plain`
  script, escaping then UNescaping the raw closing-script sequence. So a literal `</script` OR its
  backslash-escaped form inside an injected engine/shim gets unescaped to `</script` and closes the
  tag early (SyntaxError). Neither engine nor the shim may contain that sequence — build it at
  runtime (`'<'+'/script>'`) and assemble closing-script regexes with `new RegExp`.
- RUNTIME SURFACE every app gains: `window.DarkithPreRunner`, `window.DarkithPrerun`,
  `window.ClearanceLoop`, `window.DarkithCL`; a floating `▶` FAB (id `prerun-fab`); a `prerun`
  and a `clearance` terminal builtin/command wherever the surface has one (omega `Omega.BUILTINS`,
  studio `CMD_REGISTRY`/`dispatchCommand`).
- REAL BUG THE FUZZER FOUND: the studio's `saveToPool()` HALTed `SAVE_FAIL` on `file://` because
  Chromium denies IndexedDB there — the app's exact offline case. Fixed in the canonical carrier
  to degrade to a toast. Re-apply if the carrier is ever regenerated from a stale source.
- GATES: `python3 tools/prerunner_gate.py` (engine surface + CLI exit contract + honest verdicts),
  `python3 tools/clearanceloop_gate.py` (the four ratchet laws + engines wired into every surface),
  `python3 tools/clearanceloop_ui_gate.py` (147 real-browser checks on the shipped
  `clearanceloop.html`: every tab, observe→advance→verdict, waiver grant/expiry, in-app self-test,
  keyboard, export, reload persistence, hostile stored state, denied storage, and MEASURED WCAG
  contrast + 40px tap targets + clipping in both themes at 360px and 1280px; skips exit 0 when no
  browser is installed), and `node tools/prerunner-cli.js --selftest` (8/8). All four in `tools/ci.sh`.
  Dogfood proof: all six surfaces PASS with 0 page errors at 360×800 (`node tools/prerunner-cli.js
  <surface> --stress 15 --expect DarkithPreRunner,ClearanceLoop`).
- UNTRUSTED STATE IS A REAL BUG CLASS (fuzzer-found, fixed): `hwm`/`since`/`justified` missing from a
  persisted or imported state made `report()` throw `Cannot read properties of undefined`. The throw
  happened at boot, so the app went permanently blank AND the UI that would reset the state never
  booted — an uncleanable brick from a hand-edited file. `normState()` now rebuilds every field from
  scratch in `load()` and `restore()` (which also accepts a raw JSON string). Same class in the CLI:
  JSON allows `1e309`/`NaN`, and `int(inf)`/`int(nan)` escaped as tracebacks; `_int()`/`_finite_int()`
  now fail loudly on law-bearing counts and degrade to 0 on waiver bookkeeping. Guard any new
  persisted field through the normaliser, and never `int()` a JSON number unguarded.
- WAIVERS ARE REVOCABLE (L5b, added after use): a waiver could be granted but never ended early —
  the only escape was `reset()`, which destroys the high-water history that is the ratchet's whole
  value. `ClearanceLoop.revoke(cls)` (engine), the "Revoke now" button on the Waivers tab, and
  `clearanceloop.py revoke <cls>` all end it in place. Revoking FAILS CLOSED: the debt is a live
  regression on the next report, the HWM is untouched and history is preserved. Covered by L5b in
  `tools/clearanceloop_gate.py`, in the CLI selftest (10/10) and in the webapp gate (157 checks).
- CONTRAST TRAP: raw `--ok`/`--bad` status hues are only legible on the DARK surfaces. On light panels
  in the light theme they measure 3.15:1 (toast) and 3.54:1 (self-test tick) and fail WCAG AA. Use the
  contrast-safe flux inks (`--flux-ok`/`--flux-bad`) for any status text on a light panel.

## §37 THE VISUAL-AFFORDANCE SPECIALIST — the Ω Icon Forge (binding, 2026-11-10)

  The first domain app of the launcher userspace: one offline, zero-dependency page
  (`icon_forge.html`) that forges **icons, logos and thumbnails**. Five tabs — Icon, Logo,
  Thumbnail, Couple, Ledger. It is a specialist in the §B sense: a typed spec in, a
  deterministic artifact plus an audit record out.

  What it emits is INSTALLABLE, not art: `res/drawable/ic_launcher_foreground.xml` (a real
  VectorDrawable, or a PNG fallback), `res/values/ic_launcher_background.xml`, the two
  `res/mipmap-anydpi-v26/{ic_launcher,ic_launcher_round}.xml`, and legacy mipmaps. The pack
  travels as a STORED, fixed-timestamp ZIP, so a rebuild is byte-identical and `buildKey()`
  (a sha256 of the spec) is a truthful identity.

  Coupling is real: it writes every file through `window.darkith.fileWrite` to
  `/sdcard/Darkith/icon-pack/` and records the device directory in the ledger. With no bridge
  the coupling gate reads UNAVAILABLE — never a silent PASS. The four-state gate (measured /
  unavailable / not-sampled / inferred) is the honest sensor; absence is a state.

  Every emitted `android:pathData` is absolute `M/L/C/Z` only (arcs are converted to cubics
  first). The safe-zone gate samples each path segment — a bbox-corner test over-estimates a
  circle and would cry wolf, so it is gone.

  Gates: `tools/test_icon_forge.js` (18 checks; a dependency-free DOM/canvas shim evaluates the
  REAL script), wired into `tools/ci.sh`. Law: DARKITH.md §34 (NEVER #20, MUST #34, SPI-28,
  W-049). Board: TASKS.md §I (H1-H7), which closes C4.

  Note (SPI-2): a briefing claimed 19 `.kt` files had "Unclosed comment" errors at cited lines.
  Reading the exact bytes, all 19 files are balanced and 18 of the 19 cited lines already open
  a valid `/**` (the 19th, HomekeeperBridge.kt:282, is a code line). `tools/syntax_gate.py app`
  = PASS, 55 files. The injector would have CREATED the defect it set out to fix.

  Note (vacuous PASS): a gate can pass without measuring anything, and that reads exactly like
  a clean tree. `kt_comment_scan.py` called bare scanned zero files and printed "TOTAL DEFECTS:
  0", exit 0 — and CI never called it at all, so SPI-10's gate was enforced by nothing while
  `gate_coverage_gate` reported full coverage (it globs `*gate*.py`; this file has no "gate" in
  its name). Two rules follow. A scanner must FAIL when it finds no inputs, never pass. And
  coverage must be read from what the POLICY BLOCK declares as a law's `gate:`, not from
  filenames — every law's declared gate must appear in `tools/ci.sh`.

## §38 THE DUAL-REGISTER MANUAL — TermKit `help beginner` / `help dev` (binding, 2026-11-10)

  TermKit's `help` now has two registers, both served from ONE source of truth so they can
  never disagree with each other or with the engine:

  - `help beginner` — plain-language guide for a first-time user: what the shell is, six
    rules, worked samples printed with their REAL output, files, failure codes, and a
    pointer to `help dev`. It never uses the word "invariant".
  - `help dev` — the machine register for experts and AIs: the model, the POSIX-subset
    grammar, the invariant list, every fixture as `cmd => expected ($?)` with a one-line
    `why`, a TermKit-vs-Termux/Linux comparison table, and the fracture-closure rationale
    for each design choice.

  Single source: `build/termkit-help.js` sets `global.__TermKitHelp` (beginner, dev,
  compare, closure, fixtures, builtins, version). `build/build-forge.py` injects it into
  the canonical shell between `<!-- TERMKIT-HELP:START/END -->` markers (idempotent), and
  the shell's `help` builtin consults it (`help`, `help CMD`, `help beginner`, `help dev`).

  No drift is possible: `tools/termkit_help_audit.mjs` extracts the REAL Part A+B core from
  `darkith home forge.html`, runs every fixture in a fresh `Shell`, and asserts stdout +
  exit status against what the manual prints (84 checks, 34 fixtures), and cross-checks the
  manual's builtin list against the engine's. Wired into `tools/ci.sh`, so a lying sample
  turns CI red. The canonical page also carries an in-page `hk58 help dual register` test.

  Regenerate after editing the manual: `python3 build/build-forge.py` (writes the fused
  page) then `python3 build/make-oneshot.py` (the one-shot embeds the shell).

## §39 SAVF CLI ARGUMENT HARDENING + CROSS-ENGINE PROOF (2026-11-19)
Second pass over the SAVF utility (§34 governs the product; this records what a fuller
pre-run found). The engine itself was faithful — two REAL defects were in the CLI shell,
both reproduced before they were fixed:

- DEFECT (fixed): a NEGATIVE axis coordinate could not be passed on the command line.
  `savf axis --p0 -41.4,-8.1 --p1 1,2 --s .5 --tau 1` died with argparse's
  `argument --p0: expected one argument`, because a leading `-` reads as an option. For an
  axis/formulary tool negative poles are the ordinary case, so this broke the primary
  command. Fix: `_normalize_argv` folds a data-looking token (`-3`, `-1.5`, `-41.4,-8.1`)
  onto the option it follows (`--p0=-41.4,-8.1`); real flags are untouched, `--tau -1` works
  too, and `s` still validates to [0,1]. Regression checks live in `build/savf-cli-test.py`.
- DEFECT (fixed): freezing an ABSENT file raised a bare `FileNotFoundError`. It now
  prints `freeze: no such file: <path>` and exits 1, matching `scan`. No CLI path leaks a
  traceback for ordinary misuse (checked verdict/ledger/manifest/sign/freeze/scan).

Pre-run evidence this session (all through the REAL engines, not inferred):
- CROSS-ENGINE: `savf.html` driven under BOTH chromium and firefox — identical freeze seal,
  identical HMAC, identical selftest (9/9) and verdict, 0 console/page errors, 7 tabs each.
  Seals are byte-portable: a lock sealed in the browser == `savf.py freeze` (SEAL MATCH,
  LOCK EQUAL) and the HMAC matches `savf.py manifest create`.
- DIFFERENTIAL FUZZ: 150 randomized Python sources through `window.SAVF.auditSource` vs
  `savf.py scan --json` — **150/150 identical**; plus 372 core cases (60 random axes,
  all 3 charts × 3 axes × 8 moves incl. the error cases, 40 exp/log round-trips, 200 random
  phi-state verdicts) — **372/372 identical**.
- OFFLINE: loaded under a context with `offline=True`; ZERO non-`file:`/`data:` requests,
  audit + selftest still work, 0 errors. The "offline, zero-dependency" promise holds.
- UI: no horizontal overflow on any of the 7 tabs at 360px; contrast 17.6:1 (dark) / 17.2:1
  (light); every button and tab >= 44px; FAB drags, theme + tab persist across reload.
- CI: `tools/ci.sh` exit 0 (CI: PASS). `board pulse` passes once the branch is pushed.
- INSTALL GATE ARMED: the install gate skipped even on a provisioned runner because
  `apksigner` (which ships in the build-tools tree that the host-artifact refresh
  stages under the toolchain dir) was never staged, though `tools/ci.sh` already put `aapt2` on PATH. Staging `apksigner`
  (and `APKSIGNER`) runs the gate for real: all four delivery APKs report INSTALLABLE
  (14/14 checks closed). A bare runner still skips by name, never fakes a pass.

NOTE — `tools/sync.sh` defaults `BRANCH=main` but the working branch is
`absolution/admission`; a bare `tools/sync.sh` therefore rebases against the WRONG branch and
reports a false conflict. Push the working branch with
`DARKITH_BRANCH=absolution/admission tools/board_pulse.sh` (never force). `main` and the
working branch are separate histories here.

## SAVF pre-run, third pass (reach/mutate false-green + scout re-run)

Two more REAL defects found and fixed, both reproduced before the fix:

- DEFECT (fixed): `reach` and `mutate` built their source list with a bare
  `[p for p in py_files(src) ...]`. `py_files()` returns `[]` for a path that is not there,
  so a typo'd `--src` made `reach` print `{functions: 0, missed: []}` and exit 0, and
  `mutate` print `{mutants: 0, score: null}` and exit 0 — a confident green that hides a
  missing path, the exact false-green `scan` already refuses. Both now route through
  `_source_files()`, which errors cleanly (non-zero, no traceback) on a missing path and on a
  directory with no Python in it. Locked in `build/savf-cli-test.py` (now 30/30). This is the
  second time the CLI shell, not the core, held the defect — audit the shell first.

- DEFECT (fixed, prior session, verified LIVE this session): the fracture-scout push died on
  a re-run because the day's branch already existed (`git push -u` → non-fast-forward). The
  workflow now creates the branch or updates it under an explicit
  `--force-with-lease="refs/heads/$BR:refs/remotes/origin/$BR"` after an explicit-refspec
  fetch. PROOF on real GitHub Actions: dispatch run #3 (new branch) success, dispatch run #4
  (re-run) success with log line `+ 06849aa...abb0890 (forced update)`; PR opened/updated.

Re-verified this session (through the real engines): `savf.py selftest` 2839 checks / 0 fail;
verdict total over 3^11 = exactly one PASS; `tools/savf_parity_gate.py` PASS (12 verdicts +
18 signs); the CLI fuzz harness in the scratch dir 21/21 clean; `savf.html` in chromium at
360×800 — 2839 checks in-browser, 0 console/page errors, no overflow, all 7 tabs functionally
correct and agreeing with the CLI. `savf.html` has zero external references (single 443 KB
file, offline). Local `tools/ci.sh` → CI: PASS (after `build/sync-delivery.py` +
`build/make-oneshot.py` are re-run to refresh the gitignored `delivery/` bundle and the
printed hashes).

- `assets/engine/android.jar` is NOT a main-branch defect: `tools/stage_engine_inputs.sh`
  (called by `build&install.sh`) stages it at build time and `build.sh` deliberately excludes
  it from the host's own assets. Only running a bare `build.sh` with no prior staging omits it.
  `master`'s "track it in git" commits are a superseded approach; master is 170 behind main.


## §40 STANDING AUTHORITY TO PUBLISH — NEVER ASK TO PUSH (binding, 2026-11-19)

Read this before every turn. It removes a recurring stall: an agent finishing real work, holding
it locally, and telling the Operator it is "ready to push — say the word."

**The Operator has already authorised publishing.** That decision is made and automated. It is
not a per-turn question and must not be re-litigated.

**Standing grant — no approval needed, ever:**
- `git commit` and `git push` to the working branch (`main`, or a feature branch you created).
- `tools/board_pulse.sh`, `tools/continuity.sh`, `tools/sync.sh`, `tools/converge.sh` — all push.
- Integrating `origin/main` when it has moved ahead, then re-running `tools/ci.sh` on the merged
  tree, then pushing. "Origin moved" is a merge instruction, not a reason to wait.

**The failure this forbids.** Holding finished work for a go-ahead already given stalls the
parallel tab, stales accumulated output, and makes the Operator repeat himself. `board_pulse`
fails CI precisely because the board is only pushed when its bytes are on the remote (§32
MUST #26). A generic tool default of "do not push unless asked" is not a house law here and does
not outrank the Operator's standing grant.

**Still requires explicit approval — the grant is narrow, these are not publishing:**
- `git push --force` / `--force-with-lease` to a shared branch; deleting a remote branch.
- `git reset --hard` on work not already on the remote; rewriting published history.
- Anything that would push secrets (signing keys, credentials) — a hard NEVER; `tools/continuity.sh`
  refuses it and so does every agent.
- Publishing outside this repo (stores, public releases, third-party services).

**Reporting rule.** Do not write "ready to push", "awaiting your approval", or "say the word"
when the grant covers it. Push, then report the SHA. If you catch yourself about to ask, re-read
this section and push instead.

Law text: DARKITH.md MUST #35.

## §41 STALL IS MEASURED AS TIME — NO OFF-SCHEDULE DWELL (binding, 2026-11-19)

§40 removed the social stall (an agent asking permission it already had). §41 removes the
mechanical one: work that sits unpushed or uncommitted while every gate stays green.

**The blind spot this closes.** `board_pulse --check` is a yes/no: *is the board on the remote?*
It cannot say *for how long was it not?* So an agent could hold finished work indefinitely and CI
would pass the whole time. A gate that never measures latency cannot defend a deadline.

**The gate.** `tools/stall_clock.py`, wired into `tools/ci.sh`. It measures dwell from git:

- `unpushed_dwell` = now − committer time of the oldest commit `origin` does not have.
- `dirty_dwell` = now − mtime of the oldest dirty path (a floor, not an estimate).

Over budget → **CI FAIL**, with the remedy printed in the failure itself.

**The budget is the Operator's.** `STALL_BUDGET.json` at the repo root. Never edit it to make a
gate pass, and never assume a default — a missing or malformed budget fails closed.

**Zero-collision.** The push path of `tools/board_pulse.sh` takes an exclusive `flock`, so two
tabs pulsing at once cannot race on `git add -A`, on the two commits, or on the push. The lock
blocks rather than skips: a skipped pulse is the stall this law forbids.

**What an agent does when it sees a dwell failure:** push (`tools/board_pulse.sh`) or commit.
Never wait, never explain, never ask. Dwell is the defect.

Law text: DARKITH.md MUST #36.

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

## A seal is only a seal if its evidence can leave the machine

The revitalization seal cited `S16_POST_SEAL.log` as evidence while `.gitignore` dropped
`*.log`. The gate passed in the working tree and failed in every fresh clone, because the
cited file was never committed. Local green is not evidence of anything until it survives
`git clone`. When adding a seal, verify it from a clean checkout, not from the tree that
produced it. `proof/revitalization/*/S*.log` is now re-included for exactly this reason,
and I8 rejects any citation git ignores so the next unlucky extension cannot reproduce it.

## Check the premise before running the script

A briefing listed 19 Kotlin files whose opening `/*` had been stripped, with exact line
numbers. At those line numbers 18 of 19 already read `/**` or `/*`, and the nineteenth
(`HomekeeperBridge.kt:282`) is a `catch` block, not a comment. All 58 `.kt` files scan
balanced, confirmed twice with independent parsers. A repair script run against that
description would have inserted a second `/*` into 18 healthy files and broken them.

Read the target bytes first (SPI-2). A bug report is a hypothesis about the tree, not a
description of it, and line numbers go stale as the tree moves under them.

Two scanner bugs worth remembering, both of which produced false "unclosed comment"
findings that looked like real defects: ignoring backslash escapes in `"..."` (so `"\""`
desynchronises string state), and ignoring `"""` raw strings. A parser that disagrees with
the project gate should be suspected before the project is.

## The recurring-red defect class: a derived fact rebuilt from too narrow a window

`tools/chat_gatekeeper.py` renders the board's `**Coupled laws:**` line, and
`praxis_propagate.py` refuses a directive that declares no laws. The line was rebuilt from
the DAY-WINDOWED order set (`since_day` defaults to the session's latest day). On a day
whose first prompt named no law it regenerated as "none named in these prompts" and praxis
failed. Measured on the live log: the day window held 1 order with 0 laws, the whole log
held 114 orders with 83 distinct laws.

That is why the Operator saw 9-of-10 GitHub runs red while every local run was green: the
verdict tracked the calendar day of the run, not the bytes in the commit. A gate whose
answer depends on when it runs is not measuring the tree.

The fix is to make a durable fact a fixed point: the declaration is the union of what the
window names and what the board ALREADY declares, read off the board's own bytes
(`prior_declaration`). Two things to keep in mind when applying this pattern elsewhere:

- The durable record is the board, not the raw session log. The log also carries agent
  echoes and pasted documents; unioning those invented law numbers that no order ever
  named (a pasted DARKITH.md contributed one).
- Normalise on write, not on read. Tokens typed without their separator had survived on the
  board and only matched by luck; `normalise_law` canonicalises them so the board states a
  law the same way the corpus does.

A second-order hazard: the bad write was committed and pushed by `drift_gate.repair()`
running inside autophagy. An automatic repair that stages `-A` and pushes will happily
land a corrupt derived artifact. That is the argument for rehearsing the gate against a
throwaway clone before letting the repairer near the real tree.

## Evidence word (2026-12-04)
- A sentence like "works", "done", "shipped" is allowed only if every proof bit it requires is set: `required & ~proof == 0`. Bits: SOURCE, COMPILED, SANDBOX_RAN, DIFFERENTIAL, GATED, DEVICE_RAN, DEVICE_RECORDED, REPRODUCIBLE. `tools/evidence_word.py` + `tools/evidence_ledger.json` enforce it in CI. A sandbox pass never sets DEVICE_RAN. A screenshot never sets DEVICE_RECORDED; the suites write `/sdcard/Darkith/results/*.json` for that.
- Tier 1/2 launchers (`lib{goja,lua,wazero}.so`) are built only by `tools/tier/build_tier.sh`; `tools/tier_gate.py` fails if sources and binaries disagree.
- `assets/engine/template.dex` is regenerated by the on-device build (build.sh step 5b); the committed copy is stale whenever app sources change and must not be hand-edited. Bridge VERSION is hk-bridge-53 (`nativeDir` added to execCaps).
- Terminal gates live in `tools/termkit_harness/` (`node tools/termkit_harness/run.js`): differential vs real bash/GNU sed, both suites, layout (input row never covers output), output order. A skip is never a pass.

## The bridge has one name, and it is `darkith`

`HomekeeperActivity.kt:130` calls `addJavascriptInterface(bridge, "darkith")`. There is no
`"Homekeeper"`, no `"AndroidBridge"`, no `"window.Homekeeper"` on any build. Five uploaded
app pages were written against `window.Homekeeper` and a helper that fell back to a local
mock, so every file action ran against a JS object, changed nothing on the device, and
logged PASS. A page can be error-free, pass a prerunner, and still do nothing: "no page
errors" says the code ran, not that the device did anything.

The `HKB` adapter (carried inline in each ported page between the `HKB:BEGIN` and
`HKB:END` markers, not as a separate vendored file) is now the only place that talks to
the device. It resolves `darkith` then `darkithNative` -- the two names the activities
actually register -- and it distinguishes three outcomes: the device did it, the device
refused, there is no bridge. Anything that cannot be read is reported as BLOCKED with the
reason, never as a plausible number.

Two traps found while porting, both worth checking for in any new page:

- `live()` requires `fileList`, and shell calls prefer `shellExecT(cmd, secs)` over
  `shellExec`. A stand-in bridge must implement `fileList` and `shellExecT`, or the adapter
  correctly reports "no bridge" and the page shows nothing.
- A relative `<script src="vendor/...">` needs a base URL. `prerunner.js` loads pages with
  `setContent`, which has none, so the script silently fails to load and the page throws
  `X is not defined`. Pages must be self-contained.

Prove ported pages with `tools/hkb_harness/run.sh`: behaviour against a stand-in that
mirrors the real 86-method contract, plus a computed-style comparison against the original
uploads. The style check only means something when both pages hold the same data, so the
harness feeds the original's invented values through the bridge before measuring.

## The device shell has no git, and `cd` does not persist

`HomekeeperBridge.startShell` runs `bash -c` with `PATH` set to
`nativeLibraryDir:/system/bin:/system/xbin` and `HOME` set to the app's private
`filesDir`. Two consequences that have already cost a delivery round-trip:

- **There is no `git` binary.** The APK ships `libaapt2 libproot libgoja liblua
  libtalloc libwazero libzipalign libandroid-shmem` and nothing else. `git fetch`,
  `git am`, `git push` cannot run from a page's shell. Use the bridge's `netRun`
  with `op:"git"` (GitSync: clone/status/pull/push/sync/log/doctor) or `op:"curl"`
  with `saveTo`. That is a GitHub REST tree sync, not the git binary: it pushes
  files that exist on disk and cannot apply a patch.
- **`HOME` is `/data/data/<pkg>/files`, not the SD card**, so `cd ~` goes
  somewhere empty. SPI-8 says the home is the SD card. Use absolute paths;
  the repo lives at `/sdcard/Darkith/repos/darkith-forge`.

`shellExec` is one `ProcessBuilder` per call, so a `cd` inside it dies with the
process. A page that wants a persistent cwd must keep it itself and call
`shellSetCwd` before each command. Termkit does this now; `pwd` and `ls` read the
bridge instead of printing fixed strings.

Never print a command line containing a token. Redact `git token set <PAT>`.

## Positioning: TermKit IS the Termux replacement — do not re-litigate it

The Standing Progress prime directive §3.8 names it: **"Homekeeper / TermKit Termux
Replacement"**, with the remaining work scoped as **T3** (cloud-compile + `proot` +
Alpine rootfs) and **T4** (hardware bridges). Never assert that TermKit is "not a
Termux replacement" or that it "competes on a different axis" — that is a positioning
opinion the doctrine already settled, and inventing one is a false claim about the
project's own architecture.

`ClearVest` is a **retired namespace**. The canonical brand is **DiamondKeep**; the
Tier 4 label in the Standing Progress prime directive no longer carries the old name.
Do not reintroduce `ClearVest` in new code, docs, or asset filenames.

### How to measure the shell honestly

An in-page builtin count is the WRONG metric. A command is reachable through three
tiers, and only a command reachable through none of them is a deficit:

1. **T1** — in-page builtin (`def(...)` / `builtins[...]` in `homekeeper.html`).
2. **T2** — `sh <cmd>` → Android toybox (`/system/bin`).
3. **T3** — Alpine guest: `libproot.so` + `alpine.tar.gz` under `filesDir`, driven by
   `graftAlpineExec` / `graftAlpineAdd`. This is where `tar`, `ssh`, `python3`, `git`
   and the rest of the Alpine repo live. It is a real package manager (`apk add`).

`python3 tools/termkit_deficit_audit.py` computes this from the shipped bytes and
fails loudly if the T3 assets disappear. It found the real defect: the bridge exposed
`graftAlpineAdd` (install) with **no exec entry point**, so packages could be
installed but never run. `DarkithAlpineGuest.exec()` + `graftAlpineExec` + the
`alpine` shell builtin close that. If you touch any of the three, run the audit.

Unverified and must stay labelled that way: the in-page GGUF runtime (~4.4k lines,
dequant for `Q4_K`/`Q5_K`/`Q6_K`/`IQ4_*`) has **no `.gguf` fixture and no test**.
Do not claim it works until a real model loads.

## The installed-app allow-list must own exactly its keys

`homekeeper.html` routes a tile name to an asset through `APP_ASSETS`. It was a plain
object literal, and a plain object inherits from `Object.prototype` — so
`APP_ASSETS["__proto__"]` was an object rather than `undefined`, `["constructor"]` was a
function, and both are truthy. `openSuiteApp` therefore opened
`aegis://asset/[object Object]` for a name nobody declared: a blank window where an app
should be.

Two locks, both enforced by `tools/app_allowlist_gate.py` (pure Python, so it also runs in
the isolated rehearsal tree where node/jsdom are absent):

- `APP_ASSETS` is built on `Object.create(null)`, so it inherits nothing.
- `openSuiteApp` refuses non-string ids, so an object with a hostile `toString` cannot
  smuggle a key past the guard.

Do not "simplify" either back to the literal form. `tools/test_suite_apps.js` also carries
14 hostile-key checks; if you add an app, add it to the table and to that list.

Related: the Pages build output directory is regenerated from `README.md` by
`.github/workflows/pages.yml` on every publish, so it is gitignored on purpose. Committing it makes a second copy of source that
drifts from the first, which is what fork singularity (NEVER #11) catches.

## Complete Execution Manifest & No-Stall Skill Rule

Before any comparative, verification, or build work, load `SKILLSET.md`. It is the
complete required skill set. Lack of an external skill is never a valid stop condition.
For comparative field reports and evidence contracts, also follow `docs/skillsearch.md`
(v4.0.0) and its byte-identical mirror skill `.agents/skills/comparative-field-report.md`.
Enforced in `tools/ci.sh` by `tools/skillset_gate.py` and indexed via `tools/kb_index.py`.

## FORMULARY Corrective Deltas (Adopted Alongside Existing Darkith Laws)

These five additive deltas extend (and never replace) existing Darkith doctrine. See
`docs/FORMULARY-CONVERGENCE-EVIDENCE.md` for the cross-instance record.

1. **Human Intent Declaration & Chain of Title:** Manifests and receipts (including
   `bridge/bridge_tree.json` and run receipts emitted by `app/src/main/assets/homekeeper.html`)
   carry `provenance` fields: `intent_declaration`, `accepted_by`, `rights`, and
   `deliverable_target`.
2. **Loop Cap = 3 -> Escalate:** Cap automated fix-and-retest loops at **3** attempts on
   the same failure class. If the defect survives attempt 3, stop and escalate with the
   measured evidence instead of spinning silently.
3. **Pre-mortem Before Planning (M11):** Before executing non-trivial mutations, state the
   likeliest failure modes (data loss, phantom surfaces, missing isolation, silent skips)
   and the gate that catches each one.
4. **Weak-Model Evaluation (M12):** Verify that instructions and gates remain unambiguous
   and fail-closed even when executed by a fresh, memoryless session with no chat context.
5. **Rule of Two (N3):** When an action combines **private data** + **untrusted content**
   + **external side effects**, enforce a hard human confirmation gate (never auto-run).
   Enforced for the Bridge Map by `tools/bridge_map_gate.py` (count-only PIM, zero `SKIP`,
   52 `MISSING_ISOLATION(<adapter>)` methods blocked from direct execution).

