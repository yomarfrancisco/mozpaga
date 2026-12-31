# Two Clocks, One Float: pre-review replication report

This report records the bounded pre-review pass on `research/value-of-information-release`. Evaluation seeds 7000–7099 stayed closed. No production routing, deployment, merge or publication was performed.

Reproduce with `pnpm research:paper`. Smoke with `pnpm research:paper:smoke`.

The recorded source revision is written to `research/results/paper/headlines.json` at reproduction time. Version 3 recommends `manuscript-v2-ledger`. Archived and `manuscript-v2` remain separate specifications.

## Specifications

| Identifier | Role |
|---|---|
| `archived` | Historical repository default. Seed 1000 path recovery-first on-time remains 170. |
| `manuscript-v2` | Version 2 review-kit matched specification: event-time feedback, latest customer timestamp, full-invoice scoring, shared screening, exploration off by default. |
| `manuscript-v2-ledger` | Version 2 plus separate part recovery. A recovered part does not mark the invoice recovered, and admission counts only unrecovered capital. |

Archived results are unchanged. Version 2 is the reproducible review-kit baseline. Version 3 recommends the ledger specification. Ledger effects are reported separately.

## What reproduced exactly

On `manuscript-v2`, development seeds 1000–1039:

- Original-order matched interaction **48.35**. Means: BC 99.575, PC 105.85, BR 112.825, PR 167.45.
- Order-averaged strong interaction **19.66**. Recovery-first path advantage **14.17**. Customer-first path advantage **−5.49**.
- Matched-clock interaction change **39.55**. Equal interaction −3.46; opposing interaction 36.09.
- Table 5 original-order path customer-first: cap 26 on-time 131.975; cap 30 148.900; cap 32 142.775; cap 34 140.700.
- Table 5A order-averaged values match the review-kit `admission.csv`.
- Passing priority-order counts **16 / 12 / 7** at 30/26, 30/30 and 70/60.
- Matched capital frontier original-order Version 2 points match kit `caps.csv`, including learned K30/H26 131.975, informed K30/H30 151.425, learned K70/H60 261.15, informed K70/H60 280.725 and informed K90/H80 306.675.
- Order-averaged Table 2 worlds match kit `balanced.csv`.

No Version 2 headline was forced. The repository source now produces the kit numbers directly.

## What changed after the ledger correction

Accept-all original-order and order-averaged headlines are unchanged: interaction remains 48.35 and 19.66. Pass counts remain 16 / 12 / 7. Diversity means are unchanged.

Admission changes appear where invoices can be split and only partly recovered:

- Table 5 cap 32: accepted 159.825 → 159.775; on-time 142.775 → 142.925.
- Table 5 cap 34: accepted 166.650 → 166.525; on-time 140.700 → 140.825.
- Table 5A path customer-first at 30/30: on-time 140.320 → 140.339.
- Informed original-order K30/H30: 151.425 → 151.500.

The Version 2 rule marked an invoice recovered when the first part returned. The ledger rule keeps invoice recovery open until every funded part has returned, and it counts only the unrecovered remainder as still outstanding. After that remainder correction, the printed Table 5 ledger figures were unchanged relative to the first ledger pass.

## Mechanism isolation

Five matched schedules used the same banks, path access, rails, receiving constraints, capital, demand and congestion. Feedback was event-time. Accounting was complete-invoice. Exploration was off. All 24 priority orders were averaged. Seeds 1000–1039.

| Schedule | BC | PC | BR | PR | Path advantage, customer-first | Path advantage, recovery-first | Interaction |
|---|---:|---:|---:|---:|---:|---:|---:|
| Equal | 112.44 | 116.59 | 116.33 | 117.01 | 4.15 | 0.69 | −3.46 |
| Customer heterogeneity only | 149.88 | 221.23 | 150.90 | 203.17 | 71.35 | 52.26 | −19.09 |
| Recovery heterogeneity only | 148.58 | 147.20 | 188.73 | 230.63 | −1.38 | 41.90 | 43.28 |
| Aligned | 148.91 | 257.86 | 147.11 | 257.86 | 108.95 | 110.75 | 1.80 |
| Opposing | 125.13 | 119.05 | 166.96 | 196.97 | −6.08 | 30.01 | 36.09 |

Paired interaction differences:

- Opposing minus aligned: **34.29** [30.60, 37.97] t; bootstrap [30.79, 37.73].
- Recovery-only minus equal: 46.75 [42.04, 51.46].
- Customer-only minus equal: −15.62 [−19.54, −11.71].
- Aligned minus equal: 5.27 [3.77, 6.76].

Customer-time dispersion alone raises path value under both rankings and produces a negative interaction. Recovery-time dispersion produces the ranking interaction. Aligned pairing makes path histories valuable for throughput under both rankings, with a small interaction. Opposing pairing, which preserves the marginal customer and recovery distributions, produces the large interaction. The value is a combination: recovery-time dispersion is necessary for the ranking interaction, and opposing dependence is what makes that interaction large.

The aligned-versus-opposing contrast is robust on these development seeds.

## Censoring

The estimator is Kaplan–Meier restricted mean duration, specified before the comparison:

- Horizon 24 hours, separately for customer payment and capital recovery.
- Completed observations are events. A pending duration contributes only `now − fundedAt`.
- If fewer than three completions exist, fall back to the larger of the 12-hour prior, the completed mean, and the mean lower bound.
- If survival remains positive at the last support point before the horizon, hold that survival through the horizon.
- No future event timestamp is used. Earlier decisions are not revised.

| Environment | Completed-mean interaction | KM-RMST interaction | Difference |
|---|---:|---:|---:|
| Equal | −3.46 | −4.04 | −0.58 [−1.77, 0.62] |
| Aligned | 1.80 | 1.73 | −0.07 [−1.17, 1.02] |
| Opposing | 36.09 | 37.86 | 1.77 [−0.61, 4.15] |
| Stochastic | 28.25 | 33.77 | 5.52 [1.62, 9.43] |

Censoring does not overturn the equal, aligned or opposing conclusions. It does raise the stochastic interaction. Route selection is endogenous, so censoring can be informative. The KM estimator assumes that, given the observed elapsed time, pending observations are representative of remaining duration. That assumption is not guaranteed here. The completed-only learner remains the primary manuscript estimator. KM-RMST is a robustness check.

## Tie-breaking

The 24 fixed priority orders remain primary. Original order `a1a2b1b2` is marked in `research/results/paper/priorities.csv`.

Two seeded random rules were averaged over 24 independent tie streams, independent of demand and bank outcomes:

- Episode-random, one permutation per episode: interaction **18.22** [13.01, 23.43]. The principal contrast survives.
- Decision-random, re-randomised at each tied decision: interaction **41.96** [36.24, 47.67]. The contrast survives and is larger.

A single random stream is not a substitute for the 24-order average.

## Path diversity

All 720 six-path orders were used. Baseline orders preserve the relative order of `a1`, `a2`, `b1` and `b2`. Bank pools stay 80 and 70. Added-bank experiments were not mixed into this comparison.

Path recovery-first, order-averaged:

- Two-path baseline: 163.69
- Three-path clone: 156.18; clone minus baseline **−7.51** [−9.39, −5.64]
- Three-path diversity: 205.83; diversity minus baseline **42.14** [38.98, 45.29]
- Diversity minus clone: **49.65** [47.02, 52.28]

Original-order audit remains 167.45, 158.625 and 183.125. Clone paths copy an existing economic path and keep separate queue and access histories. Diversity paths have similar but distinct clocks, queues and access. The clone still reduces throughput after order averaging. The diversity gain is larger after order averaging than in the original order.

## Commercial reliability and capital

The rebuilt frontier uses the ledger specification. Order-averaged results are primary. Original-order results are audit diagnostics. Uncommitted capital carries forward. Idle capital is reported and is not treated as a penalty. Refused demand is not a breached commitment.

Order-averaged learned path customer-first: **no tested configuration meets observed 99%** amount and count reliability. At K30/H26 the order-averaged book has presented 308.675, accepted 125.585, refused 183.090, on-time 123.371, amount reliability 0.982, count reliability 0.981, 40 failed seeds, idle capital-hours 1289.

Original-order learned audit: K30/H26 still reaches on-time 131.975 with amount reliability 0.9985. One of 40 episodes fails. The episode-failure upper bound is 0.113. Bootstrap lower bounds on the aggregate ratios exceed 0.99, which is not the same as established 99% episode reliability.

Informed order-averaged observed 99% maxima: K30/H30 151.5 with zero failures, not statistically supported; K70/H60 280.725 supported; K90/H80 306.675 supported. Zero observed failures are not treated as established perfect reliability.

## Statistical integrity

The episode is the independent unit. Primary contrasts report paired t and paired episode bootstrap intervals. Order averages are formed inside each seed before resampling. Reliability ratios recompute aggregate totals inside each bootstrap draw.

Exploratory comparisons include the five-schedule mechanism table, censoring, random ties, 720-order diversity and the capital grid. No multiplicity adjustment is applied. Those intervals are descriptive.

## Theory

Proposition 2 and Table A were checked independently. 3,050 small instances passed, including `M < 2n`. The capital-equivalent example matches: uninformed k=4 gives 6, informed gives 8, and seven uninformed units give 7.9375.

On the enumerated grid, accepting `min(n, k, M)` invoices in the first window remains optimal when `M < 2n`. For n=4, k=4, M=6 the gain is 0.375. If M ≤ k and the first window already fills M, later reuse cannot raise throughput. This is a numerical verification, not a new theorem.

## Claims now defensible

- The Version 2 matched specification is reproducible from repository source.
- Under that specification, the original-order interaction is 48.35 and the order-averaged interaction is 19.66.
- Recovery-first path histories help on the order average; customer-first path histories do not.
- The matched-clock interaction change is 39.55.
- The ranking interaction is driven by recovery-time dispersion and opposing clock dependence.
- Clone paths do not substitute for diverse paths when bank liquidity is held fixed.
- Proposition 2 and the capital-equivalent example check out on the stated instances.

## Claims to remove or narrow

- Do not present 48.35 as the order-robust interaction. The order-averaged figure is 19.66.
- Do not claim that learned admission meets 99% reliability on the order-averaged manuscript specification. No tested learned configuration does.
- Do not treat original-order cap 26 as established 99% episode reliability. One development episode fails.
- Do not treat zero informed failures as perfect reliability.
- Do not attribute the interaction to customer-time dispersion alone.
- Do not present an `M < 2n` extension as a theorem.
- Do not make live, production or public performance claims from these development seeds.

## Outstanding replication and publication issues

- Canonical reproduction runtime is Node.js 22, matching CI. Compatibility checks also cover Node.js 23 and 24 where those runtimes are available.
- Evaluation seeds remain closed, so these findings are development-sample results.
- The repository licence remains inspection-only. External academic review can use the four simulator modules, `research/scripts/paper.ts`, `research/scripts/paper-theory.ts` and seeds 1000–1039, without production credentials or desk access. A separate review licence or archive needs approval. The licence was not modified.
- Informative censoring remains a limitation of both duration estimators.
- The manuscript text itself was not rewritten in this pass.

## Source, tables and figures

- Runner: `research/scripts/paper.ts`
- Theory: `research/scripts/paper-theory.ts`
- Tests: `functions/src/engine/simulator/manuscriptSpec.test.ts`
- Methodology: `research/PAPER_METHODOLOGY.md`
- Evidence register: `research/MANUSCRIPT_EVIDENCE_REGISTER.md`
- Manifest: `research/results/paper/manifest.json`
- Headlines: `research/results/paper/headlines.json`
- Version 2 original: `research/results/paper/v2-original.json`
- Version 2 order average: `research/results/paper/v2-balanced.json`
- Ledger: `research/results/paper/ledger-balanced.json`
- Priorities: `research/results/paper/priorities.csv`, `research/results/paper/priorities-ledger.csv`
- Matched clocks: `research/results/paper/matched-clock.json`
- Mechanism: `research/results/paper/mechanism.json`
- Censoring: `research/results/paper/censoring.json`
- Ties: `research/results/paper/ties.json`
- Diversity: `research/results/paper/diversity.json`
- Table 5: `research/results/paper/table5.json`
- Table 5A: `research/results/paper/table5a.json`
- Frontier: `research/results/paper/frontier.json`
- Theory: `research/results/paper/theory.json`
- Figures: `research/figures/paper/mechanism-interaction.svg`, `research/figures/paper/diversity.svg`
