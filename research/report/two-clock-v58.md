# Two clocks: Version 5.8 verification before Version 5.9

Private research record. Not a manuscript and not a public performance claim.

Branch: `research/two-clock-v58-verification`.
Parent checkpoint: `f9f701f9382e761798e5ab45532093e936d57905` on `research/two-clock-learning-limit`.
Frozen manuscript baseline: Version 5.8. The manuscript was not edited. Evaluation seeds 7000–7099 stayed closed.

The supplied Version 5.8 pack, the breadth certificate, and the reviewer recommendations were treated as claims to test. The calculations below use repository-native scripts.

## 1. Source hashes

| File | SHA-256 |
|---|---|
| `Two_Clocks_One_Float_v5_8.pdf` | `9daf080ab864324e9e3909aeea94b8f15351ec1144972809cc816b3007df0c41` |
| Packed PDF | same digest |
| `Two_Clocks_One_Float_v5_8_LaTeX.zip` | `107c58b42e0f3873bc46db0a739f6803f60a8d69c6dd996489568e9aec0458d0` |
| Packed `two_clocks.tex` | `a19008e8d6fdafcb088ffc1b3f5d64590693b1083e7ed2aa0f87746a9fbc4713` |
| `PAGA_breadth_certificate.py` | `c50005c5be65451555079164931a75acd4aac627c24e8618f1b20dcfdb788804` |

The PDF is 13 pages. The supplied files were not copied into the repository.

## 2. Generalised allocation identity

**Proved.** Shared path shocks are enough. Identical margins and release probability \(1/2\) are not required.

Let the two paths have an arbitrary joint law on the sixteen pairs of release outcomes. Write \(a\) and \(b\) for the probabilities that path 1 and path 2 release both resources early, and \(c\) for the probability that the paths release opposite resources alone. If \(x\) units are sent on path 1 and \(n-x\) on path 2, expected second-window funding is

\[
V(x)=ax+b(n-x)+c\min(x,n-x).
\]

The identity uses only the outcome table: a both-early path contributes its whole volume, and only the two opposite-single cells contribute \(\min(x,n-x)\). Dependence between the paths may be arbitrary. This was checked on 1,716 exact allocations from independently generated 16-cell laws, and on an asymmetric same-bank example whose customer and cash margins are not \(1/2\).

Assume \(a\ge b\) and write \(d=a-b\). For integer batches:

- if \(d>c\), concentration on the better path is uniquely optimal for \(n\ge 1\);
- if \(d<c\) and \(n\ge 2\), the optimal integer allocation puts \(\lceil n/2\rceil\) units on the better path;
- if \(d=c\) and \(n\) is even, every allocation from \(n/2\) through \(n\) ties;
- if \(d=c\) and \(n\) is odd, every allocation from \(\lceil n/2\rceil\) through \(n\) ties.

Strict concentration therefore remains optimal exactly when \(a-b>c\), for \(n\ge 2\). At \(n=1\) the complementarity term is zero, so the better path is optimal whenever \(a>b\).

Under a symmetric prior, and only when the exchanged assignment has the same complementarity probability \(c\),

\[
G_n=\lfloor n/2\rfloor(d-c)^++(n\bmod 2)\,d/2.
\]

The posterior rule \((2p-1)(a-b)>c\) for \(p\ge 1/2\) has the same requirement. A path swap alone preserves \(c\). If the coupling itself depends on the physical assignment, \(c\) must be recomputed under each assignment. In the checked example the two assignments have \(c=9/100\) and \(c=23/200\).

Sharp feasible bounds, given the four single-release margins \(\alpha_C,\alpha_K,\beta_C,\beta_K\), are

\[
\max(0,\alpha_C+\beta_K-1)+\max(0,\alpha_K+\beta_C-1)
\le c\le
\min(\alpha_C,\beta_K)+\min(\alpha_K,\beta_C).
\]

Both endpoints were attained on the asymmetric margins. The original bound \(0\le c\le 1-2a\) is the identical-margin special case.

The finite-horizon recycling argument and the redraw corollary extend once the identity holds and the swapped assignment keeps the same \(c\). The known-assignment rate remains \(v=\max\{a,(a+b+c)/2\}\). They do not need \(1/2\) margins.

These later results still use the original symmetric specification: the concordance likelihood ratio and \(\beta\), the stated affinity bound, the exact two-unit solution, the independent-invoice Fourier theorem as written, history symmetry \(\Pi_h(\lambda)=\Pi_h(1-\lambda)\), and the \(40/10\) breadth certificate.

The intended manuscript order is the general theorem, then the identical-margin case as the identification experiment.

## 3. Observation breadth

**Computer-assisted proof of a sufficient interval.** Not an exact crossover.

Under \(40/10\), one observation of both paths has premium

\[
\max\bigl(0,157/2500-9\lambda/50\bigr)
\]

per unit, which is positive for \(\lambda<157/450\).

The one-path upper bound reveals the hidden assignment immediately before the last eight observations. By the Markov property this dominates every earlier history. The eight subsequent observations and switches were enumerated exactly. At the comparison points:

| \(\lambda\) | Both paths once | One-path upper bound |
|---|---|---|
| \(0.087\) | \(0.047140\) | \(0.047118266972\) |
| \(0.10\) | \(0.044800\) | \(0.043463493000\) |
| \(0.20\) | \(0.026800\) | \(0.019649605632\) |

For \(0\le\lambda_1\le\lambda_2\le 1/2\), the one-path experiment at \(\lambda_2\) is a garbling of the experiment at \(\lambda_1\). Run the symmetric chain backwards from today and toggle an observation mask with probability \((\lambda_2-\lambda_1)/(1-2\lambda_1)\). The construction needs symmetric observation errors, because a flipped concordance bit must have the opposite assignment's signal law. It is undefined as a ratio at \(\lambda_1=1/2\), where both rates must then equal \(1/2\). The endpoint \(\lambda_2=1/2\) was checked. The one-path premium is therefore nonincreasing on \([0,1/2]\).

Seventeen rational subintervals compare the upper bound at the left knot with the both-path premium at the right knot. From \(209/650\) to \(1/2\) the one-path premium is zero, and the both-path premium remains positive up to \(157/450\). The certified sufficient interval is

\[
87/1000\le\lambda<157/450.
\]

The reflected statement above \(1/2\) uses the \(40/10\) symmetry \(\Pi(\lambda)=\Pi(1-\lambda)\). It is not a separate certificate for asymmetric laws.

\(0.087\) is a sufficient boundary. It is not the exact crossover. At \(\lambda=0.086\), fourteen observations of one path already have premium above the both-path premium. The exact lower crossover lies in \((0.086,0.087]\). Uniqueness was not proved.

The comparison prices exogenous access to observations. It does not price the cost of acquiring those observations by routing invoices. The economic question it answers is whether a broader record can beat an arbitrarily long narrower record. In this interval, yes.

## 4. Larger desks

**Independently verified numerical result.** Not a general optimal-policy theorem.

An independent solver allowed every feasible allocation, including partial deployment and complete idling, and updated the posterior with the joint assignment mixture. At the prior, both paths release both resources early with probability \(1/25\), while the product of the predictive marginals is \(1/16\). Using the product changes the two-unit regret from \(0.149936\) to \(0.156742\).

| Capacity | Regret per unit | Absolute saving | Reduction | Equivalent informed windows |
|---|---|---|---|---|
| 1 | 0.260417 | 0 | 0% | 0 |
| 2 | 0.149936 | 0.110481 | 42.42% | 0.177 |
| 3 | 0.152364 | 0.108052 | 41.49% | 0.173 |
| 4 | 0.134330 | 0.126087 | 48.42% | 0.202 |
| 5 | 0.138863 | 0.121554 | 46.68% | 0.194 |
| 6 | 0.132838 | 0.127578 | 48.99% | 0.204 |
| 7 | 0.135552 | 0.124865 | 47.95% | 0.200 |
| 8 | 0.130407 | 0.130010 | 49.92% | 0.208 |
| 12 | 0.128714 | 0.131703 | 50.57% | 0.211 |
| 16 | 0.126465 | 0.133952 | 51.44% | 0.214 |

The concentrating benchmark is \(25/96\). The informed long-run rate is \(0.625\) per unit per window. Table 2 of Version 5.8 matches the displayed capacities to the printed four decimals. The displayed actions also match, except that the one-unit tie is interchangeable: the independent solver selected \(0:1\), and a fresh run of the supplied `learning.py` selected \(1:0\).

Idling did not change the value or the displayed full-balance action at capacities 1 through 8, 12 or 16. The supplied idling check skips capacity 5; the independent check includes it.

The one-unit probes at lead 1, and at lead 2 for capacities 12 and 16, survived clipping bounds 20, 24 and 28. The smallest displayed action gap above capacity 2 is about \(0.0078\) at capacity 12, lead 2. These gaps are floating-point comparisons, not interval certificates.

Clipping the signed log-odds does bias the infinite-horizon calculation. The clipped chain has a tiny positive long-run cost, so the unstopped iteration drifts upward. At clip 24 the drift is far below \(10^{-10}\) in the reported regret. The value-iteration residual is not a mathematical error bound. Finite-horizon exact costs are valid lower bounds on the unweighted infinite cost, but the horizons used here are short and the bounds are loose. The posterior-leader fallback is an upper bound; it matches the optimum at capacities 1 and 2 and is strictly worse from capacity 3.

Regret per unit is higher at capacities 3, 5 and 7 than at the preceding even capacity. That pattern is consistent with indivisibility. It is not a proved explanation.

Separate cash and exposure accounting reproduced the reduced smaller-balance transition on the checked trees. No general capacity theorem is claimed.

## 5. Economic interpretation

**Independently verified numerical result** for the limiting figures. The interpretation is an economic reading of the model, not a live performance claim.

At \(40/10\):

- concentrating limiting regret per unit: \(25/96=0.2604166\ldots\);
- optimal two-unit limiting regret per unit: \(0.14993616\ldots\);
- absolute saving: \(0.11048051\ldots\);
- relative reduction: \(42.42\%\);
- informed deployment rate: \(0.625\) per unit per window;
- absolute saving in informed windows: \(0.1768\).

The concentrating learner's cumulative regret per unit is \(0.1500\) at horizon 2, \(0.2041\) at horizon 8 and \(0.2597\) at horizon 40. The long-run figure is therefore a limiting loss, not a short-run operating gap.

A \(42\%\) reduction in learning loss is a large relative change in a bounded transient cost. It is not a \(42\%\) increase in settlement throughput, capital efficiency, customer reliability or profit. In this persistent model, the assignment is learned and the long-run information premium is zero. A continuing advantage requires unequal observation access, switching, delayed feedback, or another barrier to equivalent learning.

## 6. Shared shocks

**Proved** for the common-shock even-batch share. **Independently verified** by exact convolution for the independent-invoice shares.

At \(40/10\), common path shocks give an assignment premium of \(11\%\) of opening cash on even batches. Independent invoice shocks give about \(1.599\%\) at \(n=32\) and \(0.279\%\) at \(n=1024\). The absolute independent premium grows like \(\sqrt n\), while the share of opening cash falls like \(1/\sqrt n\). The common-shock share stays constant because the whole batch shares one pair of path outcomes.

Modelling hypotheses, not findings from records:

1. Independent invoice shocks: payment-level execution noise, idiosyncratic beneficiary or rail delays.
2. Shared account-rail path shocks: one account pair and rail treated as a unit for a batch window.
3. Shared bank-level shocks: a bank liquidity, cutoff or FX allocation event that can bind several paths.
4. Correlated shocks across banks: a market-wide cutoff or currency event.
5. Persistent path treatment: a stable account, compliance or queue regime.
6. Switching path treatment: a change in that regime between batches.

An account-rail path is not a bank. Two accounts at the same bank may face different treatment and still share a binding bank liquidity constraint. Not every invoice in a bank shares one outcome, and not every path in a bank is interchangeable.

## 7. What Version 5.9 should retain

Retain, after narrowing the wording: the generalised allocation identity; the threshold \(a-b>c\); the assignment premium under swap-invariant \(c\); the exact two-unit solution; the certified breadth interval as a sufficient result.

Narrow: the abstract breadth sentence; the \(42.42\%\) claim, which needs the absolute saving; Table 2, which is numerical and whose tie column is unordered; the historical unlimited-history figures, which remain estimates except where the certificate supplies an upper bound.

Move or qualify: larger-desk probes; operational shock mechanisms; any continuing competitive advantage under persistence.

No remaining mathematical contradiction was found in the symmetric proofs that were rechecked. Version 5.9 should still wait for the claim wording, the assumptions matrix, and a replication command that passes. The supplied `learning.py` currently fails its capacity CSV check because the one-unit tie action is not unique.

## 8. Reproduction

```bash
pnpm research:two-clock:v58
pnpm research:two-clock:v58:smoke
```

`two-clock-v58.py` writes the identity, breadth, shock and economics checks. `two-clock-v58-general.py` writes the generalised allocation checks. `two-clock-v58-desk.py` writes the larger-desk checks. Python 3.10 or later is enough; the scripts use the standard library only.
