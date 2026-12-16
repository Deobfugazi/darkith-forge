# Termkit had no git, and `cd` could not work

Written 2026-11-10, after the Operator typed a delivery sequence into Termkit
and it failed with `fatal: not a git repository`.

## What the Operator typed

```
cd ~/darkith-forge
git fetch /sdcard/Download/darkith-apps.bundle main:ported
git merge ported
git push origin main
```

Three separate faults. None of them was the bundle.

## Fault 1: `~` is not the SD card

`HomekeeperBridge.startShell` sets:

```kotlin
env["HOME"] = host.filesDir.absolutePath
```

`filesDir` is the app's private storage, `/data/data/com.darkith.transliaison/files`.
So `cd ~` moved to an empty private directory, and `git` then reported
`not a git repository` because there was no repo there. SPI-8 says the home is
the SD card. The shell's `HOME` disagrees with the law. The repo actually lives at
`/sdcard/Darkith/repos/darkith-forge`.

Use the absolute path. `~` is not safe in this shell.

## Fault 2: `cd` never survived a command

`runCmd` sent every line to `HKB.sh(cmd)`, which is one `shellExec` call, which is
one `ProcessBuilder` — a fresh process at the bridge's `shellCwd`. A `cd` inside
that process died with it. Nothing carried over.

The bridge has `shellSetCwd`, which moves `shellCwd` for later processes, but the
Termkit page never called it. Now the page keeps the cwd itself and pushes it to
the bridge before each command:

- `cd` is handled by the page, never sent to the shell.
- `pwd` prints the page's cwd, not a hardcoded string.
- `ls` calls `fileList` on the real path. It used to print a fixed string
  (`homekeeper.html  evidence_ledger.json  results/  omega_gate.sh`) regardless of
  where you were.

## Fault 3: there is no `git` binary, so `git am` can never run here

`startShell` sets `PATH` to `nativeLibraryDir:/system/bin:/system/xbin`. The APK
ships `libaapt2.so libandroid-shmem.so libgoja.so liblua.so libproot.so
libtalloc.so libwazero.so libzipalign.so`. There is no `git`, and `PATH` does not
include Termux's `$PREFIX/bin`.

So `git fetch`, `git merge`, `git am` and `git push` cannot work from the app's
shell. Handing them to `shellExec` produced `not found`, or worse, silence.

But the bridge already carries a complete GitHub client: `netRun` with
`GitSync` — `clone`, `status`, `pull`, `push`, `sync`, `log`, `doctor`, plus
`curl` with `saveTo` and a token vault. `homekeeper.html` has used it for a long
time. **Termkit did not expose any of it.** That was the actual gap.

Termkit now has `git`, `curl` and `wget`, wired to `netRun` the same way
Homekeeper does:

| command | reaches |
|---|---|
| `cd <dir>` | `shellSetCwd` (page tracks the path) |
| `pwd` | the page's cwd |
| `ls [dir]` | `fileList` |
| `git token set\|clear\|status` | `netRun` token vault |
| `git clone owner/repo[@branch] [dir]` | `netRun` git clone |
| `git status\|pull\|push\|sync\|log\|doctor` | `netRun` git, at the tracked cwd |
| `curl [-X] [-H] [-d] [-o] [-O] [-i] [-I] <url>` | `netRun` curl |
| `wget [-O FILE] <url>` | `netRun` curl with `saveTo` |
| anything else | `shellExec`, unchanged |

`git push` and `git pull` here are GitHub REST operations, not the git binary.
They push a tree, not a commit graph. That is enough to land the six patches, and
it needs a fine-grained PAT with `Contents: read/write` on the one repo.

## How the bundle lands now

`GitSync.push` sends files that exist on disk. It does not apply a patch. So the
bundle route is:

```
cd /sdcard/Darkith/repos/darkith-forge
curl -O https://work-1-ztisaoehlcyoilix.prod-runtime.all-hands.dev/darkith-apps.bundle
```

Then either clone the bundle into a second folder with Termux's real git (if
installed), or take the six patches and let the device's own tooling apply them.
`git am` is not available in the app shell, and this document does not pretend
otherwise.

## Two more bugs the tests caught

1. **The token was echoed.** The prompt line printed the raw command, so
   `git token set ghp_…` put the secret on screen and into scrollback. The prompt
   line is now redacted to `git token set ********`.
2. **Quoted arguments were split.** `git push -m 'deliver the ported pages'`
   became four arguments and failed with `unsupported option phone'`. There is now
   a quote-aware `argv()`.

## Proof

`tools/hkb_harness/test_termkit_net.js`, 24 checks, wired into `run.sh`:

```
RESULT: 24/24 PASS
```

It asserts the commands reach `netRun` and never the shell, that the cwd moves
and is refused outside `/sdcard`, that `ls` returns real entries, that the token
is not echoed, and that `curl -o` outside `/sdcard` is refused before the bridge.

Full suite, unchanged by this work:

```
== file commander ==        RESULT: 24/24 PASS
== homekeeper/diamondkeep/termkit/omni ==  RESULT: 20/20 PASS
== termkit network ==       RESULT: 24/24 PASS
== aesthetics ==            TOTAL: 3 diffs / 5388 comparisons
HKB HARNESS: PASS
```

The pre-existing `tools/termkit_harness/run.js` scores **128/135 on the pristine
base commit too** — those seven failures are in `homekeeper.html`, which this work
did not touch.

## Still not done

`HOME` is still the app's private directory. Changing it to `/sdcard/Darkith`
would make `~` mean what SPI-8 says, but it touches every page that resolves `~`,
so it needs its own change and its own tests. Until then, type absolute paths.
