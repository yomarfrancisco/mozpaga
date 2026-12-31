# Paper methodology

This note defines the manuscript environments, estimators and comparisons used by `pnpm research:paper`. It does not add experiments.

Recommended Version 3 specification: `manuscript-v2-ledger`.

Preserved specifications:

- `archived`: historical repository default. Seed 1000 path recovery-first on-time remains 170.
- `manuscript-v2`: Version 2 review-kit matched specification.

Evaluation seeds 7000–7099 stay closed. Development seeds are 1000–1039.

Canonical runtime: Node.js 22, matching `.github/workflows/test.yml`. Package manager: pnpm 10.16.0. Runner: `tsx` 4.21.0.

## Specifications

| Identifier | Definition | Source |
|---|---|---|
| `archived` | Default `runWithinBankEpisode` behaviour. First recovery marks the invoice recovered. Customer timestamp is the latest applied payment only if the archived path writes it that way. Exploration defaults on for recovery-aware ranking. | `functions/src/engine/simulator/withinBankEpisode.ts` (`spec ?? 'archived'`) |
| `manuscript-v2` | Event-time feedback, latest customer timestamp, full-invoice scoring, shared screening, exploration off by default. First recovery still marks the invoice recovered. | `withinBankEpisode.ts`; `demandLedger.ts` (`latestPayment`, `fullInvoice`) |
| `manuscript-v2-ledger` | Version 2 plus separate part recovery. A recovered part does not mark the invoice recovered. Admission counts only unrecovered capital. | `withinBankEpisode.ts` (`partRecovery`); `demandLedger.ts` (`partRecovery`); `unrecoveredCapital` |

Archived callers that omit `spec` keep the archived default. Live routing does not call this runner.

## Worlds and clock schedules

The default within-bank world has two banks and two paths per bank. Bank pools in the diversity comparison stay 80 and 70.

| Name | Definition | Source |
|---|---|---|
| `homogeneous` | Shared clocks and access | `withinBankWorld.ts` `worldFor` |
| `weak-heterogeneity` | Mild path differences | `worldFor` |
| `strong-heterogeneity` | Strong customer and recovery differences; manuscript Table 2 world | `worldFor` |
| `stochastic-clocks` | Realised clocks vary around the declared means | `worldFor` |
| `path-clone-3` | Third path copies an existing economic path; separate queue and access histories | `worldFor` |
| `path-diversity-3` | Third path has similar but distinct clocks, queues and access | `worldFor` |
| `equal` | Customer `[11,11,11,11]`, recovery `[10,10,10,10]`, equal access | `CLOCK_SCHEDULES`, `matchedClockWorld` |
| `customer-only` | Customer `[6,16,7,15]`, recovery `[10,10,10,10]` | `CLOCK_SCHEDULES` |
| `recovery-only` | Customer `[11,11,11,11]`, recovery `[14,6,13,7]` | `CLOCK_SCHEDULES` |
| `aligned` | Customer `[6,16,7,15]`, recovery `[6,14,7,13]` | `CLOCK_SCHEDULES` |
| `opposing` | Customer `[6,16,7,15]`, recovery `[14,6,13,7]` | `CLOCK_SCHEDULES` |

Matched-clock schedules share banks, path access, rails, receiving constraints, capital, demand and congestion. Only the declared clocks change.

Customer deadline: acceptance plus 18 hours. Source: `CUSTOMER_DEADLINE_HOURS` in `withinBankWorld.ts`.

## Policies

| Code | Information | Ranking | Source |
|---|---|---|---|
| BC | `bank` | `customer-first` | `paper.ts` `POLICIES` |
| PC | `path` | `customer-first` | `paper.ts` |
| BR | `bank` | `recovery-aware` | `paper.ts` |
| PR | `path` | `recovery-aware` | `paper.ts` |

Informed admission uses `clairvoyant-current`. Learned admission uses `path`.

Accept-all is the mechanism and diversity default. Exposure-cap is the admission and frontier rule.

## Estimators

| Estimator | Definition | Source |
|---|---|---|
| Completed mean | Mean of completed durations, with a 12-hour prior when the sample is thin | `withinBankLearn.ts` `clockSample` |
| KM-RMST | Kaplan–Meier restricted mean to 24 hours. Completed observations are events. A pending duration contributes `now − fundedAt`. If fewer than three completions exist, fall back to the larger of the 12-hour prior, the completed mean, and the mean lower bound. If survival remains positive at the last support point before the horizon, hold that survival through the horizon. No future timestamp is used. | `withinBankLearn.ts` `kmRestrictedMean`; `paper.ts` censoring block |

The completed-mean learner is the primary manuscript estimator. KM-RMST is a robustness check.

Event-time feedback: a realised duration enters the observation only when that event occurs. Source: `withinBankEpisode.ts` pending-event release under manuscript specs.

## Tie-breaking

| Rule | Definition | Source |
|---|---|---|
| Identifier | Archived default: path identifier order | `withinBankEpisode.ts` `rankPaths` |
| Priority | Fixed path order. The 24 permutations of `a1,a2,b1,b2` are primary. Original order is `a1a2b1b2`. | `paper.ts` `permutations`; `priorities.csv` |
| Episode-random | One seeded permutation per episode | `withinBankEpisode.ts` |
| Decision-random | Re-randomise at each tied decision | `withinBankEpisode.ts` |

Random rules are averaged over 24 independent tie streams, independent of demand and bank outcomes. Tie seed: `seed + 17000 + stream × 97`.

## Comparisons

On-time amount is the episode outcome unless a reliability ratio is named.

| Comparison | Definition | Source |
|---|---|---|
| Customer-first path advantage C | PC − BC | `paper.ts` `contrastFromSeedMeans` |
| Recovery-first path advantage R | PR − BR | `paper.ts` |
| Information × ranking interaction I | (PR − BR) − (PC − BC) | `paper.ts` |
| Order average | Mean of the 24 priority orders inside each seed, then the mean across seeds | `paper.ts` `collectAcceptAll` |
| Original order | `a1a2b1b2` only | `paper.ts` |
| Matched-clock change | Opposing interaction minus equal interaction, Version 2 | `paper.ts` `v2MatchedClockChange` |
| Aligned versus opposing | Paired difference of seed-level interactions | `paper.ts` `mechanismDiffs` |
| Clone / diversity | Path recovery-first, 720 six-path orders. Baseline orders keep the relative order of `a1,a2,b1,b2`. Bank pools stay 80 and 70. | `paper.ts` `diversityRun` |
| Admission | Exposure-cap. Presented, accepted, refused, on-time, outstanding, capital-hours, idle capital-hours, recovered and redeployed capital. | `paper.ts` `admissionPoint` |
| Observed 99% | Unrounded aggregate amount and count reliability both at least 0.99 | `admissionPoint` `observed99` |
| Supported 99% | Aggregate bootstrap lower bounds at least 0.99, excluding zero-failure samples | `admissionPoint` `supported99` |

Refused demand is not a breached commitment. Outstanding commitments are accepted amounts not yet fully settled. Idle capital is reported and is not treated as a penalty.

## Statistical methods

The episode is the independent unit. Source: `functions/src/engine/simulator/researchStats.ts`.

- Paired t interval: Student-t, two-sided 95%, `df = n − 1`. The critical value uses a Cornish–Fisher expansion, adequate for `df ≥ 30`.
- Paired bootstrap interval: 2,000 episode resamples of the paired seed-level differences, seed 17, unless a smoke run reduces the admission bootstrap to 200 draws.
- Order averages are formed inside each seed before resampling.
- Aggregate reliability intervals resample complete episodes and recompute the aggregate numerator and denominator in each draw. Source: `aggregateRatioInterval`.
- Episode-failure upper bound: Clopper–Pearson. Source: `episodeFailureBound`.
- A zero-failure sample is not treated as established perfect reliability.

No multiplicity adjustment is applied. Mechanism, censoring, random ties, 720-order diversity and the capital grid are exploratory. Those intervals are descriptive.

## Theory check

`research/scripts/paper-theory.ts` enumerates Proposition 2 and Table A, including `M < 2n`. This is a numerical verification, not a new theorem.

## Reproduction

```bash
pnpm install
pnpm --dir functions install
pnpm research:paper
```

Smoke: `pnpm research:paper:smoke`.

Outputs: `research/results/paper/`. Figures: `research/figures/paper/`. Manifest and checksums: `research/results/paper/manifest.json`.
