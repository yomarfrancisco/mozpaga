# Publication manifest

This manifest links proposed manuscript items to the technical companion record. It does not add findings.

Status labels:

- **Reproduced**: regenerated on this branch from documented commands
- **Exploratory**: development-seed result, not an evaluation-set result
- **Historical**: preserved original record
- **Superseded**: retained, but no longer the current interpretation
- **Unverified**: not independently re-run in this release

Evaluation seeds 7000–7099 remain closed.

## Proposed tables

| Item | Claim | Status | Source |
|---|---|---|---|
| Historical corridor table | Policy B 0.902; SAC 1.088; 20.7% | Historical, reproduced | `pnpm compare`; `results/raw/historical-compare.txt`; register R1 |
| Paired corridor table | Sequential 3.779; B 2.741; SAC 3.257; SAC vs B 0.516 [0.445, 0.586] | Reproduced, exploratory; supersedes R1 for interpretation | `pnpm compare:paired`; `results/corridor.json`; register R2 |
| Customer-first within-bank table | Homogeneous 191.10 / 191.10; weak 163.82 / 210.13; strong 105.67 / 107.13 | Reproduced, exploratory | `pnpm research:within-bank`; register R4 |
| Interaction table | Strong CF path-bank 1.45 [-3.07, 5.97]; RA no-explore 52.38 [44.14, 60.61]; DiD 50.92 [40.99, 60.86] | Reproduced, exploratory | `results/within-bank.json`; register R5 |
| Clone and diversity table | No-explore path: strong 187.25; clone 187.225; diversity 221.00; bank diversity 209.10 | Reproduced, exploratory | `results/within-bank.json`; register R11 |
| Reliability table | Cap 26 131.975 / 0.998487; cap 30 148.900 / 0.989862 | Reproduced, exploratory | `results/recycling.json`; register R8 |
| Capital frontier table | Learned observed 99% stays near 132; informed observed 99% rises 151.425 / 224.625 / 280.725 / 306.675 | Reproduced, exploratory | `results/figure-selection.json`; register R9 |

## Proposed figures

| Figure | File | Status | Source |
|---|---|---|---|
| 1 Shared liquidity architecture | `figures/01-shared-liquidity-architecture.svg` | Schematic of the recorded world | `withinBankWorld.ts` |
| 2 Customer and recovery timelines | `figures/02-customer-recovery-timelines.svg` | Schematic of recorded clocks | `withinBankWorld.ts` |
| 3 Information-allocation interaction | `figures/03-information-allocation-interaction.svg` | Reproduced, exploratory | `results/within-bank.json` |
| 4 Clone, diversity and added bank | `figures/04-identical-versus-diverse-paths.svg` | Reproduced, exploratory | `results/within-bank.json` |
| 5 Reliable capital frontier | `figures/05-reliable-capital-throughput-frontier.svg` | Reproduced, exploratory | `results/recycling.json`; `results/figure-selection.json` |
| 6 Learned versus informed matched caps | `figures/06-learned-versus-informed-productivity.svg` | Reproduced, exploratory | `results/recycling.json` |
| 7 Reliability-throughput | `figures/07-admission-volume-versus-reliability.svg` | Reproduced, exploratory | `results/recycling.json` |
| 8 Historical and paired corridor panels | `figures/08-comparative-policy-performance.svg` | Historical and corrected records, kept separate | `results/corridor.json` |

## Numerical claims

| Claim | Status | Limitation |
|---|---|---|
| Path information helps customer-first allocation under weak heterogeneity | Reproduced, exploratory | Accept-all; below 99% |
| Path information does not help customer-first allocation under strong heterogeneity | Reproduced, exploratory; negative result | Accept-all |
| Recovery-aware ranking reveals a strong-heterogeneity path-learning gain | Reproduced, exploratory | Exploration is a separate factor |
| A cloned extra path does not reproduce the diversity gain | Reproduced, exploratory | Same bank pools |
| An added bank changes aggregate bank liquidity | Reproduced, exploratory | Not a fixed-pool diversity result |
| Cap 30 misses unrounded 99% amount reliability | Reproduced, exploratory | Development sample of 40 |
| Learned 99% settlement stays near 132 as capital rises | Reproduced, exploratory | Informed clocks raise the reliable book |
| Zero-failure informed samples do not establish a 99% confidence bound | Methodological | 40/40 perfect episodes still have a Clopper-Pearson episode-failure upper bound of 0.072 |

## Experimental limitations

- Synthetic environments only
- Evaluation seeds closed
- No refunds or post-recovery losses
- Live routing unchanged
- Aggregate reliability lower bounds in `76fa67aa` used mean episode ratios; this pass realigns them
- Hybrid timings from earlier canvases remain unverified
- Not every diagnostic script was re-run

## Source files

- Report: `report/value-of-information.md`
- Register: `RESULTS_REGISTER.md`
- Methodology: `METHODOLOGY.md`
- Commands: `README.md`
- Worlds and runners: `functions/src/engine/simulator/withinBankWorld.ts`, `withinBankEpisode.ts`, `withinBankLearn.ts`
- Corridor: `scripts/compare-policies.ts`, `scripts/compare-policies-paired.ts`

## Version 3 manuscript record

Recommended specification: `manuscript-v2-ledger`. Command: `pnpm research:paper`.

| Item | Status | Source |
|---|---|---|
| Paper methodology | Definitions and source locations | `PAPER_METHODOLOGY.md` |
| Evidence register | Main paper, appendix, historical | `MANUSCRIPT_EVIDENCE_REGISTER.md` |
| Pre-review replication | Development-seed reproduction | `report/pre-review-replication.md` |
| Manifest and checksums | Machine-readable | `results/paper/manifest.json` |
| Mechanism, admission, diversity, theory | Regenerated by `pnpm research:paper` | `results/paper/` |

Version 2 remains the review-kit baseline. Archived results stay historical. Public performance claims are not updated by this record.
