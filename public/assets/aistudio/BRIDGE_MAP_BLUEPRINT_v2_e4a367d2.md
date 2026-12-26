# Unified Bridge Map — Build Blueprint (v2, source-derived)

Written 2026-12-26 for hand-off to any builder (Gemini / OpenHands / Claude). Evidence word for this document: **SOURCE** only. Nothing here is COMPILED or DEVICE_RAN.

## 0. Read this first — the leaf list is the REAL one
The earlier Gemini blueprint listed 111 leaves; **50 of them do not exist** in the code. A tree built on them certifies methods nobody can call. **Do not use them:**

`forgeRenderAsset bridgeTreeVersion bridgeRootHash bridgeAuditSummary bridgeRejuvenationStatus pingBridge bridgeCapabilities appInfo appInstall appUninstall packagePermissions uriToPath pathToUri assetList assetRead backupExport backupRestore filePickerHook homekeeperMeta contactList batteryInfo notifStatus clipboardGet clipboardSet deviceOwnerStatus deviceAdminStatus sensorList sensorRead locationLast locationRequest telephonyCarrierInfo networkState hwPermStatus hwWifiScan hwNfcStatus hwSensorCapabilities hwLocationCapabilities hwGpsStatus hwImuRead hwCameraCapabilities hwCameraOpen hwMicCapabilities hwMicOpen hwPermissionMatrix hwPermissionUngranted hwPermissionProvisioningPlan browserState downloadList downloadStart fileChooserOpen`

The real leaf set is the 111 entries of `BRIDGE_MAP` in `app/src/main/assets/homekeeper.html` (~line 3013). Their names equal the `@JavascriptInterface` set in `HomekeeperBridge.kt` (62), `DeviceBridge.kt` (23), `WebSurfaces.kt` (12), `HardwareBridge.kt` (12), `HomekeeperActivity.kt` (2). Gate rule: any name in BRIDGE_MAP not annotated in Kotlin, or annotated and not in BRIDGE_MAP → CI fails. Re-run this comparison after merging `origin/main`.

## 1. Terminology lock
- **idle** = healthy reserve capacity (never purged)
- **petrified** = dead static state (stale probe cache, orphaned frames, stuck "running" flags)
- **autophagy** = the self-sanitary rejuvenation cycle
- end state of a good cycle = **homeokinesis** (not homeostasis)

## 2. Merkle tree and BRIDGE_ROOT
- Leaf string (exact, pipe-joined, UTF-8): `name|owner|arity|returnType|cls|perm` where `perm` is the literal `null` when absent.
- `leaf = SHA-256(leafString)` hex lowercase. Sort leaves by method name (ASCII ascending).
- Parent = SHA-256(hexLeft + hexRight) over the hex strings. Odd level → duplicate last node.
- **BRIDGE_ROOT for the current 111-entry BRIDGE_MAP = `26476941beb33616f3f057b6caa3dcb5eb72a071e11fc82e8dd1a9429d361c86`** (computed from the repo's BRIDGE_MAP, python reference below). Pin it in `bridge/bridge_tree.json`. It will change whenever you add/rename a method; that is the point.
- JS: reuse `_sha256Hex` in `homekeeper.html`. Python: `tools/bridge_map_gate.py` recomputes from the HTML and compares to the pinned value. Both must agree byte for byte (test it).

## 3. Per-leaf five gates (chips on every row)
CODE_PATH (method bound on `window.darkith`) · MANIFEST_STATE (leaf in pinned tree) · RUNTIME_GRANT (permission granted or none needed) · ISOLATED_TEST (recipe ran and passed) · LIVE_DEVICE (the call actually executed on the device, not a mock).

## 4. Leaf states (no "SKIP" anywhere — not as a state, label, count or comment)
`LIVE` · `SANDBOX_OK` · `REFUSAL_OK` · `PENDING_GRANT` (name the permission, one-tap grant) · `SPECIAL_REQUIRED` · `DEVICE_OWNER_REQUIRED` (print exact `adb shell dpm set-device-owner …`) · `OS_POLICY_DENIED` · `LIED` (record the mutant) · `BLOCKED` · `MISSING` (not bound) · **`MISSING_ISOLATION(<adapter>)`** (names the adapter that has to exist; counts as NOT certified and fails the gate).
Certified = LIVE + SANDBOX_OK + REFUSAL_OK. Never wording like "author blocked".

## 5. Test paths
- **A** pure read, live on device (PIM methods: show counts only, never retain content).
- **B** real call inside scratch dir `<shellEnv().env.TMPDIR>/bridge-circuit-<runId>/` (app-private, no storage permission), or refusal proven by a Kotlin guard that returns before any side effect.
- **C** permission handler: `ERROR: permission not granted: <PERM>` → PENDING_GRANT + one-tap grant. Special/device-owner/OS-policy cases print the exact command.
- **D** adversarial mutants: for every certified leaf, feed its validator null, '', `ERROR: x`, wrong type, truncated JSON; each must be rejected. Record `{mutant, killed}`. A survivor → LIED. **Label this CONTRACT evidence; it is not device evidence.**

## 6. Headline
`N / 111 certified` plus on a second line: `device-exercised X · contract-only Y · MISSING_ISOLATION Z · pending grant P`. Never "25 / 28".

## 7. Per-method recipe table (derived from source, sorted)
Counts: A: 34, A/C: 4, B: 21, MISSING_ISOLATION: 52.

| method | owner | signature | class | path | recipe / state |
|---|---|---|---|---|---|
| apkVersion | HomekeeperBridge | () | read_only | A | LIVE read (existing probe) |
| browserClose | HomekeeperActivity | () | state_mutating | MISSING_ISOLATION | MISSING_ISOLATION(SurfaceHarnessAdapter) |
| browserOpen | HomekeeperActivity | (url) | side_effect | MISSING_ISOLATION | MISSING_ISOLATION(SurfaceHarnessAdapter) |
| cameraCapture | DeviceBridge | () | side_effect | MISSING_ISOLATION | MISSING_ISOLATION(DryRunIntentAdapter) |
| cameraList | DeviceBridge | () | read_only | A | LIVE read (existing probe) |
| cameraPickImage | DeviceBridge | () | side_effect | MISSING_ISOLATION | MISSING_ISOLATION(DryRunIntentAdapter) |
| clearDeviceOwner | HomekeeperBridge | (confirm) | state_mutating | MISSING_ISOLATION | MISSING_ISOLATION(ShadowPackageAdapter) |
| clockSetAlarm | DeviceBridge | (h, m, label, skipUi) | side_effect | MISSING_ISOLATION | MISSING_ISOLATION(DryRunIntentAdapter) |
| clockShowAlarms | DeviceBridge | () | side_effect | MISSING_ISOLATION | MISSING_ISOLATION(DryRunIntentAdapter) |
| clockTimer | DeviceBridge | (seconds, label) | side_effect | MISSING_ISOLATION | MISSING_ISOLATION(DryRunIntentAdapter) |
| contactsAdd | DeviceBridge | (name, number, email) | side_effect | MISSING_ISOLATION | MISSING_ISOLATION(DryRunIntentAdapter) |
| contactsList | DeviceBridge | (limit) | read_only | A/C | LIVE count-only; permission error → PENDING_GRANT (one-tap grant) |
| contactsSearch | DeviceBridge | (q) | read_only | A/C | LIVE count-only; permission error → PENDING_GRANT (one-tap grant) |
| copyText | HomekeeperBridge | (text) | side_effect | MISSING_ISOLATION | MISSING_ISOLATION(DryRunIntentAdapter) |
| deviceResult | DeviceBridge | (id) | read_only | A | LIVE read with benign args |
| deviceVersion | DeviceBridge | () | read_only | A | LIVE read (existing probe) |
| dialCall | DeviceBridge | (number) | side_effect | MISSING_ISOLATION | MISSING_ISOLATION(DryRunIntentAdapter) |
| dialNumber | DeviceBridge | (number) | side_effect | MISSING_ISOLATION | MISSING_ISOLATION(DryRunIntentAdapter) |
| dialTelephony | DeviceBridge | () | read_only | A | LIVE read (existing probe) |
| execBegin | HomekeeperBridge | (cmd, opts) | side_effect | B | REFUSAL proof: execBegin('','') → 'ERROR: empty command' |
| execCaps | HomekeeperBridge | () | read_only | A | LIVE read (existing probe) |
| execList | HomekeeperBridge | () | read_only | A | LIVE read (existing probe) |
| execRead | HomekeeperBridge | (id) | read_only | B | REFUSAL proof: execRead('__none__') → starts 'ERROR: no such session' |
| execSignal | HomekeeperBridge | (id, sig) | side_effect | B | REFUSAL proof: execSignal('__none__','TERM') → 'ERROR: no such session' |
| execWrite | HomekeeperBridge | (id, data) | side_effect | B | REFUSAL proof: execWrite('__none__','x') → 'ERROR: no such session' |
| fileCopy | HomekeeperBridge | (src, dst) | side_effect | B | SANDBOX real call inside scratch dir |
| fileDelete | HomekeeperBridge | (path) | side_effect | B | SANDBOX real call inside scratch dir |
| fileDirs | HomekeeperBridge | (path) | state_mutating | B | SANDBOX real call inside scratch dir |
| fileList | HomekeeperBridge | (path) | read_only | A | LIVE read (existing probe) |
| fileMove | HomekeeperBridge | (src, dst) | side_effect | B | SANDBOX real call inside scratch dir |
| fileRead | HomekeeperBridge | (path) | read_only | B | SANDBOX real call inside scratch dir |
| fileRoots | HomekeeperBridge | () | read_only | A | LIVE read (existing probe) |
| fileStat | HomekeeperBridge | (path) | read_only | B | SANDBOX real call inside scratch dir |
| fileWrite | HomekeeperBridge | (path, content) | side_effect | B | SANDBOX real call inside scratch dir |
| forgeChimera | HomekeeperBridge | (donors, html, name, pkg) | side_effect | MISSING_ISOLATION | MISSING_ISOLATION(ScratchForgeAdapter) |
| forgeNative | HomekeeperBridge | (html, name, pkg) | side_effect | MISSING_ISOLATION | MISSING_ISOLATION(ScratchForgeAdapter) |
| forgeRenderNative | HomekeeperBridge | (html, name, pkg) | side_effect | MISSING_ISOLATION | MISSING_ISOLATION(ScratchForgeAdapter) |
| fsList | HomekeeperBridge | (path) | read_only | A | LIVE read (existing probe) |
| getAppIcon | HomekeeperBridge | (pkg) | read_only | A | LIVE read with benign args |
| getInstalledApps | HomekeeperBridge | () | read_only | A | LIVE read (existing probe) |
| graftAlpineAdd | HomekeeperBridge | (pkg) | side_effect | MISSING_ISOLATION | MISSING_ISOLATION(ScratchAlpineAdapter) |
| graftAlpineDiagnose | HomekeeperBridge | () | read_only | A | LIVE read (existing probe) |
| graftAlpineExec | HomekeeperBridge | (cmd, timeoutSecs) | side_effect | MISSING_ISOLATION | MISSING_ISOLATION(ScratchAlpineAdapter) |
| graftAlpineStatus | HomekeeperBridge | () | read_only | A | LIVE read (existing probe) |
| healSource | HomekeeperBridge | (sourcePath, out) | side_effect | MISSING_ISOLATION | MISSING_ISOLATION(ScratchForgeAdapter) |
| hwBtBonded | HardwareBridge | () | read_only | A | LIVE read (existing probe) |
| hwBtScan | HardwareBridge | (seconds) | side_effect | MISSING_ISOLATION | MISSING_ISOLATION(DryRunPermissionAdapter) |
| hwCaps | HardwareBridge | () | read_only | A | LIVE read (existing probe) |
| hwLanDiscover | HardwareBridge | (type, seconds) | side_effect | MISSING_ISOLATION | MISSING_ISOLATION(DryRunPermissionAdapter) |
| hwLanInfo | HardwareBridge | () | read_only | A | LIVE read (existing probe) |
| hwNfc | HardwareBridge | () | read_only | A | LIVE read (existing probe) |
| hwOpen | HardwareBridge | (what) | side_effect | MISSING_ISOLATION | MISSING_ISOLATION(DryRunPermissionAdapter) |
| hwPermCensus | HardwareBridge | () | read_only | A | LIVE read (existing probe) |
| hwPermRequest | HardwareBridge | (mode) | side_effect | MISSING_ISOLATION | MISSING_ISOLATION(DryRunPermissionAdapter) |
| hwSensorRead | HardwareBridge | (which, ms) | read_only | A | LIVE read with benign args |
| hwSensors | HardwareBridge | () | read_only | A | LIVE read (existing probe) |
| hwUsb | HardwareBridge | () | read_only | A | LIVE read (existing probe) |
| ingestSubstrate | HomekeeperBridge | (query, lang) | side_effect | MISSING_ISOLATION | MISSING_ISOLATION(ScratchForgeAdapter) |
| installApkNative | HomekeeperBridge | (path) | side_effect | MISSING_ISOLATION | MISSING_ISOLATION(ShadowPackageAdapter) |
| launchApp | HomekeeperBridge | (pkg) | side_effect | MISSING_ISOLATION | MISSING_ISOLATION(ShadowPackageAdapter) |
| mediaList | DeviceBridge | (kind, limit) | read_only | A/C | LIVE count-only; permission error → PENDING_GRANT (one-tap grant) |
| memInfo | HomekeeperBridge | () | read_only | A | LIVE read (existing probe) |
| netRun | HomekeeperBridge | (argsJson) | side_effect | MISSING_ISOLATION | MISSING_ISOLATION(ScratchForgeAdapter) |
| notifCancelAll | DeviceBridge | () | side_effect | MISSING_ISOLATION | MISSING_ISOLATION(DryRunIntentAdapter) |
| notifPost | DeviceBridge | (title, body) | side_effect | MISSING_ISOLATION | MISSING_ISOLATION(DryRunIntentAdapter) |
| openAppDetails | HomekeeperBridge | (pkg) | side_effect | MISSING_ISOLATION | MISSING_ISOLATION(ShadowPackageAdapter) |
| openExternal | HomekeeperBridge | (url) | side_effect | MISSING_ISOLATION | MISSING_ISOLATION(DryRunIntentAdapter) |
| openFolderIn | HomekeeperBridge | (pkg, path) | side_effect | B | REFUSAL proof: openFolderIn('no.such.pkg.zz','') → 'ERROR: app not installed' |
| openOmegaScreen | HomekeeperBridge | () | side_effect | MISSING_ISOLATION | MISSING_ISOLATION(DryRunIntentAdapter) |
| openSystemOwnerGate | HomekeeperBridge | (target) | side_effect | MISSING_ISOLATION | MISSING_ISOLATION(ShadowPackageAdapter) |
| openWith | HomekeeperBridge | (path, mime, pkg) | side_effect | MISSING_ISOLATION | MISSING_ISOLATION(DryRunIntentAdapter) |
| osOwnershipStatus | HomekeeperBridge | () | read_only | A | LIVE read (existing probe) |
| pkgKillBackground | HomekeeperBridge | (pkg) | side_effect | MISSING_ISOLATION | MISSING_ISOLATION(ShadowPackageAdapter) |
| pkgListDetailed | HomekeeperBridge | (includeSystem) | read_only | A | LIVE read with benign args |
| pkgUninstall | HomekeeperBridge | (pkg) | side_effect | MISSING_ISOLATION | MISSING_ISOLATION(ShadowPackageAdapter) |
| requestStorage | HomekeeperBridge | () | side_effect | MISSING_ISOLATION | MISSING_ISOLATION(DryRunIntentAdapter) |
| selfRepack | HomekeeperBridge | (htmlPath) | side_effect | MISSING_ISOLATION | MISSING_ISOLATION(ScratchForgeAdapter) |
| selfRepackAssets | HomekeeperBridge | (dirPath) | side_effect | MISSING_ISOLATION | MISSING_ISOLATION(ScratchForgeAdapter) |
| shareFiles | HomekeeperBridge | (pathsJson) | side_effect | B | REFUSAL proof: shareFiles('[]') → 'ERROR: sharing needs a FileProvider' |
| shell | HomekeeperBridge | (cmd) | side_effect | B | SANDBOX real call inside scratch dir |
| shellEnv | HomekeeperBridge | () | read_only | A | LIVE read (existing probe) |
| shellExec | HomekeeperBridge | (cmd) | ambiguous | B | SANDBOX real call inside scratch dir |
| shellExecT | HomekeeperBridge | (cmd, secs) | side_effect | B | SANDBOX real call inside scratch dir |
| shellHistory | HomekeeperBridge | () | read_only | A | LIVE read (existing probe) |
| shellSetCwd | HomekeeperBridge | (path) | state_mutating | B | SANDBOX real call inside scratch dir |
| shellSetEnv | HomekeeperBridge | (name, value) | state_mutating | B | SANDBOX real call inside scratch dir |
| signerSignature | HomekeeperBridge | () | read_only | A | LIVE read (existing probe) |
| smsCompose | DeviceBridge | (number, text) | side_effect | MISSING_ISOLATION | MISSING_ISOLATION(DryRunIntentAdapter) |
| smsInbox | DeviceBridge | (limit) | read_only | A/C | LIVE count-only; permission error → PENDING_GRANT (one-tap grant) |
| smsSend | DeviceBridge | (number, text) | side_effect | MISSING_ISOLATION | MISSING_ISOLATION(DryRunIntentAdapter) |
| storageGranted | HomekeeperBridge | () | read_only | A | LIVE read (existing probe) |
| sysInfo | DeviceBridge | () | read_only | A | LIVE read (existing probe) |
| sysPermissions | DeviceBridge | () | read_only | A | LIVE read (existing probe) |
| sysRequest | DeviceBridge | (perms) | side_effect | MISSING_ISOLATION | MISSING_ISOLATION(DryRunPermissionAdapter) |
| translateHtml | HomekeeperBridge | (html, pkg, name) | read_only | A | LIVE read with benign args |
| unzipTo | HomekeeperBridge | (src, dest) | side_effect | B | SANDBOX real call inside scratch dir |
| verifySignerSignature | HomekeeperBridge | (signer, nonce, sig) | read_only | A | LIVE read with benign args |
| version | HomekeeperBridge | () | read_only | A | LIVE read (existing probe) |
| webSurfaceBounds | WebSurfaces | (id, x, y, w, h, vis) | state_mutating | MISSING_ISOLATION | MISSING_ISOLATION(SurfaceHarnessAdapter) |
| webSurfaceClearData | WebSurfaces | (scope) | side_effect | MISSING_ISOLATION | MISSING_ISOLATION(SurfaceHarnessAdapter) |
| webSurfaceClose | WebSurfaces | (id) | state_mutating | MISSING_ISOLATION | MISSING_ISOLATION(SurfaceHarnessAdapter) |
| webSurfaceConfig | WebSurfaces | (json) | state_mutating | MISSING_ISOLATION | MISSING_ISOLATION(SurfaceHarnessAdapter) |
| webSurfaceDownload | WebSurfaces | (id, url, name, mime) | side_effect | MISSING_ISOLATION | MISSING_ISOLATION(SurfaceHarnessAdapter) |
| webSurfaceFind | WebSurfaces | (id, query, dir) | read_only | MISSING_ISOLATION | MISSING_ISOLATION(SurfaceHarnessAdapter) |
| webSurfaceGoto | WebSurfaces | (id, url) | state_mutating | MISSING_ISOLATION | MISSING_ISOLATION(SurfaceHarnessAdapter) |
| webSurfaceImmersive | WebSurfaces | (on) | state_mutating | MISSING_ISOLATION | MISSING_ISOLATION(SurfaceHarnessAdapter) |
| webSurfaceNav | WebSurfaces | (id, action) | state_mutating | MISSING_ISOLATION | MISSING_ISOLATION(SurfaceHarnessAdapter) |
| webSurfaceOpen | WebSurfaces | (id, url) | state_mutating | B | REFUSAL proof: webSurfaceOpen('bad id!','about:blank') → 'ERROR: bad tab id' |
| webSurfaceOpenData | WebSurfaces | (id, dataUri, mime) | state_mutating | MISSING_ISOLATION | MISSING_ISOLATION(SurfaceHarnessAdapter) |
| webSurfacePermReply | WebSurfaces | (reqId, allow, remember) | state_mutating | MISSING_ISOLATION | MISSING_ISOLATION(SurfaceHarnessAdapter) |
| zipPaths | HomekeeperBridge | (pathsJson, dest) | side_effect | B | SANDBOX real call inside scratch dir |

### MISSING_ISOLATION adapters to write (Kotlin — cannot be compiled in Claude's sandbox)
52 methods have no provably safe isolation today. They can send SMS, place calls, install/uninstall, clear device owner, clear web data, fire real intents or touch the network. Each needs a native dry-run adapter that records the operation and does not perform it, and a leaf flips to certified only after that adapter exists AND its output is a real device log. Until then the UI shows `MISSING_ISOLATION(<adapter>)` and the gate fails. Do not paper over it with a mock and call it LIVE.

Adapters named: SurfaceHarnessAdapter, ShadowPackageAdapter, DryRunIntentAdapter, ScratchForgeAdapter, ScratchAlpineAdapter, DryRunPermissionAdapter.

## 8. RUN FULL CIRCUIT (one tap)
Ephemeral overlay streaming `NN/111`, each leaf in tree order, then closes itself. Hard safety: the circuit **must never** send SMS, place calls, install/uninstall, clear device owner, write outside its scratch dir, clear web data, or fire real intents. Anything not in sections 7's A/B rows does not run. After the run delete only the scratch dir it created.

## 9. One-tap autophagic rejuvenation
Purge petrified state (stale `_brProbes`, stuck running flags, orphan overlay), preserve idle capacity, reload canonical adapter table, re-run circuit, emit receipt, show `homeokinesis` only if all certified leaves re-pass. Scope: Bridge Map state only. **Must not clear user web data, tabs, files or history.**

## 10. Receipt
`proof/receipts/unified-bridge-map-<runId>.json` (on device via `fileWrite` to a Darkith receipts folder): `{runId, utc, BRIDGE_ROOT, source_sha, apk_sha256, device_id, leaves:[{m,state,gates,evidence,mutants}], counts}`. No PIM contents, no tokens. Receipt is bound to BRIDGE_ROOT; mismatch = invalid.

## 11. Files
`bridge/bridge_tree.json` (pinned root + leaves) · `tools/bridge_map_gate.py` · `tools/test_bridge_map.js` (Chromium + `tools/lib/fakebridge.js`) · edit `homekeeper.html` (`renderBridgeMap`, `_bridgeNodeStatus`, new `runBridgeCircuit`, `rejuvenateBridge`) · wire the gate into `tools/ci.sh`.
Gate fails on: any "SKIP" string in the Bridge Map code, leaf count ≠ 111, BRIDGE_ROOT drift, Kotlin/BRIDGE_MAP name mismatch, a leaf with neither a recipe nor `MISSING_ISOLATION(<adapter>)`.

## 12. Tests required
1. Full circuit against fakebridge: states match the table. 2. Mutant kill: break a fake return → LIED with mutant recorded. 3. No "SKIP" text in DOM. 4. PIM privacy: content never in DOM/receipt. 5. Scratch dir deleted, nothing else touched. 6. JS and Python roots identical. 7. Negative control: remove a recipe → gate fails.

## 13. Known unknowns (do not assert these)
- Black fullscreen / blinking on the current build is unverified on device.
- Whether Kotlin guards quoted above still hold after commit `a4a954e` (I read them at `12c3bc3`).
- The "2 LIED" probes in Hardware & Radios are not yet identified.
- Prior art: I have **not** searched the web for it.

## 14. Security reminder
A live GitHub PAT sat in plain text in an earlier transcript. Revoke it, make a minimal replacement, delete `~/.git-credentials`.
