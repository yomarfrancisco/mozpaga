# Two clocks: Version 5.9 reconciliation

Private research record. The manuscript was not rewritten.

## Previous report ambiguity

The Version 5.8 research note said that the posterior-leader fallback matches the optimum at capacities 1 and 2. That fallback splits a full desk when the posterior is tied and otherwise sends every free unit to the currently more likely path. It is not the always-concentrating learner.

Always concentrating has limiting regret `25/96` per unit. The two-unit optimum has limiting regret about `0.14993616` per unit. Those two numbers describe different policies. At capacity 2, the posterior-leader rule is the optimal two-unit rule, so its unweighted cost matches the optimum. The concentrating regret remains `25/96`.

## Repository record and the Version 5.9 pack

Commit `9263c6cb` contains the Version 5.8 verification. The Version 5.9 reviewer pack contains the later manuscript, `verify.py`, and revised replication scripts. The pack README points back to the earlier commit for supplementary notes. The pack checker passed in this review. Its larger-desk entries remain numerical estimates.

## Breadth certificate

The Version 5.9 corollary states a computer-assisted sufficient interval `87/1000 ≤ λ < 157/450`. The left endpoint is sufficient. The exact crossover is not located. The earlier verification brackets it in `(0.086, 0.087]`. Unlimited-history figures outside that certificate remain estimates.

## Larger desks

Table 3 regrets above the exact one-unit and two-unit rows are numerical. The clipped posterior grid and the stopping tolerance are disclosed in the pack README. They are not a proved error bound.

## Notation and language

Version 5.9 uses `β` for the learning affinity and `β_C`, `β_R` for single-release probabilities. Those symbols should stay distinct.

The manuscript measures customer completion by beneficiary payment. Earlier notes called the same event customer-only release. The two phrases refer to the exposure clock.

The introduction asks which payment, on which account and rail, should be sent. The allocation theorem chooses volumes on two paths. It does not select individual invoices inside a path.

## Assumptions matrix

| Result | Volume | Assignment | Shocks | Resources | Status |
|---|---|---|---|---|---|
| Version 5.9 allocation identity | Divisible or integer | Known or hidden | Shared path shocks | `K = H`, two windows | Exact |
| Two-window float theorem | Divisible | Known or symmetric prior | Symmetric independent shared shocks | `K` and `H` may differ | Funding identity proved; shortfall and premium checked exactly |
| Capital inverse at 40/10 and 30/20 | Divisible | Same | Same | Same | Proved from the piecewise curves |
| Integer invoices | Whole units | Same | Same | Same | Exact on the tested small desks |
| Recycling | Integer in this pass | Known or fresh redraw | Same | Unequal `K`, `H` | Exact finite-horizon values on small desks; no long-run theorem |
| Observation breadth | Even batch | Switching | Independent path shocks | Reset | Computer-assisted sufficient interval |

## What not to claim yet

- That the uninformed desk has a unique equal split at every capital level.
- That the proposed informed allocation is unique at every tie.
- That `2/3` and `3/2` are universal capital boundaries.
- That continuous recycling saves about 20% of float.
- That expected-throughput capital is the capital required for a reliability promise.
