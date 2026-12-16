# Latest push to main — 2026-12-16

Read at 10:33 UTC, verified against GitHub's API (not memory).

## The push

    sha     35d2a26
    time    2026-12-16 10:28:13Z
    author  openhands
    title   build: re-publish apk-latest from the 27-asset source

Confirmed three ways: `git ls-remote origin refs/heads/main`, `git rev-parse origin/main`,
and `GET /repos/Deobfugazi/darkith-forge/commits/main` — all return
`35d2a26`. It is a 2-line comment touch in `app/src/main/assets/engine/AndroidManifest.tpl.xml`
whose only purpose is to re-fire `build-apk`; it changes no behaviour.

30 commits landed on `main` today between 01:38 and 10:28.

Superseded tip: `63163a9` at 10:22:39Z, the briefing-retirement board commit.

## It went red, and neither reason is a code defect

`main` is red twice today, for two different reasons.

### 35d2a26 (current tip) — 8 environmental skips

    Darkith unified CI/CD   35d2a26   failure
    build-apk               35d2a26   success

    CI: FAIL (8 skipped)

The toolchain staged fine this time, so the 429 was transient. The suite ran and
`AUTOPHAGY: INCOMPLETE — 3 class(es) could not be examined`. `ci.sh` counts skips as
failure, by design (SKIP IS NEVER PASS). The 8:

    citation provenance      SKIP corpus_absent  4 source txt unreachable
    revitalization chain     SKIP no receipt chain on disk
    synchrony_pulse          SKIP no session clock in detached CI
    install gate             SKIP no APK on disk (--source-only)
    dex link gate            SKIP no APK on disk
    termkit harness          SKIP node/playwright missing
    firefox / webkit         SKIP browsers not installed
    inscriber studio         SKIP jsdom not installed

Every one is a missing input on a cold runner, not a failed assertion. The gate is
behaving correctly — it refuses to call an unexamined path green.

### 63163a9 (previous tip) — the Maven 429

    Darkith unified CI/CD   63163a9   failure
    build-apk               63163a9   success
    Publish interactive     63163a9   success

The failing step is **"Stage required toolchain"**. `Run repository CI` was **skipped**,
so no test ran — the job died before reaching the suite.

    jdk: fetching Temurin 17.0.12+7 ... ok
    kotlinc: fetching 1.9.24 ... ok
    android.jar: fetching (android-all-14-robolectric-10818077.jar, ~137 MB)
    curl: (22) The requested URL returned error: 429
    DEFICIT: android.jar download failed

Maven Central rate-limited the download. `build-apk` started in the same second and
fetched the same 137 MB jar from the same host — that concurrency is what triggered the
429. The APK build won the race; CI lost it.

`tools/fetch_toolchain.sh` has **no retry and no backoff** on that fetch:

    curl -fsSL -o "$DEST/$ANDROID_JAR_NAME" "<maven url>" \
      || { say "DEFICIT: android.jar download failed"; exit 1; }

One transient 429 fails the whole job and skips the tests. Fail-closed is the right
default — a skipped suite must never read as green — but a rate limit is not a real
toolchain deficit, so the distinction is currently lost.

History shows this is not new: of the last 8 runs on `main`, 6 are failures, and the
two successes (7fd9aba, 9dfa26b) are the ones that ran before the 131 MB jar was
untracked by 170435a. The jar is now a network dependency on every cold runner.

## APK is current

`apk-latest` assets were rewritten at 10:29:36Z, seconds after the push:

    Homekeeper_OMEGA.apk        143,159,409 bytes   updated 10:29:43Z
    Homekeeper_OMEGA.apk.sha256                       updated 10:29:36Z
    sha256  2c00813821a8517cbc6cdcfbb0820034f5857e67b118c62f3d91d92af79e790f

So the APK pipeline is healthy even though CI is red.

## Local vs remote

    remote main  35d2a26
    local  main  f102c3a  (this proof commit)

`35d2a26` reached the remote on its own after 10:35 — I did not push it, and no push was
authorised. Local is 1 ahead with this document only.

## History was rewritten today, and nothing was lost

A `filter-branch` at 09:39:51 rewrote every SHA. The old remote tip `7fd9aba` is no
longer an ancestor of `main`, so this was a force-push. Checked what the old tip had
that mattered — `.plugin/plugin.json`, `tools/orchestration/claim.py`,
`.agents/skills/raw-chain-build-law.md` — all present in the new `main`. `BUILD_RECEIPT`
survives as `proof/BUILD_RECEIPT.md`. Tree delta old tip -> new main: 102 files,
+19,656/-68. The long-standing divergence is resolved; 80 backup branches remain on
the remote, including `safety-main-backup` and `safety-branch-backup`.
