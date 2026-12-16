---
paths:
  - "build.sh"
  - "tools/fetch_toolchain.sh"
  - "tools/stage_engine_inputs.sh"
  - "tools/orchestration/**"
  - ".openhands/**"
  - "app/src/main/assets/engine/**"
  - "app/src/main/jniLibs/**"
---

# Raw-chain build law (injected because you touched the build apparatus)

You are editing the thing that produces the APK. These are not preferences.

1. **SPI-1 — no Gradle, ever.** The chain is aapt2 → kotlinc → d8 → zip → zipalign →
   apksigner. Gradle deadlocks a 4 GB phone. Do not add a `build.gradle`, do not call
   `gradlew`, do not "just use AGP for this one task".

2. **A build must hold the exclusive lease.** `build.sh` re-execs itself under
   `tools/orchestration/lease.py run forge-build`. Never set `DARKITH_LEASE_HELD=1` to
   skip it, and never delete `.leases/`. Two builds sharing `.forge_work` corrupt each
   other silently — measured 2026-12-16, two conversations, one worktree.

3. **The lock directory must stay outside `.forge_work/`.** `build.sh` opens with
   `rm -rf "$WORK"`. A lock file inside the wiped tree is a lock that does not exist:
   the wipe deletes the inode and the next caller locks a fresh one.

4. **`unzip` and `zip` do not exist on the target.** Use `python3 -c` with `zipfile`,
   or the shipped `zipalign.py`. A probe that shells out to `unzip` fails for every
   input and looks like a legitimate negative.

5. **`resources.arsc` and every `lib/*.so` must stay STORED and 4-byte aligned.**
   API 30+ refuses to install otherwise, with a bare "App not installed". `build.sh`
   gates this at the end; do not re-deflate them.

6. **Never ship signing material.** `assets/engine/release_key` and `release_cert`
   must not appear in a packed APK. Child APKs are signed on-device by
   `ApkSignerRunner` from `/sdcard/Darkith/keys/`.

7. **Verify from the packed bytes, not from the build log.** Open the APK with
   `zipfile` and compare each asset's SHA-256 against the repo. A build that reports
   success has proven only that the chain exited 0.

8. **State the evidence word honestly.** If the device did not run it, it is
   `DEVICE_RUN: BLOCKED`, not `PASS`. A sandbox build is `SANDBOX_RAN`.
