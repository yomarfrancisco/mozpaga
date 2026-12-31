# Two clocks, one float: value and learnability checkpoint

Private research record. Not a public performance claim. Not a manuscript.

Branch: `research/two-clock-information`.
Baseline verified by the independent reviewer: `1fdb05a38d33e0b066484bb61f2dee6a441c3168`.

The reviewer ZIP was used only as a cross-check. Its files were not merged. Evaluation seeds 7000–7099 stayed closed. The calculations in this checkpoint are exact. Development seeds were not required.

Working title under investigation:

Two Clocks, One Float: The Value and Learnability of Settlement Information Under Correlated Liquidity Shocks

## 1. Strongest proved result

In the two-window common-path-shock model with identical Bernoulli marginals, the informed allocation is bang-bang. Concentration on the more concordant path is optimal if and only if \(a(1-b)>1/4\). Otherwise equal splitting is optimal even with perfect knowledge of the path types, and the before-feedback information premium is zero.

When concentration is optimal and \(n\) is even, the window-2 premium is

\[
n\bigl(a(1-b)-1/4\bigr).
\]

For the 40/10 laws this premium is \(0.11n\). The same common shock gives each sampled path one paired observation per window, independent of volume. Independent invoice shocks give one paired observation per invoice, while the 40/10 premium grows much more slowly and the relative premium falls.

The broad conjecture is therefore false without restrictions. The surviving statement is narrower: when the informed optimum concentrates, common path shocks preserve a first-order value of joint-clock information and reduce the number of independent observations available to learn the hidden assignment.

## 2. Corrected earlier checkpoint

- \(2/3-4/7=2/21\). The improvement over \(4/7\) is \(1/6\), or \(16.67\%\).
- \(\max(C,R)\) is submodular. \(\min(C,R)\) is supermodular. Positive dependence weakly improves two-window throughput and can have zero value under slack resources.
- Known aligned path: \(2/3\). Renewed hidden assignment: \(4/7\). Persistent unknown path with no learning: expected rate \(7/12\). Persistent uniform selection with no learning: \(4/7\). Persistent revealing learning: long-run rate \(2/3\).
- Common crossed shock: window-2 shortfall relative to aligned throughput is \(100\%\). Gap divided by opening capital is \(1/2\).
- \(\rho\) selects a common-shock environment. It is not a fraction of transactions.
- The one-clock regime-flip valuation error is asymptotically \(0.30n\). The exact finite values divided by \(n\) are \(0.3014656\), \(0.3001099808\), \(0.3000012735\) and \(0.3000000004\) at \(n=4,8,16,32\). This valuation error is not the value of information.

## 3. Two-window aligned/crossed information theorem

Assumptions: two paths, aligned law \(P(1,1)=P(2,2)=1/2\), crossed law \(P(1,2)=P(2,1)=1/2\), identical marginals, hidden symmetric assignment, \(K=H=n\), demand at least \(n\) in each of two windows, and first-window routing before feedback.

Under a common path shock, joint-informed window-2 throughput is \(n/2\). Every split has the same expected value \(n/4\) for the marginal-informed agent. The incremental value is \(n/4\). Total throughput rises from \(1.25n\) to \(1.5n\), a \(20\%\) improvement.

Under independent invoice shocks, the best marginal-informed split concentrates on one unknown path. The premium is \(\frac14\mathbb E|S_n|\), where \(S_n\) is a symmetric random walk of \(n\) independent \(\pm 1\) increments. The asymptotic constant is \(\sqrt{n/(8\pi)}\) after the usual local-limit normalisation of \(\mathbb E|S_n|\).

Randomised splits cannot beat the best deterministic split, because expected throughput is linear in the allocation lottery. In the checked 40/10 common-shock instances, partial first-window admission and deliberate idling did not improve either benchmark. This remains a two-window, before-feedback comparison. It does not establish a permanent premium under persistent fully learnable treatment.

## 4. Overlapping distributions

Type A has masses \(0.40,0.10,0.10,0.40\) on \((1,1),(1,2),(2,1),(2,2)\). Type B reverses the concordant and discordant masses. Marginals are identical.

If path 1 is Type A, path 2 is Type B, and each path receives one common pair, enumeration of the sixteen joint outcomes gives

\[
V(x)=0.4x+0.1(n-x)+0.08\min(x,n-x).
\]

The informed optimum places all \(n\) units on Type A and earns window-2 throughput \(0.4n\). Under the symmetric prior the uninformed optimum splits equally for even \(n\) and earns \(0.29n\). The premium is \(0.11n\). Total throughput rises from \(1.29n\) to \(1.4n\). The relative improvement over total uninformed throughput is \(0.11/1.29\approx 8.53\%\).

For odd \(n\), the best uninformed split uses \(\lfloor n/2\rfloor\) and the premium is \(0.11n+0.04\).

For the general family,

\[
V(x)=ax+b(n-x)+2\bigl(\tfrac12-a\bigr)\bigl(\tfrac12-b\bigr)\min(x,n-x).
\]

Let \(\gamma=2(1/2-a)(1/2-b)\). For posterior \(p=\mathbb P(\text{path 1 is Type A})\), the window-2 value is linear on each side of \(n/2\). The optimum is equal splitting or concentration on the more likely Type A path. Concentration on path 1 is preferred once

\[
p>\frac12+\frac{\gamma}{2(a-b)},
\]

provided that threshold lies in \((1/2,1]\). For 40/10 the threshold is \(19/30\approx 0.633\).

Diversification is optimal even with perfect type knowledge when \(a(1-b)\le 1/4\). Example: \(a=0.3\), \(b=0.2\), \(n=8\). Both joints differ, both agents split equally, and the premium is zero. The proposed claim that the informed optimum always concentrates is therefore false.

Under independent invoice shocks the 40/10 informed optimum still concentrated in every computed instance through \(n=32\). The uninformed optimum also concentrated on one unknown path. The premium was \(0.512\) at \(n=32\), about \(0.090\sqrt n\). An exact asymptotic constant for that independent premium is not proved here.

## 5. Observation and learning

A completed paired observation multiplies the likelihood ratio by \(4\) or \(1/4\). The sufficient statistic is the number of concordant pairs. Customer durations alone have mutual information zero. Recovery durations alone have mutual information zero. For the 40/10 laws, \(\mathrm{KL}=0.6\log 4\) and the Chernoff information is \(-\log 0.8\).

One window of aggregate release counts \((X_C,X_R)\) is not equivalent to paired invoice data. At \(n=1\) the aggregate pair is the invoice pair. At \(n=8\), paired observations have Bayes error \(0.033\), while one window of aggregate counts still has Bayes error \(0.310\). Aggregate counts therefore contain some dependence information, and that information does not grow like the number of invoices inside one window.

In the lag-\(\{1,2\}\) model, absence of a release by the end of window 1 reveals duration 2. The four boundary states are fully revealing. They are not missing data. Right-censoring, evidence delay and unverified records remain distinct and are not needed for this finite-support result.

## 6. Shock concentration, mismatch and information value

For the crossed law and equal clusters of size \(b_n\), with \(m_n=n/b_n\),

\[
\mathbb E|X_C-X_R|=b_n\,\mathbb E|2S_{m_n}-m_n|=\Theta\bigl(b_n\sqrt{m_n}\bigr)=\Theta\bigl(\sqrt{n b_n}\bigr).
\]

This is a physical mismatch statement. It is not automatically the optimal value of information.

Computed 40/10 window-2 premiums:

| \(n\) | Independent | Cluster size 4 | Common path shock |
|---|---:|---:|---:|
| 8 | 0.268 | 0.600 | 0.880 |
| 16 | 0.367 | 0.804 | 1.760 |
| 32 | 0.512 | 1.073 | 3.520 |

Independent observations per path and window are \(n\), \(n/b_n\) and \(1\) in those three structures. Economic value and statistical information therefore move in opposite directions as shocks become more concentrated, but only inside the concentration regime of the overlapping family. The mismatch scaling, the information-value scaling and the learning-regret scaling are recorded separately.

## 7. Learning regret and changing treatment

The oracle knows the path types and not the future shocks. Regret is expected window-2 throughput lost against that oracle.

In the repeated common-shock block model with \(n=6\) and horizon \(6\), Bayes-optimal regret was \(1.343\). Myopic regret was \(1.348\). Permanent equal diversification had regret \(3.960\). A fixed probe that leaves one unit on the other path had regret \(2.157\). One invoice on a path reveals the same common-shock pair as the whole path allocation, so exploration can be cheap. In this instance the Bayes rule improves on myopic allocation only slightly, and the fixed probe rule does not.

Persistent revealing feedback drives classification error down. Cumulative regret remains positive because the early windows are paid for at capital scale \(n\). Under common shocks, extra volume does not create extra independent observations.

Changing treatment uses an exact filter. With \(n=8\) and eight windows:

- \(\lambda=0\): cumulative premium \(2.346\), and the per-window gap falls as the assignment is learned.
- \(\lambda=0.1\): cumulative premium \(4.667\), with a residual per-window gap near \(0.522\) by window 8.
- \(\lambda=1/2\): premium \(0.88\) in every window. Learning does not transfer.
- \(\lambda=1\): the same path as \(\lambda=0\). Deterministic reversal is predictable after the assignment is identified.

An irreducible before-feedback premium remains whenever the current assignment is unknown at the decision epoch. Predictable change and unpredictable renewal are different.

Genuine continuous capital recycling was not solved in this checkpoint. The repeated-block model isolates learning from inventory carry-over. That limitation is recorded rather than filled by a simulator sweep.

## 8. Practical interpretation

The PAGA learning unit remains Mozambique account \(\times\) South African account \(\times\) rail. Two paths inside one bank can have different paired treatment and still share a liquidity regime.

Paired customer-payment and capital-recovery histories are the identifying observations. Marginal clocks alone do not identify dependence. Many invoices exposed to one bank event are not many independent observations. Extra working capital increases the economic stake of a misclassified path faster than it increases statistical information when the shock is shared. An economically distinct path adds a new observation opportunity only when its shock is not the same bank event. The desk may leave capital uncommitted. Maximum utilisation is not assumed optimal. Accepted-commitment reliability, throughput and the probability of fulfilling every invoice remain distinct. The lag-\(\{1,2\}\) laws are theoretical instruments, not estimated PAGA laws.

## 9. Reproduction

```bash
pnpm research:two-clock
pnpm exec tsx --test research/scripts/two-clock-exact.test.ts
pnpm research:two-clock:learn
pnpm research:two-clock:learn:smoke
pnpm exec tsx --test research/scripts/two-clock-learnability.test.ts
```

Figures are generated from `research/results/two-clock/learnability.json`:

- `research/figures/two-clock/learnability-fig1-voi.svg`
- `research/figures/two-clock/learnability-fig2-information.svg`
- `research/figures/two-clock/learnability-fig3-regret.svg`

## 10. Stop

This is the final theoretical checkpoint before Version 5 drafting. No congested-simulator sweep, live-data analysis, confirmatory evaluation or manuscript rewrite is part of this record.
