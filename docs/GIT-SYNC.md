# Native GitHub snapshot synchronization

Status: implementation added; runtime/device verification pending.

## What it does

Homekeeper exposes a native Android bridge backed by `GitSync.kt`. It uses the GitHub Git Database API to reconcile a local directory snapshot with one GitHub branch. It is not a replacement for the general Git CLI and does not transfer a local commit graph or preserve local commit authorship.

The synchronizer:

- Stores the GitHub token encrypted with an AES-GCM key held by AndroidKeyStore.
- Scans a bounded local tree (2,000 files, 40 MiB total, 10 MiB per file).
- Excludes Git metadata, toolchain/cache directories, and generated APK/AAB/DEX/JAR/SO/log files.
- Uses an app-private three-way baseline to distinguish local edits, remote edits, and overlapping edits.
- Refuses overlapping changes rather than silently choosing a side.
- Creates Git blobs, a tree, and a commit for local changes, then updates the branch with `force=false`.
- Materializes remote-only changes locally and records a durable retry intent when network or API operations fail.

The queue records the target and retries against the latest working-tree contents; it is not a byte-for-byte frozen snapshot of the moment the network failed.

## Terminal commands

Run inside the Homekeeper terminal:

```sh
git-auth
git-sync-status
git-sync Deobfugazi darkith-forge main /sdcard/Darkith/repos/darkith-forge
git-sync-status
```

`git-auth` opens a separate token prompt. The token is not a shell argument and is not written to terminal history. Use a fine-grained GitHub token limited to the target repository with Contents read/write and Metadata read access. Never paste a token into a normal terminal command.

The root argument must be an existing Git working tree containing a `.git` entry. It is mandatory; the terminal refuses to default to `/sdcard` or another broad directory. Use the same root on later syncs so the private baseline remains associated with that directory.

## Conflict and recovery behavior

A `CONFLICT` result lists paths changed on both sides since the last successful baseline. Resolve those files manually, then run `git-sync` again. A `QUEUED` result records a retry intent; restore connectivity and rerun the same command. The synchronizer does not force-push.

The initial synchronization is conservative: if a local path and remote path both exist but differ and there is no baseline, it reports a conflict. It will not assume either copy is authoritative.

## Explicit limits

- GitHub only; no arbitrary Git remote, SSH transport, Git LFS, submodules, or general Git command implementation.
- Snapshot commits only; local commit history is not imported.
- File mode is currently normalized to regular non-executable files (100644); symlinks and executable-bit semantics are not synchronized.
- Large trees/files beyond the declared bounds are refused.
- A successful API response is not proof of device runtime correctness. The implementation still requires Android compilation, authenticated API testing, offline/retry testing, conflict testing, and a physical-device run.
