# Latest push to main — 2026-12-16

Read at 10:33 UTC, verified against GitHub's API (not memory).

## The push

    sha     63163a9
    time    2026-12-16 10:22:39Z
    author  openhands
    title   board: the 19-files briefing is CLOSED, and the seed that replayed it is retired

Confirmed three ways: `git ls-remote origin refs/heads/main`, `git rev-parse origin/main`,
and `GET /repos/Deobfugazi/darkith-forge/commits/main` — all return
`63163a92d6aae2b856c8a20120f948fb58096113`.

29 commits landed on `main` today between 01:38 and 10:22.

## It went red, and the reason is not the code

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

## Local is 1 ahead

    35d2a26  build: re-publish apk-latest from the 27-asset source   (unpushed)
      +2 lines in app/src/main/assets/engine/AndroidManifest.tpl.xml

It is a deliberate no-op touch: a comment that re-fires `build-apk`, whose path filter
watches `app/**`. It changes no behaviour. Not pushed — no push was authorised.

## History was rewritten today, and nothing was lost

A `filter-branch` at 09:39:51 rewrote every SHA. The old remote tip `7fd9aba` is no
longer an ancestor of `main`, so this was a force-push. Checked what the old tip had
that mattered — `.plugin/plugin.json`, `tools/orchestration/claim.py`,
`.agents/skills/raw-chain-build-law.md` — all present in the new `main`. `BUILD_RECEIPT`
survives as `proof/BUILD_RECEIPT.md`. Tree delta old tip -> new main: 102 files,
+19,656/-68. The long-standing divergence is resolved; 80 backup branches remain on
the remote, including `safety-main-backup` and `safety-branch-backup`.
