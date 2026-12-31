# Two-clock theorem and conjecture register

Checkpoint baseline: `903acf67da05816f093fc32d65af719f963cc0a2`.

| ID | Status | Statement |
|---|---|---|
| T1 | Proved | With \(K=H=1\), continuous demand and i.i.d. deployments, the long-run settlement rate is \(1/\mathbb E[\max(C,R)]\). |
| T2 | Proved | Environments A and B have identical clock marginals and rates \(2/3\) and \(1/2\). The relative rate gap is \(1/3\). |
| T3 | Corollary | T2 is Little’s law plus the fact that complementary resources free the unit at \(\max(C,R)\). |
| T4 | Proved | \(\max(C,R)\) is submodular and \(\min(C,R)\) is supermodular. For fixed marginals, greater concordance weakly lowers \(\mathbb E[\max(C,R)]\). Under the two-window assumptions, positive dependence weakly improves throughput and can have zero value when one resource is slack. |
| T5 | Proved | In the two-window model, \(Y=\min(X_C,X_R)\) when \(K=H=n\) and demand is \(n\), and \(\mathbb E[Y]=(\mathbb E X_C+\mathbb E X_R-\mathbb E\|X_C-X_R\|)/2\). |
| T6 | Proved | Under independent crossed invoices, window-2 throughput equals \(\mathbb E[\min(B_n,n-B_n)]\) for \(B_n\sim\mathrm{Bin}(n,1/2)\). The absolute gap versus the aligned law is \(\Theta(\sqrt n)\). The gap divided by opening capital is \(O(n^{-1/2})\). |
| T7 | Proved | Under a common crossed shock, window-2 throughput is 0 for every \(n\). The window-2 shortfall relative to aligned throughput \(n/2\) is \(100\%\). The gap divided by opening capital remains \(1/2\). |
| T8 | Proved | If \(\rho\) is the probability of selecting a common-shock environment rather than an independent-invoice environment, the window-2 gap is the corresponding linear mixture. This is not a within-book fraction of shocked transactions. |
| T9 | Proved | If one resource is slack enough that window-2 feasibility depends on only one release count, identical marginals for that clock give zero dependence gap. |
| T10 | Proved | If the hidden assignment is renewed on every deployment, joint-clock information raises the optimal single-unit rate from \(4/7\) to \(2/3\). The increment is \(2/21\), or \(16.67\%\) over \(4/7\). Persistent assignment without learning has expected rate \(7/12\) on a fixed unknown path, and rate \(4/7\) under uniform path selection. Persistent revealing learning has long-run rate \(2/3\). |
| T11 | Counterexample | Joint-clock information has zero value when \(K=2n\), \(H=n\), demand is \(n\), and the customer marginals are identical. |
| T12 | Counterexample | Positive within-invoice dependence is not always strictly beneficial. It is irrelevant when the objective depends on only one clock. |
| T13 | Conjecture | The binding-clock rule extends from the two-window model to many windows under exogenous paired lags and no routing. |
| T14 | Unproved | Greedy funding remains optimal for the two-clock many-window desk. |
| T15 | Unverified | The dependence effect is material on PAGA’s observed paths. No live data were used. |
| T16 | Open literature | Whether T7, T8 or T10 is already implied by an unread theorem in loss networks, fork-join queues or multi-resource reusable allocation. |

Negative results recorded at this checkpoint:

- Identical marginal clocks do not determine throughput.
- Independent pooling removes the relative dependence effect.
- Slack capital or slack exposure can erase the value of joint-clock information.
- A path label that reveals the superior joint law is not a valid information comparison.
- Knowing marginals is not the same as observing paired outcomes.
