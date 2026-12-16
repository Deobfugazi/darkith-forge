# BUILD RECEIPT — APK that actually contains the ported pages

**Built:** 2026-12-16T08:42Z on the raw NT IX 7-step chain (aapt2 -> kotlinc -> d8 -> zip -> zipalign -> apksigner). No Gradle (SPI-1).

## Artifact
- File: `app-signed.apk` -> published as `dist/Darkith-2.1.0-omega.apk` and `delivery/Homekeeper_OMEGA.apk`
- Size: 146,981,063 bytes
- SHA-256: `2f7d46903ca2e50c679fe721f1a858262d59a6c2bc17daff82f64147fce5fb43`
- Signature: v2 `true`, v3 `true` (`apksigner verify --print-certs`)
- resources.arsc STORED: yes (API 30+ install requirement); no lib/ DEFLATED violations

## The 7 pages that were absent from the previously shipped APK
All PRESENT in this build:
- assets/darkith-omega-clearvest.html
- assets/darkith-omega-diamondkeep.html
- assets/darkith-omega-file-commander.html
- assets/darkith-omega-homekeeper.html
- assets/darkith-omega-omni-player.html
- assets/darkith-omega-termkit.html
- assets/games/garden-duel.html

Asset reconciliation: repo 27 files (excluding the 2 signing secrets the chain intentionally drops),
APK 27 files. `MISSING: NONE`. Secrets `assets/engine/release_key` and `release_cert` correctly excluded.

## Why the previously served APK did not contain them
`dist/Darkith-2.1.0-omega.apk` was dated 2026-12-14 13:29; the ported pages were written
2026-12-16 06:31-08:25. The old artifact predated the work by two days. It had 22 assets and
no termkit at all. It was never rebuilt, so nothing it contained could reflect the ports.

## Chain steps observed in the log
1/7 aapt2 compile ok | 2/7 aapt2 link ok | 3/7 kotlinc ok (whole app, 25s)
4/7 d8 ok -> classes.dex | 5b/7 template.dex regenerated | 6/7 zipalign ok | 7/7 apksigner ok

The full-app kotlinc pass compiled every Kotlin file with **zero** syntax or
"unclosed comment" errors, which independently refutes the premise that 19 files
were comment-damaged.

## Harness
`tools/hkb_harness/run.sh` -> **RESULT: 28/28 PASS**, aesthetics 3 diffs / 5388 comparisons,
`HKB HARNESS: PASS`.
