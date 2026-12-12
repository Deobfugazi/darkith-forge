# Verification Appendix — WHY YOUR PHONE FIGHTS YOU (v3.3, frozen)

The frozen text in `docs/WHY-YOUR-PHONE-FIGHTS-YOU.md` is the supplied v3.3, in place of v3.2 (one file, no second copy). This appendix is the only mutable part. Its claims are checked by the repo's admission gate, which re-runs every evidence command:

    python3 tools/absolution_admission.py --doc docs/WHY-YOUR-PHONE-FIGHTS-YOU.md --roman DOCTRINE \
        --claims proof/why_phone_claims.json --recon proof/why_phone_reconciliation.json

Ledger: `proof/why_phone_claims.json`; reconciliations: `proof/why_phone_reconciliation.json`; device receipt: `proof/receipts/adversarial-2026-12-06T035414Z.json`.

## 2026-12-06 — what is witnessed (re-run by the gate)

| Statement in the frozen text | Witness | Status |
|---|---|---|
| 156 checks, 0 skips (C-D7) | receipt: checks 156, pass 156, fail 0, skip 0 | witnessed on the device |
| abi arm64-v8a, pty false, streams merged (C-D8) | receipt `caps` field | witnessed |
| "A SKIP is explicitly failure" (C-D7) | the suite now prints `RESULT : INCOMPLETE` if anything is skipped; the harness accepts only `0 skipped` | witnessed after a code fix (below) |
| I1–I8 carried as written | text check | witnessed |

## Contradictions found and how each is reconciled

1. **Skip rule.** The frozen text says a skip is a failure. The suite printed `NO FAILURES (N skipped)`. Fixed in code, not in the text: it now prints `INCOMPLETE`.
2. **"Proven by executable gates" (C6, C11).** The gates prove what the Forge does. They do not prove I1–I8, C-D3 or C-D6, which are argument and prediction. The thesis carries no evidence-word bits.
3. **Hardware claims.** The frozen text says "2GB of RAM". The operator states the phone has **4GB**, so that figure in the text is wrong; the frozen text is left as written and this entry is the correction. Unrooted, price and "no PC" are likewise in no receipt. From the next device run, the suite's result file records `MemTotal` and the shell's uid (`mem`, `uid` fields), which turns RAM and root state into receipts. Until that file exists, these are operator statements, not machine-checked.
4. **I8's external facts** — sourced 2026-12-06 (record: `proof/sources/why_phone_i8_sources.json`; pages read this session through a fetch tool that returns stored copies, so each entry carries its retrieval date):

## I8 sources (2026-12-06)

| Fact in I8 | Source | What it establishes, and its limit |
|---|---|---|
| EU Digital Markets Act | [EC DMA developer portal](https://digital-markets-act.ec.europa.eu/developer-portal/app-distribution_en) | Art. 6(4): gatekeepers must effectively allow app distribution through third-party app stores or the web. The page does not use the word "sideloading". |
| DMCA exemptions | [Federal Register 2024-24563 (Justia mirror)](https://regulations.justia.com/regulations/fedreg/2024/10/28/2024-24563.html) | 37 CFR 201.40(b)(9) smartphone jailbreaking exemption, renewed, effective 28 Oct 2024. It lasts three years and must be renewed, so it is not permanent. |
| EU Right to Repair Directive | [European Commission](https://commission.europa.eu/law/law-topic/consumer-protection-law/directive-repair-goods_en) | Directive (EU) 2024/1799, apply from 31 July 2026; bars techniques that impede repair of Annex II goods unless justified. Not every product. |
| Unlockable Pixels | [Android docs](https://source.android.com/docs/setup/test/running) | `fastboot flashing unlock` on Pixel 2015+; unlocking is conditional, can be blocked by a carrier SIM lock, and wipes the device. Optional per device (`ro.oem_unlock_supported`). |
| Antitrust precedent | [Jurist](https://www.jurist.org/news/2025/08/us-ninth-circuit-affirms-antitrust-verdict-against-google-as-epic-games-prevails-again/), [Supreme Court docket 25-521](https://www.supremecourt.gov/docket/docketfiles/html/public/25-521.html) | Ninth Circuit affirmed the Epic v. Google verdict and a three-year injunction; Google's Supreme Court petition was dismissed 9 Mar 2026 on a joint stipulation, so there is no Supreme Court merits ruling. |

These establish that the instruments exist as described. They do not prove I8's causal claim that institutions, not exploits, delivered every durable gain; that remains argument (WPF-THESIS-A). Two entries cut both ways: the DMCA exemption is temporary and the Pixel unlock is manufacturer-conditioned.

## C-D9 (biographical)

A self-reported account that cannot be checked from this repository. This is a public repository and git history is permanent, so removing it later does not remove it from history.

## 2026-12-07 — v3.3 (C-D10 to C-D12) and the Fracture Scout result

**C-D10 / C-D11 (autophagic trap, anti-marketing).** Predictions and design intent. The hash chain that exists is `tools/omega_converge.py`'s: it records envelopes submitted to that engine, and `tools/ci.sh` records what a CI run does. read-only copying of the source, or running it without those, is not gated and leaves no record of the copier. This is deliberate: public read access is never blocked in the name of a gate, so the clause holds only for actors who choose to run the gates.

**C-D12 (founder's gambit).** The clause says `bash tools/ci.sh` still runs and the gates still hold. Measured on 2026-12-06 in the sandbox where this was assembled, `bash tools/ci.sh` exits 1: absolution phase, gate coverage (now fixed), synchrony pulse, delivery gate, authority migration regressions (now fixed), autophagy and fork singularity (now fixed) failed, and citation provenance, signature protocol, revitalization chain, controller behaviour, chat gatekeeper ingest, OFIF falsifier, phantom source tree, toolchain integrity, install gate and exec core were skipped for missing toolchains or inputs. The new gates (pages, doctrine, UI ratchet, omega converge) pass. Read the clause as design intent, not as a measured property. Also observed: ci.sh cycles commit into the checkout they run in.

**Fracture Scout result** (`proof/receipts/fracture-scout-run-undated.json`): 5 sources, 9 queries, 453 found, no errors, 40 listed. What it shows: a run completed. What it does not: it carries no timestamp, the score is the source's own points on each item (16 to 28), and the listed items are keyword matches ("bottleneck", "unsolved"), several unrelated to this project (a 2016 hijacking case, a treasure-hunt site). It does not show which problems the Forge solves.

**2GB.** v3.3 still says "2GB of RAM"; the corrected figure is in item 3 above.
