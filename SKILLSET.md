# DIAMOND ARKITH HOMEKEEPER — SOVEREIGN SKILLSET & INVARIANT FORMULARY (v5.3.1-OMEGA)

> **PRIMARY DIRECTIVE:**
> The project's purpose is the upliftment of digital and physical friction, ordered so that
> miscommunication comes first — because miscommunication is the core root cause of war and conflict.
> Every mechanism, surface, and bridge in this repository exists to serve that thesis through
> absolute self-contained sovereignty, verifiable mathematical invariants, and zero external dependencies.

---

## 1. SOVEREIGN HANDROLLED ARCHITECTURE (ZERO OUTSOURCING)

Darkith operates entirely under the **Sovereign Android Sandbox Boundary**:

1. **Zero External Privilege Daemons (NEVER #34 / MUST #53):**
   - **NO Shizuku.** Never prompt the user to install, bind, or grant permissions to Shizuku.
   - **NO Magisk / KernelSU / Root.** Never assume root access or execute su binaries.
   - **NO ADB Desktop Shell Crutches.** Never instruct the user to connect to a PC to run `adb shell` commands.
   - **NO Gradle / NO AndroidX (SPI-1 / SPI-5):** The raw build chain (`aapt2 -> kotlinc -> d8 -> zip -> zipalign -> apksigner`) compiles against pure `android.jar`. Gradle and AndroidX deadlocks low-RAM mobile hardware.
2. **Pure Native Android Framework (`HomekeeperBridge.kt`):**
   - Package management: `pkgListDetailed(includeSystem)` interrogates `android.content.pm.PackageManager` directly, extracting label, packageName, version code/name, system/user flags, install/update timestamps, and exact APK file size.
   - App lifecycle: `openAppDetails(pkg)` opens `Settings.ACTION_APPLICATION_DETAILS_SETTINGS`; `pkgUninstall(pkg)` triggers standard `Intent.ACTION_DELETE`; `pkgKillBackground(pkg)` invokes `ActivityManager.killBackgroundProcesses(pkg)` under `<uses-permission android:name="android.permission.KILL_BACKGROUND_PROCESSES" />`.
   - Host package protection: The bridge strictly forbids uninstalling or terminating the host package (`com.darkith.transliaison`).

---

## 2. KEY ESSENTIAL INVARIANT DISCOVERIES

### A. CR-04 Non-Scalar Disjoint Telemetry (NEVER #35 / MUST #54)
Hardware, memory, and storage metrics must **never** be compressed into a single arbitrary "Optimizer Score %". Telemetry is strictly measured across independent, non-overlapping physical buckets:
1. **Compute Bucket:** CPU delta via `/proc/stat` line parsing, or `/proc/loadavg` run/total entities, active frequencies, and event-loop frame jitter (`requestAnimationFrame` delta tracking).
2. **Memory Bucket:** `ActivityManager.MemoryInfo` + WebView PSS (`memInfo()`) + `/proc/meminfo` kernel cached values.
3. **Storage Bucket:** Scoped file scan (`/sdcard/Darkith` and `/sdcard/Download`) + filesystem capacity via `df -k /sdcard`.
4. **Thermal / Power Bucket:** Live BatteryManager dump/sysfs (`level`, `status`, `voltageMv`, `currentMa`) and peak SoC thermal zones (`/sys/class/thermal/thermal_zone*`).
5. **Security Bucket:** Signer certificate HMAC binding (`signerSignature()`), exposed M01 shared keys, unsigned debug builds, and runtime permission census (`hwPermCensus`).
6. **Clinical Vault:** L0-L4 deterministic health ledger and offline recovery capsule.

### B. Android 15 Kernel Procfs Restriction & Honest Degradation
- Modern Android 15 kernels enforce strict SELinux policies blocking unprivileged access to `/proc/stat` and `/proc/meminfo` cross-process data.
- **Invariant:** When `/proc/stat` returns empty or permission denied, the system must report `SELINUX_RESTRICTED` or fallback to `/proc/loadavg` and frame jitter. It must **NEVER** mislabel this restriction as `BRIDGE_ABSENT`.
- If the bridge is present, report the exact hardware reality honestly.

### C. IEEE-754 Precision Noise & Frequency Sanitization
- Android hardware sensors frequently report unrounded floating-point current draws (e.g. `0.0010000000474974513 mA`). `ClinicCore.formatMa` sanitizes numbers to clean decimal notation (e.g. `0.001 mA`), stripping trailing zeros and IEEE-754 precision noise.
- Offline or unreadable CPU core frequencies emit `offline` or empty lines. `ClinicCore.parseCpuFreqs` strictly validates positive integer kHz ranges (100 MHz – 6 GHz) and maps offline cores to `SELINUX_RESTRICTED` instead of yielding `NaNM`.

### D. M01 Keystore Custody & Scoped Retention Laws
- **M01 Protection:** Keystore signing material (`.jks`, `.keystore`, `.pk8`, `.pem`) found in shared storage (`/sdcard/`) must **NEVER** be auto-deleted. It is flagged as `CRITICAL_RISK` and preserved for offline owner backup.
- **Configurable Retention:** The Scoped Sanitizer protects the newest `keepApks` (default 2) and newest `keepLogs` (default 5). Only superseded builds and temporary scratch files (`.tmp`, `.part`, `.bak`, `.trash`, `.adv`) are flagged as disposable.
- **Vault Record Invariant:** Vault databases and ledgers (`clinic_ledger.jsonl`, `clinic_capsule_*.enc`, `*.sha256`) and user documents are strictly excluded from file deletion and deep audit lists.

### E. Ergonomic Mobile Launcher & Task Containment (NEVER #36 / MUST #55)
- **Dock Clearance:** `#omega-ergo` establishes `--top-guard: 18px` and `--ergo-dock: 46px`. The dock background spans 100% viewport width, eliminating bottom-right black corner cutouts.
- **Scroll Containment:** Task tabs live inside a dedicated `#task-scroll` container. A dynamic `.task-spacer` guarantees that scrollable task tabs never bleed under or collide with `#sphere-wrap` or `#ergo-back`.
- **Minimized Window Parking:** Minimized windows clamp `minY >= 22` to prevent collisions with the top status clock, parking into horizontal dock slots with clean title truncation.
- **Maximized Viewport Protection:** Maximized windows hide resize handles and clamp cleanly between top guard and dock.
- **Single-Elevation Theme:** Zero pill clutter, 40px+ touch targets, dark/light contrast tokens, and automatic `.suite-nav` suppression (`body.embedded-shell`) inside floating window iframes.

### F. Sovereign Browser Singularity
- **Single-Window Policy:** Every web request and local file preview routes into the single Homekeeper Sovereign Browser. Redundant standalone browser instances (e.g. legacy DiamondKeep) are purged on boot.
- **Safe Link Routing:** `aegis://` and `file:///android_asset/` URLs resolve in-engine with an escaped HTML render/source toggle. Outbound web links strip trackers and enforce third-party cookie isolation.

### G. L0–L4 Omega Vault Protocol
- **L0:** Truthful Smith 4-field validation (F-01 requirement: non-empty Request, Result, Delta, and Attribution).
- **L1:** Append-only deterministic SHA-256 hash-chained JSONL ledger.
- **L2:** Pre-egress AES-256-GCM encryption (`DKC1` capsule format) using PBKDF2 (100,000 iterations) with owner-controlled passphrase. Zero plaintext leakage.
- **L4:** Paper card analog root recovery formatting for offline physical custody.

### H. SAVF-1 Core Invariant & Total Verdict Law
- **Total Function over 3^11 States:** `savf.py` and `savf.html` evaluate gates `phi0..phi10` over exactly `3^11 = 177,147` possible states with **exactly 1 `PASS`**, `2,047 REVIEW`, `166,779 LIED`, and `8,320 BLOCKED`. Empty or incomplete input MUST NEVER return `PASS`.
- **Exact Byte-Parity & Zero Drift:** `savf.py`, `savf.html`, `darkith-inscriber.html` (and its asset mirror `app/src/main/assets/darkith_ui.html`), `qa_savf_independent.py`, and `qa_savf_contrast.py` are integrity-pinned twins.
- **Financial & Epistemic Separation:** `MONEY ≠ PROOF`, `MINT_ELIGIBLE ≠ MINTED ≠ SETTLED`, `10M ◈` hard cap, honest deficit disclosure (`omega_deficit.py`).

### I. Zero-Residual (`ZD`/`ZS`/`ZR`) & 5-Tuple Autophagy Completeness
- Every defect class registered in `tools/autophagy.py` requires deterministic `(detect, repair, prevent)` closure.
- A generated surface is fixed only in its generator; manual edits to generated mirrors are temporary illusions.

### J. Hardware Viewport Auto-Coupling & Zero-Occlusion Immersive Mode (NEVER #37 / MUST #56)
- Browser and runtime shells MUST couple live CSS metrics (`--vp-w`, `--vp-h`, `--vv-w`, `--vv-h`, `--chrome-h`, `--dock-h`, `--usable-h`, `data-vp-orient`) to real device hardware (`window.innerWidth`/`innerHeight`, `visualViewport`, `orientationchange`, `fullscreenchange`).
- Zero stacked chrome occlusion for 4D World, Arena, CAD, and 2D Studio runtimes: `chromeMode` genuinely implements `compact`, `autohide`, `immersive`, `bottom`, and `expanded` (with optional `immersiveAuto` & `hideDockInImmersive`).
- `#viewer-docbar` controls (`Render`, `Source`, `Open`) MUST NEVER clip off-screen at 360px or 390px viewports.

### K. Unmistakable Selection UX & Single-Pane Mobile Ergonomics (NEVER #38 / MUST #57)
- On narrow mobile viewports (`<= 640px`), File Commander provides a crisp single-pane switcher (`L` | `R` | `Split`) so directory listings are never crushed into cramped slits.
- Multi-select state (`.is-selected`: filled checkbox + bold accent label + solid left bar) MUST remain visually distinct from keyboard/pointer focus (`.is-cursor`: dashed focus ring).
- Codebase Manager splits `Editor` and `Apps (N)` cleanly with single-row scrollable actions and two-tier minted app cards so titles never collapse.

### L. Honest Sandbox vs. Physical Device Evidence Boundary (NEVER #39 / MUST #58)
- `SANDBOX_RAN` (Linux/Chromium/POSIX host) MUST NEVER masquerade as `DEVICE_RAN` (TECNO KM4k/KM4 Android 15).
- `tools/bench/darkith_adversarial.sh` carries the full **156/156** Android TermKit suite (device receipt: `proof/receipts/adversarial-2026-12-06T035414Z.json`). `tools/bench/darkith_adversarial_omega.sh` runs the dual-mode POSIX-safe subset (**71 checks**) with explicit `SKIP` markers where `/sdcard/Darkith` is absent. A `SKIP` is never a `PASS`.

### M. Mali GPU WebView Zero-Flicker Compositor Law (NEVER #40 / MUST #59)
- Unconditional stacked `backdrop-filter: blur(...)`, permanent `will-change`, idle `perspective: 1200px`, blinking CSS animations, unbounded `setInterval` polling, and unconditional 1 Hz clock `innerHTML` rewrites trigger Mali GPU tile-cache eviction and black-screen flickering inside Android WebView.
- **Invariant:** Default `--blur: 0px` and `gpuBlur: false` across Homekeeper and every suite app (`file-commander`, `termkit`, `clinic`, `omni-player`). Glass blur is strictly opt-in (`body.gpu-blur`, capped at `<= 8px`), migrating legacy cached `localStorage` `blur: 24` safely off. Move `perspective` inline into transition keyframes only, guard clock writes on `HH:MM` change, and bound injection retries.

### N. Native Fullscreen Zero-Blackout Law (NEVER #41 / MUST #60)
- Calling `document.documentElement.requestFullscreen()` without `WebChromeClient.onShowCustomView` produces a pitch-black screen; letting `DK.surface.covered()` hit `#viewer-pill` or letting `ghostOver()` (`#toast.on`) hide a native WebView blanks out running 4D worlds and games.
- **Invariant:** Wire `onShowCustomView` / `onHideCustomView` + `setSystemBars(!on)` + native floating `⤡` exit pill via `HomekeeperBridge.webSurfaceImmersive(on: Boolean)`. Exempt `#viewer-pill` in `covered()`, exempt active native immersive surfaces from `ghostOver()` blackout, hide HTML `#viewer-pill` under `body.native-imm-pill`, and hide the native pill when surfaces close.

### O. Complete 6-App Suite Interconnection & Mobile Viewport Hygiene (NEVER #42 / MUST #61)
- All 6 primary apps (`Homekeeper`, `Browser`, `File Commander`, `Codebase / SAVF Textor`, `Omega TermKit`, `Phone Clinic`) plus `Vault`, `Bookmarks`, `Bridge Map`, and `Settings` MUST be interconnected across Home Page 1, Dock, `CORE_BOOKMARKS`, Browser Launchpad, `bindAppNav()` (including aliases `code`, `savf`, `textor`, `writer`, `sysproc`), and uniform 6-column companion nav bars (zero false `ABSENT` entries for installed shell views).
- Companion shells MUST use dynamic viewport height (`100dvh`, never hardcoded `884px`), solid opaque fixed bottom nav bars, and Codebase Zen Mode overrides inside `#omega-ergo` so the editor expands to full viewport height.

### P. NT XXI-A / NT XXII — The Invariant Convergent Synthesis (NEVER #43 & #45 / MUST #62 & #64)
- **Triggering `DEVICE_RAN` proof (2026-12-25 02:40 PHT, TECNO KM4k):** Unified Bridge Map painted `fileList(path)` green (`LIVE`, `16/16 live`, `106/106 ALL LIVE`) from declaration while probing threw `ERROR: Error: Error invoking fileList: Method not found` because `probeBridgeMethod()` called 1-arg `fileList(path: String?)` with 0 arguments and the badge ignored the probe.
- **Three False-Green Classes Closed:** (1) CI layer (`FG-01..07`, strict 4-state exit contract), (2) GPU/compositor layer (`Mali tile eviction`, `onShowCustomView` fullscreen, toast occlusion), (3) Bridge layer (`NT XXI-A / NT XXII`: probe-derived truth + consolidated dispatch without conflated declaration).
- **Governing Operation (`STATE -> SEVERANCE -> TRACE`):** `STATE` = 9-field declared inventory; `SEVERANCE` = safe probe execution; `TRACE` = machine-checkable receipt bound to `source_sha`, `apk_sha256`, `device_id`, `probed_at_utc`. **LIVE is not LIVE because it is named. LIVE is LIVE only because the probe answered.**
- **Canonical 6-State Vocabulary (Frozen):** `LIVE` (Green, schema-conforming non-error answer) | `LIED` (Red, contradicted declaration / `Method not found` / `ERROR:` / empty / wrong shape) | `BLOCKED` (Amber, permission/hardware/env denial) | `MISSING` (Grey/Red dashed, absent from bound bridge object) | `NOT_RUN` (Grey default before probing) | `SKIP` (Grey, non-`read_only` / mutating). Only `LIVE` renders green; `SKIP` and `NOT_RUN` are never PASS/LIVE.
- **Per-Method 9-Field Declaration (Non-Negotiable):** `method_name`, `bridge_object`, `signature`, `arity`, `expected_runtime_type`, `class` (`read_only` | `side_effect` | `state_mutating` | `ambiguous`), `probe_safe` (`p:1` strictly only for `read_only`), `permission_required`, `hardware_dependency`, plus `idempotency_key` (`idemp:true` required for `side_effect`, absent on `read_only`).
- **Idempotence Law:** `idempotency_key = sha256(canonical({ method_name, canonical_args, source_sha, device_id }))` computed by one canonical helper (`App.bridgeIdempotencyKey`). `side_effect` methods are never auto-probed (`SKIP`).
- **Consolidation Law (Consolidate Dispatch, Never Consolidate Declaration):** Permitted: one probe router, one canonical envelope per category, one internal Kotlin file-ops router, one permission census (`sysPermissions`), one hardware census (`sysInfo`), one idempotency function, one `BRIDGE_PRECEDENCE` table resolving all 33 cross-Kotlin duplicate names to `HomekeeperBridge`. Forbidden to merge: method name, signature/arity, permission, hardware dependency, side-effect class, probe receipt, expected runtime type (`Four Unmergeables`: read vs write, different return shapes, different permissions, different hardware).
- **Two Exact Overlaps:** (1) Typed `fsList(path: String?): { ok, kind, entries, error }` replaces `fileRoots()` (`fsList(null)`), `fileDirs(path)`, and legacy `fileList(path)` (deprecated aliases carry `deprecated:true, canonical:'fsList'`); (2) `shellExecT(cmd, secs)` is canonical over legacy `shellExec` (`deprecated:true, canonical:'shellExecT'`).
- **Frozen Falsifiers `F-BRIDGE-01..10`:** `F-BRIDGE-01` LIVE beside `ERROR`/`Method not found`/empty; `F-BRIDGE-02` absent from Kotlin/`classes*.dex`; `F-BRIDGE-03` exception swallowed into success default; `F-BRIDGE-04` LIVE without hardware/permission; `F-BRIDGE-05` unresolved duplicate across `.kt` bridges; `F-BRIDGE-06` mutating/stateful probe; `F-BRIDGE-07` `DEVICE_RAN` claimed from sandbox; `F-BRIDGE-08` `SKIP`/`NOT_RUN`/`MISSING` painted green; `F-BRIDGE-09` consolidation merging differing perms/hw/class/return shapes; `F-BRIDGE-10` alias without `deprecated:true` + `canonical`.
- **Gate & Negative Controls:** `tools/bridge_call_gate.py` enforces all 9 declaration fields, `idemp`, arity, `probeArgs`, `BRIDGE_PRECEDENCE`, `probeAllSafeBridge` `read_only` safety, and `classes*.dex` honesty (`SKIP` in source-only sandbox, never `PASS`), with `--selftest` proving 6 distinct negative controls refuse violations. **Honest Boundary:** Sandbox verification proves `SANDBOX_RAN` only; `ADMISSION_READY` remains `FALSE` until physical TECNO KM4k rebuild (`DEVICE_RAN`) produces a zero-false-green probe receipt and Owner signs P15.

### Q. Live Memory Arithmetic Reclamation Law (NEVER #44 / MUST #63)
- Every one-tap autophagic boost (`Boost Background` / `Boost RAM`) and every manual per-task trim (`Kill BG` / `Suspend`) MUST read live `memInfo()` before and after the operation and articulate exact signed arithmetic: `afterAvail − beforeAvail = ±Δ` (plus `Δ PSS` / JS heap delta when available) in a persistent session ledger. Zero fabricated MB gains; zero collapsed `.list-box` flex banners overlapping task cards.

### R. NT XXII — App Manager External Probe, Debloat Triage & OS Ownership Escape (NEVER #46 / MUST #65)
- **App Manager Privilege Boundary:** Runs as unprivileged `untrusted_app` (`u0_aXXX`), not root/Shizuku, unless paired via Wireless Debugging (UID `2000`). Its `1-click ops` component blocker acts solely as a **bridge-layer probe/execution instrument**, never an oracle.
- **5-Tier Debloat Triage Formulary (`darkith-debloat-1`):** Every target package resolves through `triage_tier` / `ClinicCore.triageDebloatPackage` to exactly one frozen tier: `ADMIT` | `ADMIT_WITH_RISK` | `REFUSE_CORE` | `REFUSE_UNCLASSIFIED` | `REFUSE_SYSTEM`. Unknown/unproven packages MUST default to `REFUSE_UNCLASSIFIED`, cycles and missing replacements MUST resolve `REFUSE_CORE`, `REFUSE_*` is never admitted, and `ADMIT_WITH_RISK` requires explicit owner confirmation.
- **Idempotence:** Debloat execution receipts hash `{ pkg, action, source_sha, device_id }` deterministically via SHA-256 across both Python (`tools/debloat_formulary.py`) and JS (`ClinicCore.debloatIdempotencyKey`).
- **OS Ownership & Vendor Gate Transparency:** While Darkith executes zero background daemons (NEVER #34 / MUST #53), owner-triggered diagnostics in Phone Clinic (`osOwnershipStatus()`, `openSystemOwnerGate()`, `clearDeviceOwner("CLEAR_DEVICE_OWNER")`, `DarkithAdminReceiver`) honestly surface Android's sandbox walls (`u0_aXXX` vs UID `2000`, `apksigner` cert parity mismatches causing `INSTALL_FAILED_UPDATE_INCOMPATIBLE`, Android 13–15 Restricted Settings, Device Admin/Owner lockouts, and `/sdcard` `noexec`) and route to official Android gates without faking privilege.

---

## 3. THE PAIRING TABLE (NEVERS & MUSTS)

Every NEVER is paired with its coupled MUST and its live enforcing gate:

| NEVER | Prohibition | Coupled MUST | Mechanical Enforcement | Enforcing Gate |
|---|---|---|---|---|
| **#24** | No delivery without logging failures as laws | **MUST #43** | Pairing law: every NEVER carries a MUST and live gate | `tools/delivery_law_gate.py` |
| **#25** | No self-audit presented as the product | **MUST #44** | Reader-first law: general register is apparatus-free | `tools/audience_gate.py` |
| **#26** | No process URL presented as delivery | **MUST #45** | Byte-closure law: every delivered link is SHA-pinned & size-verified | `tools/delivery_surface_gate.py` |
| **#27** | No citation enforced against author's coinage | **MUST #46** | Protected coinage law: only attributed claims are grepped | `tools/citation_gate.py` |
| **#28** | No float in a verdict | **MUST #47** | Exact-zero law: rational paths, empty dimension vectors | `tools/exactness_gate.py` |
| **#29** | No manifest left unreconciled | **MUST #48** | Counted-claim law: automated reconcile runs in CI | `tools/burden/kb_reconcile.py` |
| **#30** | No cross-domain transplant without derived bridge | **MUST #49** | Bridge law: every carrier closes independently | `tools/domain_bridge_gate.py` |
| **#31** | No apparatus in place of the thesis | **MUST #50** | Thesis-first law: thesis advance accounted and verified | `tools/thesis_gate.py` |
| **#32** | No surface shipped unbooted | **MUST #51** | Boot-and-open law: every page boots in real DOM with 0 errors | `tools/boot_integrity_gate.py` |
| **#33** | Absence is not evidence | **MUST #52** | Missing input returns exit 3 (SKIP), never FAIL or false PASS | `tools/praxis_propagate.py` |
| **#34** | No outsourced external root/daemon dependencies | **MUST #53** | Sovereign Sandbox law: zero Shizuku, zero Magisk, pure Android | `tools/test_clinic_e2e.js` |
| **#35** | No fake single-score scalar telemetry | **MUST #54** | Disjoint Telemetry law: CR-04 independent physical buckets | `tools/test_clinic_logic.js` |
| **#36** | No task tab bleeding behind launcher controls | **MUST #55** | Dock Containment law: `#task-scroll` + `.task-spacer` clearance | `tools/test_launcher_adversarial.js` |
| **#37** | No stacked chrome occlusion or faked viewport/settings | **MUST #56** | Zero-Occlusion Viewport law: real `visualViewport` coupling & immersive mode | `tools/test_unified_e2e.js` |
| **#38** | No cramped mobile dual-panes or ambiguous select-vs-focus | **MUST #57** | Mobile Ergonomics law: single/split switcher & distinct selection UX | `tools/test_file_commander_adversarial.js` |
| **#39** | No sandbox run misrepresented as device verification | **MUST #58** | Honest Evidence Boundary: separate `SANDBOX_RAN` vs `DEVICE_RAN` | `tools/evidence_word.py` |
| **#40** | No unconditional GPU blur, idle perspective, permanent `will-change`, or polling blink | **MUST #59** | Zero-Flicker Compositor law: `--blur: 0px` default, opt-in `<= 8px`, bounded ticks | `tools/test_unified_e2e.js` |
| **#41** | No `requestFullscreen()` without `onShowCustomView` or `covered()`/`ghostOver()` blackout | **MUST #60** | Native Fullscreen law: `webSurfaceImmersive` + native `⤡` pill + zero blackout | `tools/web_surface_gate.py` |
| **#42** | No disconnected core apps, false `ABSENT` nav links, or hardcoded `884px` shells | **MUST #61** | 6-App Interconnection law: Home/Bookmarks/Launchpad/6-col nav + `100dvh` | `tools/test_launcher_adversarial.js` |
| **#43** | No `LIVE` bridge badge from declaration, 0-arg probe mismatch, or ignored `Method not found` | **MUST #62** | NT XXI Probe-Derived Bridge Truth: 6-state badge + `probeArgs` + arity gate | `tools/bridge_call_gate.py` |
| **#44** | No unmeasured RAM boost or overlapping process list banner | **MUST #63** | Live Memory Arithmetic law: before/after `Δ` ledger + `flex: 0 0 auto` rows | `tools/test_clinic_e2e.js` |
| **#45** | No declaration conflation, missing 9-field/idempotency metadata, or unresolved duplicate/alias | **MUST #64** | NT XXI-A / NT XXII Consolidation Law: 9-field contract + SHA-256 `idemp` + `fsList` + `BRIDGE_PRECEDENCE` | `tools/bridge_call_gate.py` |
| **#46** | No unverified debloat list admission, silent core deletion, or concealed OS ownership blocks | **MUST #65** | NT XXII Debloat & Ownership Law: 5-tier formulary (`REFUSE_UNCLASSIFIED` default) + live UID/cert/gate probe | `tools/debloat_triage_test.py` |

---

## 4. GAPLESS ADVERSARIAL VERIFICATION SUITE

Verification requires executing real assertions across all layers:

```bash
# 1. Pure Logic & Invariant Unit Tests (node:test)
node --test tools/test_clinic_logic.js

# 2. End-to-End Headless Playwright Verification
node tools/test_clinic_e2e.js
node tools/test_unified_e2e.js
node tools/test_launcher_adversarial.js
node tools/test_file_commander_adversarial.js
node tools/test_fc_to_browser_e2e.js
node tools/test_termkit_sync.js

# 3. Hash-Bound Omega Browser Security & NT XXII Debloat Harnesses
python3 tools/omega_browser_harness.py
python3 tools/omega_browser_harness.py --verify
python3 tools/omega_browser_harness.py --selftest
python3 tools/debloat_triage_test.py --selftest
python3 tools/debloat_triage_test.py

# 4. Mandatory Python Governance Gates
python3 tools/boot_integrity_gate.py
python3 tools/bridge_call_gate.py
python3 tools/comment_audit.py
python3 tools/api_level_gate.py
python3 tools/delivery_law_gate.py
python3 tools/thesis_gate.py --selftest
python3 tools/thesis_gate.py
python3 tools/prerunner_gate.py
python3 tools/app_allowlist_gate.py
python3 tools/nodal_gate.py
python3 tools/doc_path_gate.py
python3 tools/kb_index.py
python3 tools/revitalization.py selftest
```

Every check must report **PASS**. A **SKIP** is never a **PASS**.
Any defect must be registered with detector, repair, and prevent gate in `tools/autophagy.py`.

---

## 5. COMPLETE NON-STALLING EXECUTION MANIFEST (`DK-SKILLSET-NO-STALL`)

> **Canonical Identity Note:** `SKILLSET.md` (uppercase, repo root) is the **single canonical root execution manifest** (obeying NEVER #11 One Tree and NEVER #16 One Document — no duplicate lowercase `skillset.md` is maintained). The full comparative field report contract lives in `docs/skillsearch.md` (v4.0.0), with its portable skill mirror pair at `.agents/skills/comparative-field-report.md` == `.plugin/skills/comparative-field-report.md` (v2.0.0). Enforce completeness via `python3 tools/skillset_gate.py`.

### 5.1 Onboarding Recipe for Any New Worker

1. Read `DARKITH.md` (canonical state), `AGENTS.md` (operating law), and this file `SKILLSET.md` (complete skill set).
2. Run `bash tools/ci.sh` (or record exact gate exit state as `SANDBOX_RAN` / `FAIL` / `SKIP`; never claim unrun gates passed).
3. Identify task type and jump directly to the matching skill block in §5.3 below.
4. Execute the bound command(s) and bind outputs to receipts under `proof/`.
5. If any required tool, corpus, or input is missing, emit a bounded **Blocked Report** (§5.8) naming `SEARCH_DEFICIT` or `MISSING_TOOL` and the exact one-line recovery command — never stall silently.

### 5.2 No-Stall Law (Hard Rule)

No worker may stop due to a missing external skill. Every required capability is either embedded in this file, implemented in the repository, or bound to a local command and receipt path.

- **"I don't have this skill"** → FORBIDDEN. Execute the embedded fallback in this file or emit a bounded `BLOCKED` report (§5.8) naming the exact missing tool and one-line bootstrap/recovery command.
- **"I need permission"** → valid only for destructive OS mutations or external releases; otherwise run read-only diagnostics and produce a receipt.
- **"I am an AI and cannot..."** → FORBIDDEN. Report the exact evidence level, command attempted, and factual exit result.

### 5.3 Universal Skill Index (No-Stall Table)

| Skill ID | Capability | Trigger | Bound Command / Receipt | Fallback When Tool Absent |
|---|---|---|---|---|
| `SK-BUILD-RAW` | Host-agnostic raw APK forge (no Gradle) | Any build, APK, or toolchain task | `build.sh`, `build&install.sh`, `tools/fetch_toolchain.sh`, `tools/fork_integrity_gate.sh` | Run `bash tools/fetch_toolchain.sh` or emit `BLOCKED` with missing binary (`aapt2`/`kotlinc`/`d8`/`zipalign`/`apksigner`); never invent fake wrappers |
| `SK-GATE-CI` | Strict 4-state CI & law verification | Before reporting completion or landing changes | `tools/ci.sh`, `tools/ci_receipts.py`, `tools/skillset_gate.py` | Run targeted Python/Node gates directly and explicitly list every unrun check as `SKIP`/`NOT_RUN` (never `PASS`) |
| `SK-BRIDGE-AUDIT` | Native/rendered bridge contract & 6-state probe truth | Any Kotlin bridge or `homekeeper.html` surface change | `tools/bridge_contract_audit.py`, `tools/bridge_call_gate.py` | Static Kotlin/JS audit via `tools/bridge_call_gate.py` (`dex=SKIP` honestly in source-only sandbox) |
| `SK-FIELD-REPORT` | Comparative landscape & evidence audit | Any comparison, uniqueness claim, or landscape search | `docs/skillsearch.md` (v4.0.0), `.agents/skills/comparative-field-report.md` | Use embedded invariant, ladder, output contracts, and blocked-report contract in §5.4–§5.8 directly |
| `SK-SAVF-ORACLE` | SAVF-1 total verdict parity & golden-vector oracle | Any SAVF, ledger, or admission math change | `savf.py`, `tools/test_savf_qa.js`, `tools/nt_gate.py` | Verify reference SHA-256 `e8ecd4bed7e0894277a1b89cbda9cfcc0f0b580e85868ccccd1505ab6f3384e7` recorded in `README.md` |
| `SK-OMEGA-DEFICIT` | Honest residual & deficit disclosure | Any delivery, audit, or status summary | `tools/delivery_law_gate.py`, `tools/evidence_word.py`, `tools/kb_index.py` | Record explicit `SEARCH_DEFICIT: true` / `SKIP` / `NOT_RUN` entries in report |
| `SK-BROWSER-HARNESS` | Sovereign browser security & lifecycle checks | Any browser, omnisphere, or window-manager change | `tools/omega_browser_harness.py` → `proof/receipts/omega-browser-harness.json` | Run `node tools/test_browser_gate.js`, `node tools/test_launcher_adversarial.js`, `node tools/test_unified_e2e.js` |
| `SK-DEBLOAT-TRIAGE` | 5-tier debloat formulary & OS ownership diagnostics | Any Phone Clinic / App Manager task | `tools/debloat_formulary.py`, `tools/debloat_triage_test.py` | Fail closed to `REFUSE_UNCLASSIFIED`; never bypass Android sandbox walls |

### 5.4 One Final Invariant & Objective Boundary (Verbatim — `docs/skillsearch.md` §1.1–1.2)

**One Final Invariant:**

> No indexed project occupies more than one orthogonal capability axis of the architecture; zero indexed projects enforce all axes as a single pre-verified gate. The architecture is hardware-agnostic and OS-agnostic by construction — Android is one enumerated host adapter, not the boundary. Uniqueness is not "no one else has each slice"; it is that no indexed system closes the loop across all axes simultaneously under one hardware-honest, host-agnostic, fail-closed execution contract.

**Objective Boundary:**

> The objective is a hardware+OS-autophagnostic coupler: one portable verifiable core projected onto any host through a declared adapter. Android 15 / 4 GB is the current verification venue — one instance of the coupler, not the boundary of the objective.

### 5.5 Evidence Ladder & Fail-Closed Rules

- **Evidence Ladder (ascending):** `UNVERIFIED < SEARCHED < README_CLAIMED < SOURCE_READ < SANDBOX_RAN < DEVICE_RAN` (`NOT_SEARCHED` is a scope marker, not a level.)
- **Hard Fail Rules:**
  - `SKIP ≠ PASS` — a skipped or unrun gate is never counted as passing.
  - `MONEY ≠ PROOF` — `paymentPurchasedProof: false`; payment, urgency, praise, or rhetoric cannot purchase a verdict.
  - **No absence beyond `INDEXED`** — every absence claim is relative strictly to rows in `SOURCE_LEDGER` with URL, retrieval timestamp, copy state, and evidence level.
  - **Closure variables:** `lower(P)`, `upper(P)`, `closes_all_seven_by_design`, `closes_all_seven_verified`, `host_agnostic_by_design`, `host_agnostic_verified` (never `true` without receipts from `>= 2` distinct host adapters).
  - **Anti-conflation:** Never treat Android 15 / 4 GB as the objective's boundary (`HOST_LOCK_CONFLATION`), and never treat a single regional tradition as a universal master category (`TEMPLATE_LOCK_CONFLATION`).

### 5.6 Axis-to-Skill Binding Table (`A₁`–`A₇`)

| Axis | Definition | Bound Repo Command(s) / Oracle | Receipt / Proof Path |
|---|---|---|---|
| `A₁` | Host-agnostic raw build/forge (no Gradle lock-in) | `build.sh`, `build&install.sh`, `tools/fetch_toolchain.sh`, `tools/fork_integrity_gate.sh` | `proof/ci_last.log` / APK build receipt (device/CI `COMPILED` or `DEVICE_RAN`) |
| `A₂` | Native host adapter + bridge contract audit (per adapter) | `tools/bridge_contract_audit.py`, `tools/bridge_call_gate.py` | `proof/ci_last.log` / bridge probe JSON receipt (`source_sha`, `apk_sha256`, `device_id`) |
| `A₃` | Deterministic admission pipeline with golden-vector oracle | `savf.py`, `tools/test_savf_qa.js` — golden vector SHA-256 `e8ecd4bed7e0894277a1b89cbda9cfcc0f0b580e85868ccccd1505ab6f3384e7` (`README.md`) | `proof/ci_last.log` / SAVF self-test receipt (`1/177,147` PASS exact parity) |
| `A₄` | Fail-closed proof-gating (`MONEY ≠ PROOF`, cap clamp, `SKIP ≠ PASS`) | `tools/ci.sh` (4-state exit semantics: `PASS`/`FAIL`/`SKIP`/`INACTIVE`), `tools/evidence_word.py` | `proof/ci_last.log` & `tools/evidence_ledger.json` |
| `A₅` | Self-auditing repo gates (SAVF / law gates / CI receipts) | `tools/ci.sh`, `tools/nt_gate.py`, `tools/ci_receipts.py`, `tools/skillset_gate.py`, `tools/kb_index.py` | `proof/ci_last.log` & `proof/revitalization/` sealed chain (note: `tools/savf_parity_gate.py` is absent in this tree; parity is enforced via `savf.py` + `tools/test_savf_qa.js` + `tools/nt_gate.py`) |
| `A₆` | Autophagic on-device memory/window lifecycle (Doze honesty, bounded footprint) | `tools/omega_browser_harness.py`, `tools/test_clinic_e2e.js` | `proof/receipts/omega-browser-harness.json` + on-device idle-eviction receipt (`proof/receipts/adversarial-2026-12-06T035414Z.json`) |
| `A₇` | Hardware+OS autophagnostic coupler (portable core; replaceable host adapters) | Declared host adapters (`Android 15 / 4 GB` = reference venue `V01`, not boundary; POSIX/Linux sandbox harness = second execution venue; Web/HTML surfaces) + `tools/nodal_gate.py` | `proof/receipts/omega-browser-harness.json` (`SANDBOX_RAN`) + `proof/receipts/adversarial-2026-12-06T035414Z.json` (`DEVICE_RAN`) |

### 5.7 Required Output Contracts (Comparative Field Reports)

Full specification lives in `docs/skillsearch.md` (v4.0.0) and its mirror skill `.agents/skills/comparative-field-report.md`. Every admitted comparative report MUST emit:

- **Exact Title (first, verbatim):** `COMPARATIVE FIELD REPORT — ONE FINAL INVARIANT`
- **`BOOTSTRAP_MARKER`:** `utc`, `clock_source`, `model_knowledge_cutoff`, `staleness_window_days`, `run_id`, `skill_version`
- **Invariant & Objective Boundary (§5.4 verbatim)** before any project name, and restated at closing
- **M7 Project Mapping Block** for every indexed project `P`: `Axes`, `lower(P)`, `upper(P)`, `Venue/Domain`, `ABSENCE_BASIS`, `Sources`, `Evidence`
- **`CLOSURE_CHECK`:** `lower_max`, `upper_max`, `falsification_executed`, `coupled`, `closes_all_seven_by_design`, `closes_all_seven_verified`, `host_agnostic_by_design`, `host_agnostic_verified`, `verified_hosts`
- **`CONFLATION_CHECK`:** `title_present_and_verbatim`, `field_pluralized`, `prior_turns_used_as_evidence`, `seeds_used_as_evidence`, `axes_merged`, `neighbors_framing_used`, `host_lock_conflation`, `template_lock_conflation`, `stale_as_current`
- **`SELF_AUDIT`:** predicates `P00..P17` with `ADMITTED = AND(P00..P17)`

### 5.8 Blocked-Report Contract

When blocked by a missing tool, search capability, corpus, or failed self-audit predicate, emit a bounded blocked report — never stall silently and never emit a uniqueness conclusion:

```text
COMPARATIVE FIELD REPORT — ONE FINAL INVARIANT
BOOTSTRAP_MARKER: <utc | TIME_UNVERIFIED, clock_source, skill_version>
INVARIANT: <verbatim §5.4>
OBJECTIVE BOUNDARY: <verbatim §5.4>
STATUS: BLOCKED
MISSING_TOOL / MISSING_INPUT: <exact tool, file, or scope>
RECOVERY_COMMAND: <exact one-line install/fetch/run command>
SEARCH_DEFICIT: true
SELF_AUDIT: <failed predicates named>
ADMITTED = false
```

