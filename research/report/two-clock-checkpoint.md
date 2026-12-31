# Two-clock checkpoint

Sections 0–4 only. Private research record. Not a public performance claim.

Correction note. The learnability checkpoint corrects four statements in the original text: the rate increment is \(2/21\), not \(1/21\); \(\max(C,R)\) is submodular; the five information structures are distinct; and \(\rho\) selects an environment rather than a fraction of transactions. Historical numerical files `checkpoint.json` and `checkpoint-smoke.json` are preserved. Corrected denominators and the regime-flip valuation error are in `research/results/two-clock/learnability.json`.

Branch: `research/two-clock-information`, created from the fluid extension `903acf67da05816f093fc32d65af719f963cc0a2`.

Ancestry, oldest to newest:

1. Version 3 evidence `b0a7d0497883acf46fd9b09bfa2203e12ecef3ed`
2. Identification checkpoint `edc238f1ea6a6965c8bd0ae894089830cd5ec2c0`
3. Original many-window theory `354e12f6ba9853bb4f0a17001e5c454ceef633c0`
4. Corrected theory `9c44f9ecd258c673b3628f945fb4f08fc13242b2`
5. Fluid extension `903acf67da05816f093fc32d65af719f963cc0a2`

Each later research commit is a descendant of the earlier ones. The two-clock branch therefore already contains the Version 3 simulator record, the identification checkpoint, and the many-window solvers. Historical commands remain:

```bash
pnpm research:paper
pnpm research:identify
pnpm research:theory
pnpm research:theory:extension
pnpm research:two-clock
pnpm exec tsx --test research/scripts/two-clock-exact.test.ts
```

Evaluation seeds 7000–7099 remain closed. No production, live-data, publication or deployment action is part of this checkpoint.

Supporting notes:

- [Literature](two-clock-literature.md)
- [Model](two-clock-model.md)
- [Register](two-clock-register.md)
- Machine-readable results: `research/results/two-clock/checkpoint.json`
- Figures: `research/figures/two-clock/`

## 1. Strongest proved result

The strongest proved result is the combination of T2, T6, T7 and T10.

Identical marginal customer and recovery clocks do not determine throughput. With \(K=H=1\), the aligned environment settles at rate \(2/3\) and the crossed environment at rate \(1/2\). In the two-window model, independent invoice shocks make the window-2 gap divided by opening capital vanish as \(O(n^{-1/2})\), while a common crossed shock keeps window-2 throughput at 0. Against aligned window-2 throughput the shortfall is then \(100\%\). On a common network with identical known marginals and a hidden assignment renewed on every deployment, joint-clock information raises the optimal single-unit rate from \(4/7\) to \(2/3\). The increment is \(2/21\), a \(16.67\%\) improvement over \(4/7\).

Proofs are in Section 3 below. The exact solver reproduces the numerical identities.

## 2. What existing literature already implies

Little’s law implies the single-unit rate once holding time is \(\max(C,R)\). Concordance ordering implies that, for fixed marginals, more positive dependence of \((C,R)\) lowers that holding time. Blackwell’s theorem implies that joint information cannot reduce the value of an optimal policy. Loss networks and Zhang–Cheung already allow complementary or multiple reusable resources with correlated consumption and durations.

Those sources, as accessed, do not state the settlement comparison between identical marginals and different joints, the pooling distinction, or the hidden-type information gap.

## 3. Proofs

### 3.1 Single-unit rates

Assume \(K=H=1\), continuous demand, and i.i.d. pairs \((C,R)\). After a deployment the unit can fund again only when both resources have returned. The cycle length is \(\max(C,R)\). Renewal reward, or Little’s law with \(L=1\), gives rate \(1/\mathbb E[\max(C,R)]\).

Environment A: \(\max=1\) or \(2\) with equal probability, mean \(1.5\), rate \(2/3\).
Environment B: \(\max=2\) almost surely, rate \(1/2\).
Relative gap: \((2/3-1/2)/(1/2)=1/3\).

Both environments have \(\mathbb E[C]=\mathbb E[R]=1.5\) and the same marginal laws.

The function \(\max(c,r)\) is submodular and \(\min(c,r)\) is supermodular. Tchen’s concordance order therefore lowers \(\mathbb E[\max(C,R)]\) when the marginals are fixed and concordance rises. Under the established two-window assumptions, positive dependence weakly improves throughput. The improvement can be zero when one resource is sufficiently slack. This ranking is not extended here to arbitrary dynamic networks.

### 3.2 Two-window mismatch

Fund \(n\) units in window 1 with \(K=H=n\). Let \(X_C\) and \(X_R\) be the numbers of customer and capital releases before window 2. Then \(Y=\min(X_C,X_R)\) and

\[
\min(x,y)=\frac{x+y-|x-y|}{2},
\]

so

\[
\mathbb E[Y]=\frac{\mathbb E[X_C]+\mathbb E[X_R]-\mathbb E[|X_C-X_R|]}{2}.
\]

Aligned independent law: \(X_C=X_R\sim\mathrm{Bin}(n,1/2)\), so \(\mathbb E[Y]=n/2\).
Crossed independent law: \(X_R=n-X_C\), so \(Y=\min(B_n,n-B_n)\) with \(B_n\sim\mathrm{Bin}(n,1/2)\).
The mismatch \(\mathbb E|2B_n-n|\) is \(\Theta(\sqrt n)\). Hence the absolute window-2 gap is \(\Theta(\sqrt n)\). Dividing that gap by opening capital \(n\) gives a quantity of order \(O(n^{-1/2})\). That ratio is not the only relative comparison. The same absolute gap must also be reported against informed window-2 throughput, uninformed window-2 throughput where that denominator is positive, total informed horizon throughput, and total uninformed horizon throughput.

Exact values from the solver:

| \(n\) | Aligned window 2 | Crossed independent | Relative gap | Crossed common |
|---|---|---|---|---|
| 1 | 0.5 | 0 | 0.500 | 0 |
| 8 | 4 | 2.90625 | 0.137 | 0 |
| 32 | 16 | 13.761 | 0.070 | 0 |
| 128 | 64 | 59.495 | 0.035 | 0 |

Common aligned shock: with probability \(1/2\) every unit releases, otherwise none do, so \(\mathbb E[Y]=n/2\).
Common crossed shock: one clock releases all units and the other releases none, so \(Y=0\). The absolute window-2 gap is \(n/2\). Divided by opening capital the gap is \(1/2\). Divided by informed window-2 throughput the shortfall is \(100\%\). The uninformed window-2 denominator is zero, so that ratio is undefined. Divided by total informed horizon throughput \(1.5n\) the gap is \(1/3\). Relative improvement over total uninformed horizon throughput \(n\) is \(1/2\).

The parameter \(\rho\) is the probability that a common-shock environment is selected instead of an independent-invoice environment. The window-2 gap is the linear mixture of the two environment gaps. This is not a model in which a fraction \(\rho\) of transactions experiences a shared shock. At \(n=64\), the gap divided by opening capital rises from \(0.050\) at \(\rho=0\) to \(0.500\) at \(\rho=1\).

### 3.3 Unequal resources

Window 1 funds \(m=\min(n,K,H)\). Window 2 feasible deployments equal \(\min(n,H-m+X_C,K-m+X_R)\).

If \(K\ge n+m\) and \(H=n\), then \(K-m+X_R\ge n\), so window-2 throughput equals the customer releases, capped by demand. Identical customer marginals then give identical throughput, and dependence has zero value. The symmetric statement holds when exposure is slack.

The binding-clock conjecture therefore holds in this two-window model: when one resource is slack, the other clock determines throughput, and information about the slack clock has zero marginal value. Near balance, both clocks can bind on different sample paths, and dependence retains positive value. At \(n=8\), \(K=H=8\), the aligned-minus-crossed total gap is \(1.09375\). At \(K=16\), \(H=8\), the gap is 0.

The conjecture is not proved for many windows, routing, or endogenous congestion.

### 3.4 Joint-clock information

Physical network: two paths, \(K=H=1\), continuous demand. One path has the aligned law and one has the crossed law. The assignment is random and independent of path labels. Both paths have the same marginals.

The joint-informed agent selects the aligned path and earns rate \(2/3\).

Five information structures must be kept distinct.

1. Known aligned path: rate \(2/3\).
2. Hidden assignment independently renewed on every deployment: every path choice has expected holding time \(1.75\), hence rate \(4/7\).
3. Persistent assignment, one permanently selected unknown path, and no learning: the expected long-run rate is \(\frac12(2/3+1/2)=7/12\).
4. Persistent assignment, independent uniform path selection on every deployment, and no learning: rate \(4/7\).
5. Persistent assignment, observable fully revealing paired outcomes, and rational learning: after identification the long-run rate is \(2/3\).

The increment \(2/3-4/7=2/21\) compares the known aligned path with the renewed hidden assignment. A restricted non-learning policy is not the optimal marginal-informed agent once paired outcomes are observable.

This checkpoint’s original comparison is a known-parameter comparison before paired outcomes are observed. The later learnability checkpoint studies what happens after those outcomes arrive.

When \(K=2n\) and \(H=n\), both agents face the same customer-release law, and the incremental value is zero.

## 4. Direct answers

1. **Strongest proved result.** Identical marginal clocks can produce a \(33.3\%\) single-unit rate gap; independent pooling shrinks the relative two-window gap; common shocks preserve a first-order gap; joint-clock information can strictly dominate exact marginal information.

2. **Already implied by literature.** Single-unit rates, the concordance ranking, the non-negative value of finer information, and the mere existence of multi-resource reusable models.

3. **Strict value of joint-clock information with known marginals.** Yes, in the hidden-type single-unit network, before paired outcomes are observed. No, when one resource is slack and the binding clock has identical marginals.

4. **Does the dependence effect disappear as the desk grows?** The relative effect disappears under independent invoice shocks. The absolute mismatch still grows like \(\sqrt n\).

5. **Can common bank shocks preserve a first-order effect?** Yes. Under a common crossed shock, window-2 throughput is 0 against aligned throughput \(n/2\). The shortfall relative to aligned window-2 throughput is \(100\%\). The gap divided by opening capital remains \(1/2\).

6. **Binding-clock conjecture.** It holds in the two-window model under the slack conditions in Section 3.3. It is not established for many windows or routing. A counterexample to a naive always-binding rule is the balanced case \(K=H=n\), where neither clock is slack and both joints matter.

7. **Smallest counterexample to a proposed generalisation.** \(K=2n\), \(H=n\), identical customer marginals, different joints: dependence and joint-clock information have zero value. Positive dependence is therefore not always beneficial.

8. **Candidate central theorem for Version 5.** The pooling dichotomy: with identical marginal clocks, independent invoice shocks make the relative dependence effect vanish, while common bank shocks preserve a first-order effect; joint-clock information has value only when both resources can bind. This is distinctive relative to the accessed sources, and it still needs independent literature review.

9. **Practical recommendation.** PAGA should eventually learn paired customer and recovery outcomes by path, not only two marginal clocks. Ranking by one clock is justified only when the other resource is slack. Pooling across paths is safer when shocks are idiosyncratic and more dangerous when a bank regime moves both clocks together. These are recommendations, not empirical findings.

10. **Unproved or unverified.** Many-window optimality, routing, learning, congestion, live materiality, and a complete literature search of unread full texts, including Bech–Garratt, Kelly 1991, Flatto–Hahn, and the full reusable-resource papers whose abstracts alone were accessible.

## 5. Stop

This checkpoint stops for review. The many-window programme, persistent learning, capital sweep and confirmatory evaluation are not started.
