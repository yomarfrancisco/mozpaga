# Manuscript evidence register

Version 3 of *Two Clocks, One Float* should cite this register. Evaluation seeds 7000–7099 stayed closed. All figures below are development-seed results.

Recommended specification: `manuscript-v2-ledger`.

Version 2 (`manuscript-v2`) remains the reproducible review-kit baseline. Archived results stay historical.

Machine-readable sources are under `research/results/paper/`. Definitions are in `research/PAPER_METHODOLOGY.md`.

## Main paper

| Item | Use | Source |
|---|---|---|
| Order-averaged interaction, ledger | Primary ranking-interaction result: 19.66 | `ledger-balanced.json`; `headlines.json` |
| Recovery-first path advantage | 14.17 on the order average | `ledger-balanced.json` |
| Customer-first path advantage | −5.49 on the Version 2 order average; ledger accept-all headlines match | `v2-balanced.json`; `headlines.json` |
| Five matched clock schedules | Equal, customer-only, recovery-only, aligned, opposing; four policy means, C, R and I | `mechanism.json` |
| Aligned versus opposing | Opposing minus aligned interaction 34.29, with t and bootstrap intervals | `mechanism.json` `diffs` |
| Diversity versus clone | Order-averaged path recovery-first; clone does not substitute for diversity when bank pools stay fixed | `diversity.json` `ledger` |
| Learned admission, order-averaged | No tested ledger configuration meets observed 99% | `frontier.json` `ledgerOrderAveraged` |
| Informed admission, order-averaged | Observed and confidence-bound reliability, refused demand, outstanding commitments, capital use | `frontier.json` `ledgerOrderAveraged` |
| Theory | Proposition 2 and Table A numerical check | `theory.json` |

Do not present 48.35 as the order-robust interaction.

Do not claim that learned admission meets 99% reliability on the order-averaged manuscript specification.

## Robustness appendices

| Item | Use | Source |
|---|---|---|
| Version 2 original-order interaction | 48.35 audit baseline | `v2-original.json` |
| Version 2 order-averaged Table 2 | Review-kit reproduction | `v2-balanced.json` |
| Version 2 matched-clock change | 39.55 | `matched-clock.json` |
| 24 fixed priority orders | Version 2 and ledger | `priorities.csv`; `priorities-ledger.csv` |
| Episode-random and decision-random ties | 24 streams each | `ties.json` |
| Censored-duration robustness | Completed-mean versus KM-RMST | `censoring.json` |
| 720 diversity priority orders | All six-path orders, paired differences, t and bootstrap intervals | `diversity.json` |
| Table 5 and Table 5A | Original-order and order-averaged admission, Version 2 and ledger | `table5.json`; `table5a.json` |
| Original-order ledger frontier | Audit diagnostic, including cap 26 on-time 131.975 | `frontier.json` `ledgerOriginal` |
| Version 2 original-order frontier | Review-kit capital points | `frontier.json` `v2Original` |
| Pass counts | 16 / 12 / 7 at 30/26, 30/30 and 70/60 | `table5a.json`; `headlines.json` |
| Figures | Mechanism interaction; diversity minus clone | `research/figures/paper/` |

Original-order cap 26 still reaches observed 99% with one failed development episode. That is not established 99% episode reliability.

## Historical only

| Item | Why historical | Source |
|---|---|---|
| Archived seed 1000 path recovery-first on-time 170 | Repository default before manuscript mode | `manuscriptSpec.test.ts` |
| Corridor 20.7% unpaired table | Earlier milestone; not a manuscript result | `research/RESULTS_REGISTER.md` R1 |
| Paired corridor comparison | Earlier milestone | R2 |
| `pnpm research:within-bank` interaction 50.92 | Archived specification, not Version 3 | R5 |
| `pnpm research:admission` original-order frontier | Archived / earlier recycling record | R8–R9 |
| Clone 187.225 versus strong 187.250 | Archived within-bank command | R11 |
| `76fa67aa` raw outputs | Preserved original record | `research/results/raw/original-76fa67aa/` |

Historical numbers are not rewritten.

## Not for public performance claims

These development-seed results do not support live, production or public performance claims. The repository licence is unchanged. This register does not publish an external archive.
