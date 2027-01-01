# Two clocks: Version 5.8 manuscript and replication reconciliation

Private research record. The manuscript was not rewritten.

## Reviewer items

| Item | Finding |
|---|---|
| Abstract omits shared path shocks | Confirmed. The model uses one release pair per path per window. |
| Abstract should specify the informed desk | Confirmed. The \(42.42\%\) comparison is against always concentrating, not against an arbitrary learner. |
| \(42.42\%\) needs its absolute counterpart | Confirmed. The absolute limiting saving is about \(0.11048\) per unit, or \(0.177\) informed windows. |
| Table 2 tie column | Confirmed. At a tie the labels are interchangeable. Capacity 1 can be printed as \(0:1\) or \(1:0\). Capacity 3 prints \(1:2\), which is the same split as \(2:1\). The caption says more likely path first, which is not defined at a tie. |
| Idling check skips capacity 5 | Confirmed in `learning.py`. The independent solver includes capacity 5 and finds no gain from idling. |
| Probe proposition and even \(n\ge 2\) | The fourth proposition is the probe threshold. Section 7 states the comparison for even \(n\). The proposition statement itself does not repeat \(n\ge 2\) even. |
| Historical comparison needs stronger verification | Confirmed. Version 5.8 compares both-path observation with a fourteen-step lower bound plus a remainder. The new certificate supplies a sufficient interval. |
| Appendix C mixes the pinned commit and new results | Confirmed. The appendix links `f9f701f9`. The README says the Version 5.8 results are not in that commit. |
| `audit.py` overstates coverage | Confirmed. The docstring says every number. Learning, Table 2 and the breadth comparison are in `learning.py`. The asymmetric history example is prose only. |
| Stale section references | Confirmed. `audit.py` labels the probe checks as Section 6 and the record checks as Section 7. In Version 5.8 those are Sections 7 and 8. `learning.py` still calls the two-unit theorem Theorem 2. |
| Asymmetric history example needs an executable check | Confirmed. The independent script recovers \(87/2000\) and \(2987/80000\). |

## Additional inconsistencies

- A fresh run of packed `learning.py` reprints the Table 2 regrets and then fails the `capacity.csv` assertion, because the capacity-one tie action is now `1:0` while the CSV stores `0:1`.
- Packed `audit.py` still prints PASS and matches eleven tables.
- The abstract says one both-path observation is worth more than unlimited one-path history, without the interval.
- Section 6.1 calls \(0.087<\lambda<157/450\) numerical. The certificate supports a closed sufficient left endpoint and does not locate the exact crossover.
- Table 2 reports reductions to one decimal, while the text uses \(42.42\%\).
- Capacity 3 regret \(0.152364\) rounds to the table entry \(0.1524\).
- `learning.py` clips signed log-odds at 24. The clip is not described in the manuscript.
- The one-unit limiting regret in Table 2 is the concentrating value, so its reduction is zero by construction.

## Assumptions matrix

| Result | Volume | Assignment | Shocks | Cross-path dependence | Resources | Observation | Capacity | Status |
|---|---|---|---|---|---|---|---|---|
| General allocation identity | Divisible or integer | Known, or averaged under a common \(c\) | Shared path shocks | Arbitrary | Two-window reset, \(K=H=n\) | None required | Any split of the batch | Exact, once shared shocks hold |
| Concentration threshold | Integer \(n\ge 2\) | Known | Shared path shocks | Through \(c\) | Same | None | Full deployment optimal in the two-window problem | Exact |
| Assignment premium | Integer | Persistent, symmetric prior | Shared path shocks | Same \(c\) after exchange | Same | Assignment revealed | Same | Exact under swap-invariant \(c\) |
| Posterior rule | Integer | Posterior \(p\ge 1/2\) | Shared path shocks | Same \(c\) after exchange | Same | Current belief | Same | Exact under swap-invariant \(c\) |
| Sharp \(c\) bounds | Not required | Fixed margins | Shared path shocks | Feasible couplings | Same | None | None | Exact |
| Finite-horizon recycling | Divisible | Known | Fresh shared shocks | Coupling of the identity | Recycled, lags 1 or 2 | Assignment known | \(K=H=n\), idling allowed | Exact under the identity |
| Redraw premium | Divisible | Redrawn each window | Fresh shared shocks | Same \(c\) after exchange | Recycled | Informed sees the draw | Same | Exact under the identity |
| Learning bound | Divisible or concentrating units | Persistent | Symmetric \(40/10\)-type laws in the stated \(\beta\) | Independent or as in the affinity proof | Recycled | Paired feedback after use | Concentrating learner | Exact bound, symmetric signals |
| Two-unit optimum | Integer, two units | Persistent, symmetric prior | \(40/10\), conditionally independent | Independent given assignment | Recycled | Both used paths observed | Two | Exact for the infinite unweighted problem |
| Larger desks | Integer | Persistent, symmetric prior | \(40/10\), conditionally independent | Independent given assignment | Recycled | Used paths observed | 1–8, 12, 16 | Numerical |
| Independent invoices | Integer | Known or prior | Independent invoice shocks | None beyond the invoice law | Two-window reset | None | Full batch | Exact under \(a+b\ge 1/2\) |
| History premium | Even batch | Switching | Independent path shocks | Through \(c\) | Reset each event | Fixed physical path | Even \(n\) | Exact finite \(h\); unlimited figures partly numerical |
| Breadth interval | Even batch, per unit | Switching, \(40/10\) | Independent path shocks | Independent given assignment | Reset | Exogenous records | Per unit | Computer-assisted sufficient interval |
| Probe threshold | Even \(n\ge 2\) in the section setup | Independent persistent types | \(40/10\), independent | Independent given types | Reset between blocks | Used paths only | Even batch | Exact under that setup |

## What not to claim yet

- That \(0.087\) is the exact crossover.
- That Table 2 is a general optimal policy.
- That a \(42\%\) learning-loss reduction is a throughput, capital or profit gain.
- That every invoice in a bank shares one shock.
- That the unread assemble-to-order chapters have been cleared for priority.
