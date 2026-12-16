# Four uploaded apps, ported onto the real bridge

Date: 2026-12-16
Commits: `a8b45e3`, `c42fbf6` (on top of `7fd9aba`)

## What was wrong

The uploaded pages called `window.Homekeeper`. No activity ever registers that
name. `HomekeeperActivity.kt:130` registers `"darkith"`. So every file action ran
against a local mock, changed nothing on the device, and logged PASS anyway.

The diamondkeep page also called `shareIntent`, which is not in the contract at
all. The real method is `shareFiles(pathsJson)`.

## What changed

`vendor/hkb.js` is one adapter, now carried inline inside each page. It is the
only place that talks to the device. It reports whether the device did the
thing, and a mutation is never reported done without being read back.

| page | asset | was | now |
|---|---|---|---|
| file commander | `darkith-omega-file-commander.html` | 149-row fake tree, silent no-ops | `fileList` reads the device; copy/move/delete/chmod/zip run and are verified |
| homekeeper | `darkith-omega-homekeeper.html` | `"1.94G RAM"`, `"7/7 GRANTS"` hardcoded | `memInfo` and `sysPermissions` supply the real numbers |
| diamondkeep | `darkith-omega-diamondkeep.html` | `shareIntent` (does not exist) | `shareFiles`; `openWith` reported as refused, since this build ships no FileProvider |
| termkit | `darkith-omega-termkit.html` | nine invented PIDs with made-up CPU/RSS | `ps` supplies the real table; stop/restart report BLOCKED, since signalling another process needs root |
| omni player | `darkith-omega-omni-player.html` | never used the bridge | adapter present for consistency |

## Two real bugs the harness caught

1. A filename went into `innerHTML` unescaped. A file named
   `<img src=x onerror=...>` executed its payload. Filenames are escaped now.
2. The 600 ms idempotency guard swallowed a deliberate second COPY, so the
   "destination already exists" refusal never ran.

## Aesthetics

Unchanged, and measured rather than asserted:

- `<style>` blocks are byte-identical to the uploads.
- 5388 computed-style comparisons across matched element archetypes give
  3 differences. Each is an element reporting real state in the page's own
  token: `--accent` gold for a live bridge line, `--status-pass` green for
  "2/3 grants". No new colour was added, and no layout property differs.

To make the comparison fair, the ported pages are handed the original's
invented data through the bridge, so both pages hold the same elements and only
styling can differ.

## How to re-check on the phone

```sh
cd darkith-forge
npm i playwright-core
CHROME=/system/bin/chromium sh tools/hkb_harness/run.sh
```

Expected: `RESULT: 24/24 PASS`, `RESULT: 20/20 PASS`, `3 diffs / 5388`, then
`HKB HARNESS: PASS`.

Prerunner, one line per page:

```sh
node tools/prerunner-cli.js app/src/main/assets/darkith-omega-*.html --ms 900 --shots 0 --out /tmp/pr
```

## Files here

- `harness.log` — 44 behaviour cases and the style comparison
- `prerunner.log` — one PASS line per page, 0 errors each
- `aesthetics.log` — the per-page style comparison
- `contact-sheet.png` — all ten screenshots in one image
- `*-live.png` — the page with a bridge answering
- `*-nobridge.png` — the same page with no bridge, saying so instead of lying

## Not done

The APK was not built (not asked for). The AndroidX problem is untouched: these
are assets, not Kotlin.
