# HANDOFF AND PRONOUNCEMENT — 2026-12-10

## Verdict

NOT COMPLETE — no Homekeeper APK satisfying the requested native GitHub CI/CD synchronization has been built, signed, installed, or device-verified.

This handoff records the cut-off delivery without converting partial work into a completion claim.

## Landed source work

The following changes are now promoted to `main` (current head `15772de0e4b98debace1b46e07cfcc183001aef3`):

- `c37d39b6f5fb5dd8146becb78bdf03db2fc22479` — corrects the Homekeeper shell process contract. `BoundedExec.run` accepts a `ProcessBuilder`; the bridge now returns the builder and starts it only for the unbounded legacy shell call. This resolves the two Kotlin type errors recorded by CI on the previous main head.
- `f7022327c020ca2ac1697bc703953de4d7e3fd3a` — adds the standing delivery prime directive to the first-screen agent boot block.
- `1b63600a6b3f8a0311790698f843789052ef5777` — records the same standing directive on the durable task board.
- `3f0c19fae707a0ff2d43a77de317e449316592b2` — adds `tools/runner/build_from_repo.sh`, a fail-closed, offline-tolerant runner.\n- `bb953cd584868b5a41c26b953d93e9c2fb6ff7b0` — adds the offline/dirty-checkout safety rehearsal.\n- `fc7bb4ee0da5e5810c1d4926e18e532f93b51d4b` — wires the runner safety rehearsal into `tools/ci.sh`.\n- `031717dc07fb74c87ed9842cd454c321e569bf7b` — records the current boundary in `RESUME.md`.\n- `15772de0e4b98debace1b46e07cfcc183001aef3` — strengthens the runner safety gate to require offline bundle bootstrap and non-swallowed APK alignment/signature checks.

The compile-fix commit was promoted first, then the agent boot, task-board, runner, and handoff commits were fast-forwarded to `main` using an expected-head check. No force update was used.

## What the runner now prevents

- It does not reset, clean, or overwrite an Operator-owned checkout.
- It creates an isolated detached worktree for the build.
- It can use a local committed checkout when the remote is unreachable; it explicitly does not claim remote synchronization while offline.
- It accepts a bundle only after Git verifies it and its delivery tip descends from the selected base.
- It refuses to apply the uploaded patch blindly. That patch fails against the uploaded 2026-11-25 source archive.
- It refuses to build while native `GitSync.kt` and terminal bridge wiring are absent.
- It refuses the current asset-based child-signing design until the private signing key is moved out of APK assets and protected by Android Keystore.

## Evidence

- Runner shell syntax: PASS (`bash -n`).
- Offline preservation rehearsal: PASS — against a temporary Git checkout with no `origin`, the runner selected local HEAD, created an isolated worktree, stopped at the missing `GitSync.kt` admission marker, and left the source checkout unchanged.
- Uploaded patch compatibility: FAIL — `git apply --check` fails against the uploaded repository archive at `homekeeper.html`, `ClipHistory.kt`, and multiple index/proof files.
- CI run 534 was started for commit `fc7bb4ee` (runner safety gate included) and was still in progress when this handoff was refreshed. The latest `RESUME.md`-only commit is `031717dc`; read run 534's complete result before claiming the source cut green.
- Device build/install/runtime: NOT RUN. No APK or TECNO device receipt was produced.

## Open blockers

1. The current `main` source has no `GitSync.kt`. The native GitHub REST synchronization implementation described in the earlier cut-off conversation is not present in the accessible uploaded source or current main branch.
2. The current `ApkSignerRunner.kt` loads `engine/release_key` from APK assets. The source itself calls this a private key shipped inside the APK. The current delivery runner correctly refuses this.
3. The uploaded keyboard invariant document explicitly records implementation admission as open. The current main branch has keyboard source, but its complete invariant gates and target-device receipts still need verification.
4. The five-file device handoff is not complete. The exact-base bundle and final handoff package must be generated only after the complete source commit is promoted or its exact base is frozen.

## Required next closure

- Implement and test native GitHub synchronization in the shipping Kotlin bridge and terminal call path.
- Persist credentials in a protected app-private/Android Keystore-backed store; redact all token-bearing inputs and outputs.
- Implement durable offline pending operations and reconnect replay with idempotency, expected-head checks, and explicit conflict preservation.
- Move child signing identity out of APK assets; revise the signer, staging script, source gates, and APK gates together.
- Run repository CI and all relevant Kotlin/terminal/network tests; no required gate may be silently skipped.
- Build the APK, verify dex/runtime dependencies, alignment and signature, install on the TECNO device, and record receipts under `/sdcard/Darkith/results/`.
- Deliver the complete handoff set together: runner, exact-base bundle if needed, adversarial suite, flex suite, and this handoff.

## Operational truth

Remote synchronization requires a network path. Offline operation means local work remains usable and durable, with a visible pending-sync state; it does not mean a disconnected phone can change GitHub. A remote push is claimed only after the remote ref is observed at the resulting commit.

No APK is attached to this handoff. No device installation is claimed.
