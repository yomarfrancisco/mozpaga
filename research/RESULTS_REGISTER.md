# Results register

All entries below were reproduced on branch `research/value-of-information-release` from the code in this repository. Evaluation seeds 7000–7099 stayed closed. Findings are exploratory and use development seeds.

Code version: this branch, based on `main` at `f629594e`, plus the preserved research modules.

Customer deadline for within-bank experiments: acceptance plus 18 hours.

Reliability thresholds use unrounded values. The primary requirement is 99% for both accepted amount and accepted invoice count.

## R1. Historical unpaired corridor comparison

| Field | Value |
|---|---|
| Experiment | Historical held-out controller comparison |
| Command | `pnpm compare` |
| Scenario | Corridor simulator, scarce operating float, 8 cycles, start 2026-12-13 |
| Policy and comparator | SAC `sac-live-3` versus Policy B |
| Capital regime | Historical mixed-currency denominator |
| Admission | Simulator default |
| Seeds | 1000–1199 |
| Sample size | 200 |
| Metric | Mean on-time settlement per committed capital |
| Point estimate | Policy B 0.902; SAC 1.088; relative improvement 20.7% |
| Interval | Reported as ± sample standard deviation: B 0.134; SAC 0.142 |
| Limitations | Shared random stream; mixed-currency capital sum; Policy B is a threshold heuristic; Policy 0 was omitted from the published table |
| Status | Historical. Preserved. Not the current paired result. |

Policy 0 scored 0.984 on the same historical command.

## R2. Paired corridor comparison

| Field | Value |
|---|---|
| Experiment | Paired held-out comparison |
| Command | `pnpm compare:paired` |
| Scenario | Same window and scarce float; paired exogenous draws |
| Policy and comparator | Sequential Policy 0, A, B, MPC B2, SAC |
| Capital regime | Proprietary ZAR plus reserve |
| Seeds | 1000–1199 |
| Sample size | 200 |
| Metric | On-time amount; settlement per working capital; paired difference versus B |
| Point estimate | B 82.24 on-time, 2.741 per working capital; SAC 97.71 on-time, 3.257 per working capital; paired difference 0.516 [0.445, 0.586] |
| Other policies | Sequential 0: 3.779; A: 2.436; MPC: 3.173 |
| Limitations | Still a synthetic corridor. Sequential Policy 0 exceeds SAC on this paired working-capital metric. |
| Status | Corrected comparison. Supersedes R1 for current interpretation. Does not rewrite R1. |

Example capital sources on the paired run: proprietary 22, reserve 8, other currency 40, vault 20, historical sum 90.

## R3. Allocation remainder and certificates

| Field | Value |
|---|---|
| Experiment | Remainder diagnostic |
| Command | `pnpm research:allocation` |
| Scenario | Synthetic two-path and three-path obligations |
| Finding | Last-path remainder is order-dependent on tied probabilities. Symmetric remainder removes that tie-break dependence. Unequal caps 11+20 change the last-path split with path order. |
| Certificate | A reported gap of 0 on the enumerated candidate set does not prove a full feasible-set optimum |
| Limitations | Live routing still uses last-path remainder |
| Status | Experimental. Not a production change. |

## R4. Within-bank path intelligence, customer-first

| Field | Value |
|---|---|
| Experiment | Within-bank path experiment |
| Command | `pnpm research:within-bank` |
| Scenario | Accept-all, customer-first, opening ZAR 30 |
| Seeds | 1000–1039 |
| Sample size | 40 |
| Metric | Mean on-time amount; paired path minus bank |
| Homogeneous | Bank 191.10; path 191.10; difference 0.00 [0.00, 0.00] |
| Weak heterogeneity | Bank 163.82; path 210.13; difference 46.30 [40.85, 51.75] |
| Strong heterogeneity | Bank 105.67; path 107.13; difference 1.45 [-3.07, 5.97] |
| Congestion | Path minus bank 30.02 [25.83, 34.22] |
| Favouritism switch | Path minus bank -7.35 [-14.20, -0.50] |
| Limitations | Accept-all reliability is far below 99%. Physical day-bound 281.77 is a planning reference. |
| Status | Exploratory development result |

## R5. Information and allocation interaction

Command: `pnpm research:within-bank`. Development seeds 1000–1039. Accept-all.

Strong heterogeneity, recovery-aware ranking without exploration: bank 134.875; path 187.250; difference 52.38 [44.14, 60.61].

Strong heterogeneity, recovery-aware ranking with exploration: bank 134.875; path 182.350; difference 47.48 [39.48, 55.47].

Customer-first path minus bank remains 1.45 [-3.07, 5.97].

Paired difference-in-differences, recovery-aware minus customer-first:

- Without exploration: 50.92 [40.99, 60.86]
- With exploration: 46.02 [36.77, 55.28]

Homogeneous control, customer-first and recovery-aware without exploration: bank and path both 191.100. With exploration, recovery-aware bank 251.200 and path 243.325.

Favouritism-switch remains a negative customer-first path-learning result: path 116.325 versus bank 123.675.

Exploration is reported separately from recovery-aware ranking.

## R6. Historical capital-coverage rule

| Field | Value |
|---|---|
| Experiment | Coverage-rule audit |
| Command | `pnpm research:admission` |
| Finding | Recovery timing predicate false count is 0.00. The acceptance-plus-12 versus now-plus-18 test is non-binding for already accepted invoices. |
| Recovery start | Acceptance time |
| Unfunded accepted amounts | Not counted as recoveries |
| Overdue unrecovered amounts | Still counted |
| Reuse of the same in-flight amount | Yes, across later checks |
| Uncertainty | Absent |
| Recovered cash | Returns to liquid; not counted again as expected recovery |
| Status | Implementation audit of the preserved historical rule |

## R7. Exposure cap versus customer obligations

The exposure cap counts outstanding customer obligations. It does not count deployed capital. At capital 70 and cap 30, seed 1000 refused invoices while 40–49 liquid remained because unsettled obligations equalled 30.

## R8. One-turn structure and reliability

The `76fa67aa` register reported aggregate point estimates beside bootstrap lower bounds of mean episode reliability. Those original lower bounds are preserved in `results/raw/original-76fa67aa/capital-recycling.txt`. Current lower bounds resample complete episodes and recompute aggregate numerators and denominators.

| Policy | Opening capital | On-time | Aggregate amount | Aggregate count | Mean episode amount | Aggregate amount LCB | Aggregate count LCB | Mean episode amount LCB | Perfect episodes |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Learned CF cap 26 | 30 | 131.9750 | 0.998487 | 0.998544 | 0.998519 | 0.995420 | 0.995542 | 0.995556 | 39/40 |
| Learned CF cap 30 | 30 | 148.9000 | 0.989862 | 0.991037 | 0.990215 | 0.980602 | 0.983312 | 0.980733 | 34/40 |
| Informed CF cap 30 | 30 | 151.4250 | 1.000000 | 1.000000 | 1.000000 | 1.000000 | 1.000000 | 1.000000 | 40/40 |

The informed cap-30 sample has zero failures. A bootstrap lower bound of 1.000000 on that sample does not establish population reliability of 1. The one-sided 95% Clopper-Pearson upper bound on the episode failure rate is 0.072.

Cap 30 delivered 148.90 against 150.425 accepted. Aggregate amount reliability is 0.989862. Earlier 99% classification used rounded mean episode reliability.

Cap 30 customer-first: deployed 150.43, recovered 150.43, redeployed 120.42, intraday turns 1.003, interday turns 5.014. Settlement near five times the cap is the product of five banking days, morning arrivals and immediate refusal. Capital is reused across days. Intraday recycling is restricted by the obligation cap and the arrival window.

Cap 26 meets the unrounded 99% amount and count requirements on this development sample. Cap 30 does not meet the unrounded 99% amount requirement.

## R9. Capital-70 gap

Earlier comparison kept learned cap at 30 and allowed informed cap 60. That grid was unequal.

Comparable grid, customer-first:

Observed qualification uses unrounded aggregate amount and count of at least 0.99. The selected points from the tested grid remain the previously reported books.

| Capital | Learned observed 99% book | Informed observed 99% book |
|---:|---:|---:|
| 30 | 131.975 at cap 26 | 151.425 at cap 30 |
| 45 | 132.125 at cap 26 | 224.625 at cap 45 |
| 70 | 132.125 at cap 26 | 280.725 at cap 60, aggregate amount 0.996185 |
| 90 | 132.125 at cap 26 | 306.675 at cap 80, aggregate amount 0.998372 |

Confidence-bound qualification additionally requires aggregate amount and count lower bounds of at least 0.99 and excludes zero-failure samples. Learned cap 26 still qualifies. Informed k30 and k45 observed books are zero-failure samples and are not treated as confidence-qualified. Informed k70 cap 60 and k90 cap 80 remain confidence-qualified on this development sample.

At capital 70 and matched cap 60: learned on-time 269.125, aggregate amount 0.955021. Oracle customer clocks: 280.725 / 0.996185. Oracle recovery clocks: 278.425 / 0.996510. Oracle capacity: unchanged from learned.

The plateau near 150 at capital 70 was largely cap-30 selection. After the grid is equalised, learned 99% settlement still stays near 132 because estimated clocks cannot support a larger reliable book.

## R10. Adaptive exposure

Deferral and recycle-safe admission raised accepted volume and missed 99%. Recycle-safe customer-first at capital 30: on-time 126.425, aggregate amount 0.608984. The conservative obligation cap remains the reliable rule in this simulator.

The simulator has no refunds or post-recovery losses. Recovered capital is reusable after recovery. Contingent reroute or refund reserves are not estimated here.

## R11. Clone and diversity controls

Command: `pnpm research:within-bank`. Recovery-aware path learning. Same bank pools for clone and path diversity. Bank diversity adds a pool.

Without exploration:

- Strong 2x2: 187.250
- Path clone 3: 187.225; paired minus strong -0.03 [-6.36, 6.31]
- Path diversity 3: 221.000; paired minus strong 33.75 [24.41, 43.09]
- Bank diversity 3: 209.100; paired minus strong 21.85 [14.70, 29.00]

With exploration:

- Strong 2x2: 182.350
- Path clone 3: 171.475; paired minus strong -10.88 [-18.77, -2.98]
- Path diversity 3: 227.950; paired minus strong 45.60 [34.98, 56.22]
- Bank diversity 3: 217.825; paired minus strong 35.48 [25.63, 45.32]

`path-diversity-3` is not an identical-style clone. The clone control is `path-clone-3`. Adding a bank is reported separately because it changes aggregate bank liquidity.

Customer-first path settlement remains 107.13 on the strong 2x2 world, 107.13 on the clone, 103.58 on path diversity, and 107.13 on bank diversity.

## Unreproduced or incomplete items

- Evaluation seeds 7000–7099 were not opened.
- Not every diagnostic script was re-run for this milestone. The preserved scripts remain runnable.
- Hybrid allocation timings from earlier canvases were not fully re-timed in this release.
- Live production superiority is not claimed.
