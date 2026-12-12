# Darkith Keyboard — DK-SIC-001 merge record

The repository already ships a system keyboard: `app/src/main/java/com/darkith/transliaison/ime/`
(service, view, lexicon, SQLite clipboard history, preferences, settings) and the release
`releases/keyboard-omega-2.1.0`. A later source bundle, *Darkith Keyboard MVP Source Bundle (DK-SIC-001)*,
describes a smaller implementation of the same specification in package `darkith.keyboard`.

That bundle is **not** added as a second keyboard. It would register a second input method and duplicate
the file names `Elrp.kt` and `DarkithImeService.kt` at a different path with different bytes, which the
fork-singularity gate forbids. Its content is merged into the existing keyboard instead. Where the two
disagreed, the bundle's behaviour was ported; the drawn view was later rewritten (see docs/ONLINE-SYNC-DK-OMEGA-009.md §4).

## What changed in the existing keyboard

| Area | Before | Now |
|---|---|---|
| Space and punctuation | appended to the composing word, so a whole sentence stayed one composing span; autocorrect and next-word never ran | a non-word character ends the word, finishes the composing region, commits the separator |
| Autocorrect | the preference existed and nothing read it | applied on a word boundary only when enabled: invalid word, distance-1 correction, rank within a margin, else the raw input is kept |
| Enter | always performed the editor action, ignoring `IME_FLAG_NO_ENTER_ACTION`; inserted `\n` otherwise | honours the flag; sends a real Enter key; finishes composing first |
| Backspace | `deleteSurroundingText` | key event, so editors of type `TYPE_NULL` receive it |
| External cursor move | composing state kept after the editor dropped its region | `onUpdateSelection` clears it |
| Clipboard | a clip judged sensitive was stored **and pinned** (kept forever); the platform sensitive marker was ignored | a platform-marked or secret-looking clip is never stored; nothing is pinned by default |
| Personal vocabulary | none | add-word candidate, persisted, removable, resettable, exportable |
| Learning / incognito | none | two preferences with runtime effect |
| Prediction | none after a space | pinned bigram seed `BIGRAM-seed-v1`, a baseline only |
| Lexicon | about 150 words | plus 211 unpinned starter words from the bundle, deduplicated |

The decisions live in `app/src/main/java/com/darkith/transliaison/ime/ImeLogic.kt`, free of Android objects, so `tools/ime_logic_test.sh` compiles the
shipping `Elrp.kt` and `ImeLogic.kt` on a plain JVM and checks them.

## Gate status (honest)

Per the evidence word, a claim needs every bit it requires. For every row below the device bits are not set:
this keyboard has not been run on a phone since these changes.

| Gate | Status | Evidence now |
|---|---|---|
| G1 IME registration | OPEN | manifest entry exists; a picker screenshot and a switch on the phone are still needed |
| G2 real text editing | OPEN | composing, boundary, Enter and backspace logic written; no two-app device run |
| G3 input-type privacy | PARTIAL | sensitive-editor decisions tested on a JVM; no device check that nothing is learned or captured |
| G4 lexical resource | OPEN | the starter list is unpinned: no version, licence, attribution or checksum |
| G5 correction utility | OPEN | the policy is tested; the margin is a placeholder with no declared typo corpus |
| G6 prediction utility | OPEN | bigram seed only; no comparison against a frequency baseline |
| G7 personalization | PARTIAL | add, persist, remove, reset and export exist; no sensitive non-contamination test on a device |
| G8 clipboard history | PARTIAL | admission policy tested; persistence and search are not re-tested here |
| G9 preference coupling | PARTIAL | autocorrect, learning and incognito now change behaviour; no failing-if-UI-only test |
| G10 sync | OPEN | not started |
| G11 resource closure | OPEN | not measured against a budget |
| G12 build and reproducibility | PARTIAL | compiles with the raw chain; the release APK `keyboard-omega-2.1.0` is not rebuilt from this source |
| G13 failure and rejection | OPEN | no named deficits for the keyboard |
| G14 evidence and change control | PARTIAL | this record |

## Not done

The release APK was not rebuilt, the starter lexicon was not pinned, and no row above is device-proven.
