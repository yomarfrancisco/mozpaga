# Identification checkpoint

This note records one bounded identification pass after Phase 1. It does not revise the Version 3 manuscript, open evaluation seeds, or change production routing.

Version 3 remains frozen at `b0a7d049`. The Phase 1 record is preserved at `81baa8ee` and in `research/results/phase1/`. This pass writes only to `research/results/identify/`.

Development seeds: 1000–1039. Evaluation seeds 7000–7099 stayed closed.

## Commands

```bash
pnpm research:phase1
pnpm research:identify
pnpm research:identify:smoke
```

`pnpm research:paper` remains the Version 3 reproduction command. Its outputs were not rewritten.

## Commits

| Record | Commit |
|---|---|
| Version 3 manuscript evidence | `b0a7d049` |
| Phase 1 identification repairs | `81baa8ee` |
| This additional pass | recorded after this note is committed on `research/identification-checkpoint` |

## 1. The 80.88 interaction

80.88 is the opposing-minus-aligned difference in the path-versus-bank interaction under corrected decision-random ties. It is not an 80.88-unit throughput improvement.

The crossed experiment keeps demand and environmental randomness paired. Fixed-priority cells average the 24 path orders. Decision-random cells average 24 tie streams.

| Capacity | Ties | Aligned I | Opposing I | Opposing − aligned |
|---|---|---|---|---|
| Original | Fixed priorities | 1.80 | 36.09 | **34.29** |
| Shared | Fixed priorities | 1.80 | 36.09 | **34.29** |
| Original | Decision-random | −0.41 | 80.47 | **80.88** |
| Shared | Decision-random | −0.41 | 80.47 | **80.88** |

The capacity-estimator repair is non-binding on this contrast. Across 320 seed-policy-schedule comparisons under fixed priorities, shared and original capacity produced identical on-time totals. The 34.29 figure is the Version 3 order-averaged interaction, reproduced exactly.

### Complete BC, PC, BR and PR outcomes

On-time value is the commercial score. Accepted value is 308.675 in every cell because admission is accept-all. Customer time and recovery time are amount-weighted realised hours. First observation uses 192 hours when a path is never observed.

#### Version 3 cell: original capacity, fixed priorities

Aligned:

| Policy | On-time | Customer h | Recovery h | Capital-hours | Reuse | Observed / unobserved | Tie rate | Shares a1 a2 b1 b2 |
|---|---|---|---|---|---|---|---|---|
| BC | 148.91 | 11.55 | 10.11 | 2935.6 | 292.64 | 3.23 / 0.78 | 0.76 | 0.26 0.16 0.29 0.28 |
| PC | 257.86 | 8.46 | 7.75 | 2372.9 | 306.10 | 3.70 / 0.30 | 0.22 | 0.53 0.06 0.34 0.07 |
| BR | 147.11 | 11.58 | 10.14 | 2941.6 | 292.50 | 3.23 / 0.78 | 0.76 | 0.26 0.17 0.29 0.28 |
| PR | 257.86 | 8.46 | 7.75 | 2372.8 | 306.10 | 3.70 / 0.30 | 0.22 | 0.53 0.06 0.34 0.07 |

Opposing:

| Policy | On-time | Customer h | Recovery h | Capital-hours | Reuse | Observed / unobserved | Tie rate | Shares a1 a2 b1 b2 |
|---|---|---|---|---|---|---|---|---|
| BC | 125.13 | 11.09 | 11.34 | 3093.7 | 275.53 | 2.90 / 1.10 | 0.76 | 0.31 0.18 0.30 0.21 |
| PC | 119.05 | 8.46 | 13.20 | 3189.6 | 241.99 | 3.33 / 0.67 | 0.21 | 0.63 0.07 0.24 0.07 |
| BR | 166.96 | 12.00 | 10.45 | 2920.6 | 283.55 | 3.26 / 0.74 | 0.90 | 0.22 0.26 0.28 0.24 |
| PR | 196.97 | 12.99 | 9.59 | 2794.1 | 291.43 | 4.00 / 0.00 | 0.22 | 0.11 0.42 0.30 0.17 |

#### Phase 1 cell: shared capacity, decision-random ties

Aligned:

| Policy | On-time | Customer h | Recovery h | Capital-hours | Reuse | Observed / unobserved | Tie rate | Shares a1 a2 b1 b2 |
|---|---|---|---|---|---|---|---|---|
| BC | 124.06 | 12.14 | 10.59 | 3061.8 | 289.37 | 3.79 / 0.21 | 0.98 | 0.26 0.27 0.23 0.24 |
| PC | 277.67 | 7.98 | 7.37 | 2270.8 | 307.94 | 3.85 / 0.15 | 0.09 | 0.59 0.03 0.33 0.05 |
| BR | 124.47 | 12.14 | 10.59 | 3062.7 | 289.41 | 3.77 / 0.23 | 0.98 | 0.25 0.26 0.24 0.25 |
| PR | 277.67 | 7.98 | 7.37 | 2270.8 | 307.94 | 3.85 / 0.15 | 0.09 | 0.59 0.03 0.33 0.05 |

Opposing:

| Policy | On-time | Customer h | Recovery h | Capital-hours | Reuse | Observed / unobserved | Tie rate | Shares a1 a2 b1 b2 |
|---|---|---|---|---|---|---|---|---|
| BC | 125.71 | 12.02 | 10.57 | 3054.7 | 289.23 | 3.82 / 0.18 | 0.98 | 0.28 0.28 0.22 0.22 |
| PC | 123.16 | 8.03 | 13.52 | 3208.7 | 237.37 | 3.57 / 0.43 | 0.11 | 0.71 0.06 0.19 0.04 |
| BR | 127.73 | 12.00 | 10.52 | 3041.7 | 289.30 | 3.98 / 0.02 | 0.98 | 0.26 0.26 0.24 0.24 |
| PR | 205.66 | 12.83 | 9.66 | 2804.6 | 290.18 | 4.00 / 0.00 | 0.10 | 0.08 0.44 0.35 0.13 |

The full first-observation times and the other two crossed cells are in `research/results/identify/crossed.json`.

### Why 34.29 survives the capacity repair

On the matched-clock schedules, invoice amounts are small relative to the prior access and bank-pool estimates. Ranking is decided by clocks and tie-breaks. Changing the path learner’s bank-pool estimate from the prior 60 to the shared bank observation does not change the feasible set or the chosen path. The repair is therefore non-binding here. It remains a valid identification repair for experiments that isolate clock information, but it does not explain 80.88.

### Where 80.88 comes from

The increase from 34.29 to 80.88 is produced by the tie rule, not by capacity.

Decision-random ties introduce implicit exploration, especially for the bank learner. On the matched schedules the two banks have the same mean clocks: customer 11 and recovery 10. Bank-level estimates therefore tie on almost every decision. Under decision-random ties the bank tie rate is 0.98, allocation shares are nearly uniform, and first observations arrive earlier. The path learner ties on only about 0.10 of decisions.

That exploration changes both sides of the interaction:

- The bank-level baseline deteriorates. Under opposing clocks, BR falls from 166.96 with fixed priorities to 127.73 with decision-random ties. Fixed priorities had given the bank learner an accidental recovery-first advantage.
- Path-level decisions improve modestly. PR rises from 196.97 to 205.66 under opposing clocks, and from 257.86 to 277.67 under aligned clocks.

Aligned path advantage also widens because bank on-time falls from about 149 to 124 while path on-time rises. The opposing-minus-aligned contrast therefore grows for two reasons at once. It is not evidence that path information raises throughput by 80.88.

PR on-time under opposing clocks is 205.66, below its aligned value of 277.67. The larger interaction is a relative contrast, not a throughput gain.

## 2. Informed benchmarks

Phase 1 mean oracles used declared clocks and omitted queue delay. They are preserved as `oracle-path-mean` and `oracle-bank-mean`. They are not the repaired benchmarks.

Bank aggregation was fixed before the comparison: each bank clock is the unweighted mean of sibling customer hours, recovery hours, `queueNormal` and `queueCongested`. Every sibling then receives that same aggregate, so path identity cannot be recovered from bank-level timing inputs.

| Benchmark | Information |
|---|---|
| A. Structural path / bank | Declared parameters before congestion. No queue delay. |
| B. Conditional path | True expected clocks given current remaining capacity, the proposed amount, the path, and post-allocation congestion. No future draws, demand or realised outcomes. |
| C. Conditional bank | Same state and timing mechanism as B, using the predeclared bank aggregate. |
| D. Current-state clairvoyant | Current congestion before the proposed take, true remaining capacity, and path clocks. It does not recompute delay for the proposed amount. |

Capacity screening for A–C is matched to the shared learner estimates. D additionally sees true remaining capacity.

Online opposing recovery-first on-time, shared capacity, decision-random ties:

| Policy | On-time |
|---|---|
| Path learner PR | 205.66 |
| Conventional pooling HR | 184.39 |
| Adaptive pooling AR | 214.22 |
| Bank learner BR | 127.73 |
| A structural path | 188.78 |
| A structural bank | 128.81 |
| B conditional path | 261.53 |
| C conditional bank | 130.30 |
| D clairvoyant | 256.63 |
| Phase 1 path-mean | 188.78 |
| Phase 1 bank-mean | 128.81 |

The Phase 1 result that the declared-mean path oracle lost to the path learner is retained: 188.78 versus 205.66. The mechanism is omitted congestion. The structural oracle concentrates on fast declared recovery paths, coverage is 3.05 rather than 4.00, and on-time value falls.

After the conditional repair, the path learner no longer beats the informed path benchmark. Conditional path recovery-first reaches 261.53. Clairvoyant recovery-first reaches 256.63, slightly below B, because D ranks on pre-allocation congestion.

On aligned clocks, structural and conditional path oracles coincide at 290.25 because the fast customer paths are also the fast recovery paths.

## 3. Information versus policy quality

Conventional hierarchical pooling still loses to independent path learning: HR − PR = −21.27 under opposing clocks and −40.32 under aligned clocks. That negative result is retained.

Adaptive pooling beats the path learner on opposing recovery-first ranking: 214.22 versus 205.66. On the matched opposing history, adaptive recovery MAE is 0.56 against the path learner’s 0.41, so the gain is not better clock prediction. Adaptive ranking ties more often than the path learner, 0.20 versus 0.10, and samples 3.91 paths rather than 4.00. The extra on-time value is consistent with shrinkage regularising greedy recovery-first allocation, not with a higher-quality clock estimate.

These oracle-versus-learner gaps are not the exact value of information. They compare informed heuristics with learned heuristics.

Restricted small instance, declared opposing clocks, no congestion, opening liquid 12, four invoices of 8:

| Quantity | On-time |
|---|---|
| Exact path-clock optimum | 16 |
| Exact bank-clock optimum | 8 |
| Information value | 8 |
| Greedy path, recovery-first | 16 |
| Greedy path, customer-first | 8 |
| Greedy bank, recovery-first | 8 |

On this instance the value of path information is 8. Customer-first ranking with full path clocks delivers only 8, the same as the bank-informed exact policy. Recovery-first ranking with the same path clocks attains the exact path optimum. Information value and heuristic quality are therefore distinct.

## 4. Endogenous observations

The matched-history diagnostic gives every estimator the same round-robin observation history, with full coverage of all four paths. It is separate from the commercial online simulation.

Opposing clocks:

| Estimator | Matched customer MAE | Matched recovery MAE | Agreement with conditional path ranking | Online MAE |
|---|---|---|---|---|
| Bank learner | 4.53 | 3.50 | 0.00 | 4.46 |
| Path learner | 0.71 | 0.41 | 0.93 | 1.26 |
| Conventional pooling | 2.04 | 1.51 | 0.85 | — |
| Adaptive pooling | 0.93 | 0.56 | 0.90 | — |
| Conditional path | 0.00 | 0.00 | 1.00 | — |
| Conditional bank | 4.50 | 3.50 | 0.00 | — |

On a common history the path learner predicts well and usually selects the same recovery-first path as the conditional path oracle. Its online MAE is higher, 1.26 versus 0.71, because its own routing changes congestion and coverage. The bank learner remains uninformative even with full exogenous coverage. Online bank coverage is high only because decision-random ties randomise among tied bank estimates.

## 5. Negative results retained

- Conventional pooling loses to independent path learning.
- The structural and Phase 1 mean path oracles lose to the path learner on opposing recovery-first ranking.
- The 80.88 contrast remains after the capacity repair. It disappears as a Version 3 number only when the tie rule returns to fixed priorities, where the interaction is 34.29.
- Adaptive pooling beating the path learner is retained and is not treated as evidence that pooling dominates path information in general.

## 6. Unresolved identification problems

- Bank-level clocks are uninformative on the matched schedules because both banks have the same mean customer and recovery times. Bank-versus-path contrasts on those schedules mix information with tie-breaking.
- Decision-random ties are an exploration device for the bank learner. A commercial comparison needs a declared primary tie rule.
- Clairvoyant-current is not an upper bound on greedy on-time value.
- Adaptive pooling’s opposing-schedule gain is not yet given a closed mechanism beyond shrinkage and extra ties.
- The small exact instance omits congestion. A congested exact comparison is still open.
- The 24-order Version 3 spread remains wide: opposing-minus-aligned ranges from −23.37 to 122.83, with 15 of 24 orders positive.

## Recommendation

We are not ready for the many-window theoretical work or the capital sweep.

The 80.88 contrast is identified as a tie-rule effect with implicit bank-level exploration, not as a throughput gain. The repaired conditional oracle restores a coherent informed benchmark, and the matched-history diagnostic separates estimation quality from endogenous routing. Those repairs should be reviewed before any confirmatory evaluation, manuscript revision, float sweep, or production change.

Stop at this checkpoint.
