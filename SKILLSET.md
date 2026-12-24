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

---

## 4. GAPLESS ADVERSARIAL VERIFICATION SUITE

Verification requires executing real assertions across all layers:

```bash
# 1. Pure Logic & Invariant Unit Tests (node:test)
node --test tools/test_clinic_logic.js

# 2. End-to-End Headless Playwright Verification
node tools/test_clinic_e2e.js
node tools/test_launcher_adversarial.js
node tools/test_file_commander_adversarial.js
node tools/test_fc_to_browser_e2e.js
node tools/test_termkit_sync.js

# 3. Hash-Bound Omega Browser Security Harness
python3 tools/omega_browser_harness.py
python3 tools/omega_browser_harness.py --verify
python3 tools/omega_browser_harness.py --selftest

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
