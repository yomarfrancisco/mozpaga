---
description: "Synthetic within-bank experiments on heterogeneous account-rail paths."
---

# Within-bank path intelligence

The within-bank experiments ask whether learning individual account-rail paths improves settlement when several paths share one bank pool.

On development seeds 1000–1039, accept-all admission and customer-first allocation:

| Condition | Bank learning | Path learning |
|---|---:|---:|
| Homogeneous paths | 191.10 | 191.10 |
| Weak heterogeneity | 163.82 | 210.13 |
| Strong heterogeneity | 105.67 | 107.13 |

Homogeneous paths give no path-learning gain. Weak heterogeneity gives a clear gain. Strong heterogeneity gives almost none under customer-first ranking, because fast customer paths recover capital slowly.

The useful comparison is the interaction of information and allocation. On strong heterogeneity, recovery-aware ranking without exploration settles 187.250 with path learning and 134.875 with bank learning. The paired difference-in-differences against customer-first allocation is 50.92 [40.99, 60.86].

`path-clone-3` copies an existing path. `path-diversity-3` adds a distinct path on the same pools. `bank-diversity-3` adds a bank pool and is a separate comparison.

These accept-all totals measure information and allocation. They do not meet the 99% commercial reliability requirement.

Reproduce with `pnpm research:within-bank`.
