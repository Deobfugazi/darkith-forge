# HANDOFF — prime directive + tasker for the next Claude account (2026-12-16, 19:40 Manila)

> **[HISTORICAL HANDOFF SNAPSHOT — 2026-12-16]:** Archived session-handoff record preserved for provenance and technical context. It is **non-normative** where superseded; live document precedence, publication authority reconciliation (`CONFLICT-PUB-01`), and current state live in [`proof/authority_registry.json`](../proof/authority_registry.json), [`DARKITH.md`](../DARKITH.md), [`VERSION.json`](../VERSION.json), and [`proof/prime_directive_ledger.json`](../proof/prime_directive_ledger.json).

For: the next Claude instance, any account. Operator: Deo (TECNO KM4k, 4 GB, Android 15, arm64-v8a, unrooted, no pty). Package `com.darkith.transliaison`.
Repo: https://github.com/Deobfugazi/darkith-forge. Base at the time of writing: `origin/main` = `35d2a26` (author `openhands`, history was force-updated from `a94a31a`).
This file supersedes the prior retired Dec. 3 handoff note (`2026-12-03`, untracked in this tree). Where older handoffs disagree, this snapshot is newer, and `proof/authority_registry.json` governs precedence against current normative law. The NEVERS, MUSTS and invariants live in **`Standing Progress Prime Directive.md`** (the operator's file) and **`DARKITH.md`**. Read them, follow them, do not paraphrase them.

## 0. How to start (in this order)
1. Fetch the real date and time with the runtime tool. Do not assume it. (Project instructions, Constraints 15 and 17.)
2. Read the Project instructions ("MACHINE CONSTRAINT NOTICE"). Say "I haven't searched" when you have not. Never invent an error. Keep the four retrieval states apart: verified by my search, not found by my search, not searched, found only by the operator's query.
3. `git fetch origin main` and look at `git log` BEFORE you plan anything. `main` moved under the previous Claude three times today. Another agent (OpenHands) commits to it in parallel. A plan made from a stale clone cost Deo hours.
4. Read this file, then `AGENTS.md`, `proof/apps_port/REPORT.md`, `proof/BUILD_RECEIPT.md`, `TASKS.md`.

## 1. Standing rules from the operator (never relax)
- Hand over fixed source the moment it passes. Never hold a file back while you ask a question. Deo called this out and he is right.
- Answer the question he asked first. "What about my termkit" went unanswered for two days.
- Lead a correction with plain acknowledgment, then pivot. No groveling, no excuses.
- Finish the full scope. Never present partial output as finished.
- NEVER write a stub. NEVER emit a false PASS or a silent skip: an unverifiable precondition is BLOCKED. NEVER self-certify.
- NEVER push, publish, deploy, or delete his files or APKs without his explicit approval of the exact output. (He has now asked for a push once. The previous Claude had read-only access and could not. A push needs `add_repo` with `access:"push"` and his approval of the exact diff. Do not claim a push that did not happen.)
- NEVER put a PAT, key or certificate secret in a command, log, repo, bundle or APK asset. He still has an old GitHub token and `~/.git-credentials` to delete.
- D1 (direct CLD transfer) stays disabled. Payment rails stay off. Do not change the DK-CLD-007 spec unprompted. DiamondKeep is the canonical name. ClearVest is a retired namespace: do not reintroduce it.
- Commands for the phone must be copy-paste correct, with absolute paths (`/sdcard/Download/...`).
- Evidence words (SOURCE, COMPILED, SANDBOX_RAN, DIFFERENTIAL, GATED, DEVICE_RAN, DEVICE_RECORDED, REPRODUCIBLE): never conflate. A sandbox check is never DEVICE_RECORDED.
- UI laws (§7 of the Standing Prime Directive): CSS custom-property dark/light themes, Sovereign Gold as the only accent, red and green only for BLOCKED and PASS, bespoke inline SVG, no custom div modals, no outsourced CSS or JS.

## 2. State of the world, by evidence word

### Delivered to Deo today (chat file cards)
`darkith-omega-file-commander.html`, `darkith-omega-diamondkeep.html` (the Browser), `darkith-omega-termkit.html`, `dk-upgrade.sh` (v2), test files (`test_files.js`, `test_browser.js`, `test_term.js`, `lib/fakebridge.js`), and `hkb.js` (the bridge adapter).
Pinned sha256 of the pages:
- file-commander `977935eaa7990121fc6390ea8989b4902f0930a54d68f355573da62e80c1fd32`
- diamondkeep `19d9f9b81b1bc749a9063e5fedbb93bac12c14cc109fb41feb0fe25557209533`
- termkit `e4128e36131d91efaa6b33362210422030de74258734c6b4517ae2091859b098`

### SOURCE + SANDBOX_RAN (Chromium 390 px, fake bridge with injected failures)
- Files Commander 20/20, Browser 38/38, TermKit 22/22. Inline scripts pass `node --check`. No secrets found.
- Fixed: bridge name (`window.darkith`, not `window.Homekeeper`); operations report PASS only after the bridge succeeds; delete needs two taps; copy and move never overwrite; zip makes a real `tar.gz`; edit refuses to open if the read fails; private-address gate now blocks `[::1]`, 172.16–31.x, 100.64.x, `*.localhost`, `fd00::`; `dk://` passes only for an app in this build; page scan and sanitizer parse the DOM, not regex; PASS on https calls `browserOpen`; TermKit shows real `ps` and `/proc/meminfo`; every invented output removed (uid line, `[PASS] 122/122`, `OMEGA_CONVERGED_PASS`, boot-banner evidence word).
- These tests ran against my pages only. Run against the OpenHands versions on `main`, the Browser tests fail 22 of 38 (gate bypasses, `dk://` false PASS, sanitizer leaves a live `<script>`, PASS never opens). The Files and TermKit tests cannot be compared fairly because the DOM differs.

### COMPILED on the device (Deo's screenshot, Termux, 19:34)
`dk-upgrade.sh` cloned `35d2a26`, placed the three pages (sha-verified), ran `build&install.sh`: 7/7 chain steps ok, v2 and v3 signature verified (v1, v3.1, v3.2, v4 false), zipalign ok, api30 gate ok, `app-signed.apk` = 143,143,025 B, handed to the package installer. Native libs present: libaapt2, libandroid-shmem, libgoja, liblua, libproot, libtalloc, libwazero, libzipalign.
- UNVERIFIED: that Deo tapped through the install prompt, that it was an in-place update (no package conflict), and that any of the three pages ran on the phone. No DEVICE_RAN, no DEVICE_RECORDED.
- A D8 warning was in the log: "Superclass `java.lang.Object` of library class `com.darkith.transliaison.AegisReaper` is missing … desugaring of `AegisReaper;close()V`". The build continued. Look at it; do not ignore it.

### Verified by reading source on `main` `35d2a26`
- `HomekeeperBridge.netRun` "curl": `NetCore.request` returns the whole body as one `ByteArray`, then `writeBytes`. The heap limit seen on the phone is about 192 MB. Any download near the APK size dies with OutOfMemoryError. `wget` uses the same path. This is why `curl -L -o Homekeeper_OMEGA.apk` failed.
- `selfRepack` replaces only `assets/homekeeper.html`. `selfbuild` therefore cannot deliver the other pages.
- `tools/fetch_toolchain.sh` downloads an x86_64 Temurin when `java -version` is not 17 (Exec format error on the phone). It should use the system JDK 17 or fail closed on arm64. `dk-upgrade.sh` v2 works around it by forcing Termux's `openjdk-17`.
- `L-08` in `tools/delivery_gate.sh` fails on a false positive. `tools/bridge_contract_audit.py` reads `call("sin", inner)` in the symbolic differentiator (`homekeeper.html:11552`) as a bridge call. Six "missing" names (`cos exp log sin sqrt tan`) are math AST helpers. The gate also audits only the first HTML file `find | head -1` returns.
- `main` has `libproot.so` in `jniLibs/arm64-v8a/`, but no Alpine rootfs and no fetch step for one. `DarkithAlpineGuest.kt` has nothing to boot.
- `HardwareBridge.kt` is committed by OpenHands (`5aed9c3`). The previous Claude wrote a parallel draft; it was discarded. Review the committed one instead of rewriting it.

### NOT verified (state these exactly; do not upgrade)
- GitHub Actions run results (`build-apk` and "Darkith unified CI/CD" on `35d2a26`). The previous Claude's page fetch was rate-limited twice and `gh` was blocked (403). Reports from another model say build-apk passed and unified CI failed. Unconfirmed by this side.
- The `apk-latest` release asset. Three different sizes are in circulation: 142,650,870 B (run 49601328445, per the Standing Prime Directive), 146,981,063 B (`BUILD_RECEIPT.md`), and 180,617,232 B (what Deo's curl tried to allocate). Nothing explains the differences. Check the `.sha256` file.
- All device behaviour. All hardware bridges on the phone.
- `dk-upgrade.sh` was tested in the sandbox only for sha verification, clone and placement (and a tamper refusal). Its package-install and build steps were exercised only by Deo's run.

## 3. What went wrong today (do not repeat)
1. The previous Claude planned from a clone at `a94a31a` and told Deo `main` lacked work that OpenHands had already committed. It did not re-fetch. Verdicts were reversed twice.
2. It built Files, Browser and TermKit fixes and held them while it asked questions. Deo had to demand them. Hand over finished source immediately.
3. `dk-upgrade.sh` v1 did not force JDK 17, so the repo toolchain downloaded an x86 JDK on his phone (190 MB wasted, scary error text). Test the failure path of any script that touches the toolchain.
4. It told Deo a page fix was a "bug" in work he wrote blind in an isolated agent. Those pages were generated without access to the live bridge; mismatches were expected. Say what the live contract is; do not blame.
5. It lost a draft by running `git checkout -f` over an untracked file of the same path. Do not do that.

## 4. Tasker, in dependency order
Each step needs its acceptance test run, with the place (sandbox or phone) stated.

**T0. Device proof of today's install.** Ask Deo whether the installer prompt was an Update or a package conflict. Then, on the phone: Files shows his real `/sdcard/Darkith`; Browser's PASS on an https URL opens the page; TermKit's Services tab lists real `ps` rows. Record each as DEVICE_RAN with a screenshot or a result file. Nothing else is claimed until then.

**T1. Streaming downloads (fixes the OOM).** In `HomekeeperBridge`/`NetCore`, `saveTo` must stream to the file in chunks and never hold the body. Add a size and progress report. Keep the 1 MiB text cap for non-saving requests. Acceptance: `curl -o /sdcard/Download/x.apk <170 MB url>` completes on the phone with heap unchanged; checked by `sha256sum` against the `.sha256`. Needs a compile: use Termux via `dk-upgrade.sh`'s approach. Do not claim COMPILED without a real compile.

**T2. Multi-asset `selfRepack`.** Add `selfRepackAssets(dirOrJson)` and `selfbuild --assets <dir>` so one command swaps every changed file under `assets/` (not only `homekeeper.html`), realigns, re-signs, verifies each packed entry byte-identical to its source, and installs. Keep the existing byte-identity check. After T1 and T2 are in an installed APK, page-level upgrades no longer need Termux. Acceptance: change one of the four pages, run `selfbuild --assets`, the new page is what runs.

**T3. Launcher page.** Still unpatched. It ships hardcoded values (`1.94G RAM`, `7/7 GRANTS`, a fake autophagy readout, `SANDBOX · 0b00101` on tap). Port it onto the real bridge like the other three (same `HKB` adapter, same BLOCKED behaviour). Check whether `memInfo` and `sysPermissions` exist in `HomekeeperBridge.kt` on `main` first. The on-device screenshots also show the floating left rail covering the content of the Bridge panel (text clipped under the buttons). Fix the layout.

**T4. Reconcile with `main`.** `main` holds OpenHands' versions of the four pages. Deo installed mine. Do not overwrite `main` without his approval of the exact diff. Prepare a branch or `git format-patch` containing the three fixed pages plus `hkb.js` and the tests (`tools/hkb_harness/` already exists on `main`; fold the tests in, do not fork a second harness). Then ask for push access with `add_repo` `access:"push"`.

**T5. Fix `fetch_toolchain.sh` and the gates.** Never download an x86 JDK on arm64. Use the system JDK 17, or fail closed with a clear message. Fix `L-08` (match only real bridge call sites; audit every `darkith-omega-*.html` and `homekeeper.html`, not `head -1`). Investigate the D8 `AegisReaper` warning. Deo plans to delete the existing CI/CD and rebuild it uncontaminated. That is his call, not yours. If he does, every new gate must be proven against a known-bad input first, a SKIP is never a PASS, and he must see it green once.

**T6. Alpine rootfs and in-app compiler (the real "drop Termux" gap).** `libproot.so` is there. Missing: a pinned Alpine minirootfs, a fetch step with a sha256 lock (record-lock mode, fail closed on an unpinned hash), a JDK 17 and kotlinc inside the guest, and a first-boot test. The previous Claude's sandbox proxy blocked `dl-cdn.alpinelinux.org`, Termux package hosts, Maven Central and GitHub release downloads. A CI job or a run card for Deo is the route. Acceptance: Alpine shell boots offline on the TECNO and `kotlinc` compiles a one-file Kotlin program.

**T7. Hardware bridges (T4 in the Standing Prime Directive).** Review OpenHands' committed `HardwareBridge.kt`. Needed manifest permissions: BLUETOOTH_SCAN, BLUETOOTH_CONNECT, NEARBY_WIFI_DEVICES, CHANGE_WIFI_MULTICAST_STATE, NFC. Return live telemetry; log DEVICE_RECORDED on the phone. Say plainly what each family does not do (no GATT connect, NFC status only, cast opens the OS picker).

**T8. Design lead.** Deo asked Claude to lead design. He supplied references: Sketchbook-style tool grid with Create/Edit tabs, a floating dark layers panel, a textures screen with a floating toolbar, a glass "Smart Quick Panel", a frosted face-unlock dialog. Breathable workspace, floating glass panels, icon-grid tiles, rounded corners, collapsible panels. Apply to the termkit, hardware and workspace UI after T0 to T3, within the §7 UI laws.

**T9. Standing items.** DiamondKeep portals: the Ledger "Verify Chain" always returns `chainValid:true` (hashes are `seq × 2654435761`, not SHA-256); the Security portal hardcodes a passphrase. Fix, with approval for any spec change. Round-robin duty: audit DK-CLD-007 rev 2 and DK-DP-007 rev 2 for wording or status drift across all outputs. Signing: set persistent keystore secrets (`HK_KEYSTORE_B64`, `HK_KEYSTORE_PASS`, `HK_KEY_ALIAS`, `HK_KEY_PASS`) so APKs update in place. Strip or replace the 132 MiB `assets/engine/android.jar` only after tracing every consumer. Delete the old GitHub token and `~/.git-credentials` (Deo does this himself; remind him).

## 5. Environment facts for the next sandbox
- Outbound traffic goes through an allowlist proxy. Allowed: anonymous `git clone`/`fetch` of the public repo, npm, pip. Blocked (403): GitHub release downloads, `dl-cdn.alpinelinux.org`, `packages.termux.dev`, `repo1.maven.org`. `gh` returned 403 ("GitHub access to this repository is not enabled"). WebFetch of github.com pages can be rate-limited.
- Running a downloaded Kotlin compiler binary (`/tmp/ktc/.../kotlinc` from npm `kotlin-compiler@2.5.0`) was blocked by the safety classifier. Do not retry it. Ask Deo in a later message that names the action if you want it. A "kotlinc" at `/tmp/tmp.*/opt/kotlin/bin/kotlinc` is a 17-byte `exit 0` stub, and every `android.jar` under `/tmp/tmp.*` (200,000 B) is not a zip. They are test fixtures. A compile "pass" from them is a false PASS.
- JavaScript is testable here: Playwright and Chromium are installed. Fake-bridge tests are in the delivered `test_*.js` and `lib/fakebridge.js`. Real compiles happen on Deo's phone (Termux) or in CI.
- The VSM harness (`darkith-vsm-harness.html`, Project doc `claude/darkith-vsm-harness.html`, 45/45 self-test) is his "prerunner". Use it on any output before you call it proofed.
- The phone's raw shell: `shellExec` returns `exit=N` on its first line, then output. A file whose text starts with `ERROR` is indistinguishable from a bridge error, a known edge.

## 6. Delivery checklist for every round
1. Fetch the real date. 2. `git fetch` and read the log. 3. Make the change. 4. Run the tests and the VSM harness; say what ran where. 5. Send every file Deo needs (pages, scripts, tests) in the same message, with the exact phone commands using absolute paths. 6. List verified and not verified in a short list. 7. Update this file in the Project.
