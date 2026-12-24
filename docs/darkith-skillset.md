---
name: darkith-skillset
description: Operating rules for an AI agent working in the Darkith Forge / Omega repository. Points to the canonical files for the evidence word, the omega.converge verifier, the frozen doctrine and the Homekeeper UI invariant. It restates none of them, so there is one copy of each law.
---

# Darkith skillset

This file is a router. Every law lives in exactly one file; read that file, do not trust a restatement. Provenance: sanitized from a supplied draft on 2026-12-06 (citation-tag debris removed, the pasted code listing dropped because it is superseded by the tested implementation, restated laws replaced by pointers). The sanitization is checked by `proof/skillset_claims.json`.

## Where each law lives

| Topic | Canonical file | What checks it | State |
|---|---|---|---|
| Evidence word (bits, claim thresholds) | `tools/evidence_word.py`, `tools/evidence_ledger.json` | `tools/evidence_word.py` in `tools/ci.sh` | enforced |
| `omega.converge` verifier (φ1–φ7) | spec `docs/OMEGA-CONVERGE.md`, code `tools/omega_converge.py` | `tools/tests/omega_converge_test.py` | library only: no HTTP endpoint, no vendor adapters (`docs/OMEGA-CONVERGE-APPENDIX.md`) |
| Frozen doctrine v3.3 | `docs/WHY-YOUR-PHONE-FIGHTS-YOU.md`, mutable appendix `docs/WHY-YOUR-PHONE-FIGHTS-YOU-APPENDIX.md` | `tools/absolution_admission.py --doc` with `proof/why_phone_claims.json` | admitted; contradictions reconciled in the appendix |
| Homekeeper UI invariant | spec `docs/UI-INVARIANT-HOMEKEEPER.md`, appendix `docs/UI-INVARIANT-HOMEKEEPER-APPENDIX.md` | `tools/ui_invariant_gate.py` (ratchet) | specification; partly measured, six browser gates not implemented |
| Launchpad site | `README.md` (canonical) | `tools/build_launchpad.py` | enforced in `.github/workflows/pages.yml` |
| Device results | `/sdcard/Darkith/results/adversarial-<time>.json` (committed copies in `proof/receipts/`) | `tools/omega_converge.py` trusts only clean arm64 results | receipt records `mem` and `uid` from the next device run |
| Diamond Arkith Homekeeper Formulary | `SKILLSET.md`, `DARKITH.md` | `tools/omega_browser_harness.py`, `tools/delivery_law_gate.py` | enforced in CI and adversarial harness |
| SAVF-1 Universal Audit Engine | `savf.py`, `savf.html`, `app/src/main/assets/savf_core.html` | `python3 savf.py selftest`, `tools/nt_gate.py`, `tools/test_savf_qa.js` | enforced (1/177,147 PASS total verdict parity) |
| Full Adversarial Suite (156/156 phone receipt) | `tools/bench/darkith_adversarial.sh`, `tools/bench/darkith_adversarial_omega.sh` | `proof/receipts/adversarial-2026-12-06T035414Z.json` | 156/156 DEVICE_RECORDED; 70 pass / 1 skip on POSIX host |

## Rules for an agent

1. A claim is allowed only when the proof bits it requires are present (`tools/evidence_word.py`). A SKIP is never a PASS; the suite prints INCOMPLETE if anything is skipped.
2. Do not upgrade a bit you did not produce this session. Screenshots never set `DEVICE_RECORDED`; only a result file does.
3. Frozen clauses are never edited. Corrections, sources and contradictions go to the matching appendix, and each appendix claim is re-run by `tools/absolution_admission.py`.
4. Use `tools/omega_converge.py`; do not paste a verifier from a draft. The draft listing trusted caller-supplied ground truth and proof masks and could not replay (`docs/OMEGA-CONVERGE-APPENDIX.md`).
5. In the Homekeeper terminal run scripts with `source /sdcard/Download/<file>.sh`, never `sh <file>`.
6. Report host facts only from a receipt (`caps`, `mem`, `uid`), never from prose. The shell's reality is `arm64-v8a`, `pty: false`, `streams: merged`; the bundled bash launcher is used when it is shipped and executable, otherwise the system shell.
7. `tools/ci.sh` runs cycles that commit into the checkout they run in. Run it in a scratch clone, never in the tree you are about to deliver.
8. Never block read-only public access in the name of a gate. Gates bind those who run them; they do not track or stop readers.

## Known gaps

See the three appendices. The short list: the UI invariant's browser gates, the omega.converge HTTP endpoint and vendor adapters, Tier 3, and device receipts for the rebuilt tier launchers.
