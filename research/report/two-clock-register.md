# Two-clock theorem and conjecture register

Checkpoint baseline: `903acf67da05816f093fc32d65af719f963cc0a2`.

| ID | Status | Statement |
|---|---|---|
| T1 | Proved | With \(K=H=1\), continuous demand and i.i.d. deployments, the long-run settlement rate is \(1/\mathbb E[\max(C,R)]\). |
| T2 | Proved | Environments A and B have identical clock marginals and rates \(2/3\) and \(1/2\). The relative rate gap is \(1/3\). |
| T3 | Corollary | T2 is Little’s law plus the fact that complementary resources free the unit at \(\max(C,R)\). |
| T4 | Proved | For fixed marginals, greater concordance of \((C,R)\) weakly lowers \(\mathbb E[\max(C,R)]\). |
| T5 | Proved | In the two-window model, \(Y=\min(X_C,X_R)\) when \(K=H=n\) and demand is \(n\), and \(\mathbb E[Y]=(\mathbb E X_C+\mathbb E X_R-\mathbb E\|X_C-X_R\|)/2\). |
| T6 | Proved | Under independent crossed invoices, window-2 throughput equals \(\mathbb E[\min(B_n,n-B_n)]\) for \(B_n\sim\mathrm{Bin}(n,1/2)\). The absolute gap versus the aligned law is \(\Theta(\sqrt n)\). The relative gap is \(O(n^{-1/2})\). |
| T7 | Proved | Under a common crossed shock, window-2 throughput is 0 for every \(n\). The relative gap versus the aligned common shock remains \(1/2\). |
| T8 | Proved | A mixture with common-shock probability \(\rho\) has relative window-2 gap \(\rho/2+(1-\rho)O(n^{-1/2})\). |
| T9 | Proved | If one resource is slack enough that window-2 feasibility depends on only one release count, identical marginals for that clock give zero dependence gap. |
| T10 | Proved | There exists a common physical network in which every path has the same known marginals, path labels do not reveal types, and an agent that knows the joints has strictly higher optimal rate than an agent that knows only the marginals: \(2/3\) against \(4/7\). |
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
