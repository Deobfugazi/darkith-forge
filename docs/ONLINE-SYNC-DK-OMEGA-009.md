# Online terminal, GitHub sync, download bridge, keyboard layout — DK-OMEGA-009

Status of every statement below is bounded by the evidence word: **sandbox-run on a JVM / headless browser, not yet device-run**.
Nothing here is claimed as working on the TECNO device until a device receipt is recorded.

## 1. Terminal online (curl, wget, git)

The Homekeeper terminal is pure JavaScript and has no sockets, so online access goes through one bridge call,
`netRun`, implemented in `app/src/main/java/com/darkith/transliaison/GitSync.kt` (`NetCore`, `MiniJson`, `GitSync`).

| Command | What it does | Limits stated up front |
|---|---|---|
| `curl [-X][-H][-d][-o][-i][-I][-f]` | real HTTPS request; `-o FILE` writes bytes under `/sdcard` | https only; `-k` refused; text output capped at 1 MB; no cookies/proxies |
| `wget [-O FILE] URL` | download into the current `/sdcard` folder | same |
| `git token set <PAT>`, `clear`, `status` | token kept in app-private storage, **sent only to GitHub hosts**, never printed | typed text may sit in terminal history |
| `git clone owner/repo[@branch] [dir]` | tarball download, one request | default folder `/sdcard/Darkith/repos/<repo>`; symlinks skipped; 20,000-file cap |
| `git status` / `git log -n N` | local diff against the clone's base; commit list from GitHub | |
| `git pull` | fast-forward unmodified files; conflicting files keep your version and save upstream as `<name>.theirs` | no merge of file contents |
| `git push [-m msg]` | blobs, tree, commit, then a **non-forced** ref update; refuses if the remote moved | needs a token with Contents write |
| `git sync [-m msg]` | pull, then push if there were no conflicts | |
| `git doctor` | token / network / repo diagnosis; works with **no network** and lists the local changes waiting | |

Transport failures and 5xx/429 are retried with backoff for reads and for idempotent writes (blob creation); a push is never retried blindly, and nothing on GitHub changes until the final non-forced branch update, so every command is safe to run again. With no network the commands fail with a plain message and your edits stay on disk.

This is a GitHub REST sync, **not the git binary**: no history is stored locally, no branches/rebase/stash. "Always in sync" is a
command you run (`git sync`), not a background service; nothing syncs while the app is closed.

Evidence: `tools/git_sync_test.sh` compiles the shipping `GitSync.kt` and runs it against a local mock of the GitHub REST API
(real git blob hashing): clone byte-exact, exec bit, pax long paths, push/pull round trip, a remote that moved, conflicts,
token scoping across a redirect to another host, path-traversal tarball entries, error text never containing the token.
It does **not** talk to github.com.

## 2. Download bridge (self-install playkit §5)

`BlobDownload.kt` + `BlobCore.kt`: `blob:` and `data:` downloads in both WebViews (terminal and in-app browser) are resolved in the page and
saved to Downloads through `MediaStore`. Each request carries a one-time nonce minted by the download listener, so an arbitrary web page that
sees the interface cannot write files. `tools/blob_download_test.sh` tests the pure decisions (parsing, size cap, name safety).
The MediaStore write itself is Android code and is **unverified until run on the device**.

## 3. Home app and device owner (playkit §2–4)

The activity now carries a HOME/DEFAULT intent filter, so Android lists Darkith as a selectable Home app; nothing is set for you.
`playkit status|home|recover|owner` in the terminal gives the exact recovery commands for the real package `com.darkith.transliaison`.
**Device Owner is deliberately not implemented**: it would need `testOnly` (breaks normal installs), a wipe-data policy this build must not hold,
and an account-free device. It needs its own reviewed change.

## 4. Keyboard layout (replaces the 3-row view)

`KeyLayout.kt` holds geometry and state machines free of Android objects; `DarkithKeyboardView.kt` draws it.
Number row (setting), three pages (letters, symbols 1, symbols 2) reaching every printable ASCII character, comma and period on the letters page,
language-switch key, long-press alternates (accents, digit/fraction alternates, more punctuation), double-tap caps lock,
auto-capitalisation from the editor's own caps mode, hold-to-repeat backspace, key preview, haptics, dark/light/system theme,
one-handed mode, key-height and long-press-delay settings. `tools/ime_layout_test.sh` covers reachability, hit-testing in gaps and insets,
popup clamping and the shift state machine on a JVM. Drawing, haptics, multi-touch timing and the IME switch are **device-unverified**.
An earlier revision of this record described the existing keyboard as "fuller" than the bundle's; that was wrong. The old view had three
letter rows and a symbols key that did nothing. It was replaced, not kept.

## 5. Conformance model (DK-CLD-007 / DK-DP-007)

`tools/darkith_conformance.py` is the supplied reference model, byte-identical (sha256 `e19244ea…486b42`). It runs V01–V19, 19 mutants and
5 harness self-tests against **a model, not this repository**. The CLD components are 0 of 12 bound to repository code; V15b and V19b are
unmet; the release predicate is not met. Nothing in this commit changes that.

## 5a. Delivery-directive blockers closed in source (realigned to main 5776657)

Main's standing delivery directive named three open blockers. Their state in this cut:

- **Signing key out of the APK.** `app/src/main/java/com/darkith/transliaison/ApkSignerRunner.kt` now signs with an Android Keystore RSA-2048 key generated on first use; `tools/stage_engine_inputs.sh`
  no longer stages `release_key`/`release_cert`. Evidence: SOURCE, COMPILED. Not DEVICE_RAN. Child apps minted with the old embedded key carry a different
  signing identity, and the new key is lost if app data is cleared.
- **Token at rest.** `app/src/main/java/com/darkith/transliaison/TokenVault.kt` encrypts the GitHub token with a non-extractable Keystore AES-GCM key. Evidence: SOURCE, COMPILED. Not DEVICE_RAN.
- **Offline persistence and replay.** `app/src/main/java/com/darkith/transliaison/GitSync.kt` records an interrupted push in the repo sync metadata file and `git sync` replays it under the stale-head guard.
  Evidence: SOURCE, COMPILED, SANDBOX_RAN against the local mock (offline persistence, replay, cleared after success, no token on disk).

Main's `tools/runner/runner_safety_test.sh` had two pattern bugs that made it fail against main's own runner; both are corrected in this cut.

## 6. Not done in this cut

Device receipt; the keystone HTML artifacts listed in the connector handoff manifest (the files were not supplied, only the manifest);
the repo adapter for the 12 CLD components; Tier 3; payment rails (disabled); direct CLD transfer (D1 RETAIN_DISABLED).
