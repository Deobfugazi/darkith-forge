# Comment-block integrity: the 19 files, measured

Date: 2026-12-16
Tool: `tools/verify_comment_balance.sh`
Full log: `proof/comment_balance/kotlinc_comment_scan.log` (untracked, `*.log`)
Raw evidence kept tracked as: `proof/comment_balance/kotlinc_comment_scan.txt`
kotlinc: `.tools/kotlinc/bin/kotlinc` (repo-local), JDK `.tools/jdk-17.0.12+7`

## Verdict

    COMMENT BALANCE: PASS -- 0 unclosed-comment and 0 stray-prose errors in 19 files

kotlinc exit=1, but every one of the 341 diagnostics is a classpath cascade:

| category | count | cause |
|---|---|---|
| `unresolved reference` | 328 | no `android.jar` on the classpath (`android.*`, `org.json`, `BoundedExec`) |
| `overload resolution ambiguity` | 6 | types unresolved upstream |
| `cannot infer a type` | 3 | types unresolved upstream |
| `property delegate must have getValue` | 2 | `lazy` unresolved without the stdlib/Android surface |
| `variable expected` | 2 | `Intent.type` unresolvable |
| **`unclosed comment`** | **0** | **the defect class under test** |
| **`expecting a top level declaration`** | **0** | **the defect class under test** |

The absence of `android.jar` is problem #2 and was explicitly out of scope.

## What was actually found

The briefing stated 19 files carry a stripped opening `/*` at given line numbers.
Measured against the bytes, that is **not what the tree contains**:

- **18 of 19** files already have `/*` at the stated line. The marker is present.
- **`HomekeeperBridge.kt:282` is not a comment start.** It is
  `fun shellSetCwd(path: String?): String {` — live code. The file has no header
  comment at all; it begins at `package` on line 1. Its block comments are
  balanced pairs at 101-103, 498-503, 663-668 and 681-684.
- `SubstrateIngestor.kt:92` **is** a genuine `/*`, correctly identified.

So the reported defect count was wrong in both directions: 18 files were already
correct, and the one line number that would have been acted on in
`HomekeeperBridge.kt` was pointing at working code.

## Why the injector must not be run as specified

Injecting `/*` at `HomekeeperBridge.kt:282` opens a comment that does not close
until the `"*/*"` string literal on line 448. That would comment out **166 lines**
and silently erase **10 live `@JavascriptInterface` methods** from the app's bridge
(`shellSetCwd`, `shellSetEnv`, and 8 more). kotlinc confirms the resulting cascade.
A file that compiles becomes a file that loses bridge surface with no error naming
the cause.

## Why a Python scanner was not trusted

The obvious character-level scanner is wrong for exactly this defect. Once the
opening `/*` is stripped, the prose becomes code, and apostrophes in it
("the donor's string pool") are read as character literals that swallow the rest
of the file. A scanner of that shape reports **clean** on a file that cannot
compile. This was reproduced before discarding it.

kotlinc is the judge because its lexer has no such weakness. The two signatures of
the defect were pinned down against synthetic controls:

- opening `/*` removed -> `error: expecting a top level declaration`
- closing `*/` removed -> `error: unclosed comment`

## The gate was shown to bite

A gate that cannot fail is worthless, so both failure modes were planted and
re-run through the same script:

| specimen | exit | message |
|---|---|---|
| real tree | 0 | `PASS -- 0 unclosed-comment and 0 stray-prose errors in 19 files` |
| one `/*` stripped in `CssLite.kt` | 1 | `expecting a top level declaration` |
| 18 of 19 input files absent | 1 | `FAIL -- 18 of 19 input files absent; nothing was verified` |

The second control caught a real hole in the script's first draft: a missing input
makes kotlinc emit no comment error, which read as a clean pass. The script now
refuses to report anything when an input is absent or when kotlinc emits no
diagnostics at all.

## Repo gates, cross-checked

    tools/kt_comment_scan.py    TOTAL DEFECTS: 0
    tools/syntax_gate.py        PASS - 86 .kt file(s), every block comment closed
    tools/comment_audit.py      PASS - 101 .kt files, every block comment closed

Note: `comment_audit.py` **ignores its arguments** and always scans the checkout.
Pointed at a planted tree it still reported `PASS - 101 .kt files`. It is not
evidence for a specimen and should not be relied on as one; `syntax_gate.py` takes
a root and does catch the planted defect.
