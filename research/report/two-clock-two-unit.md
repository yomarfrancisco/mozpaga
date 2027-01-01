# Two clocks: exact two-unit optimal regret

Private research record. Not a manuscript and not a public performance claim.

Branch: `research/two-clock-learning-limit`.
Parent checkpoint: `research/report/two-clock-learning-limit.md`.
Frozen manuscript baseline: Version 5.5. The manuscript was not edited. Evaluation seeds 7000–7099 stayed closed.

The proposal in `PAGA_two_unit_theorem.md` and `PAGA_two_unit_check.py` was treated as a set of claims to check. The supplied SymPy script was run only as a cross-check. The calculations below use a separate implementation with fixed path labels, separate cash and exposure balances, and arithmetic in \(\mathbb{Q}(\sqrt{17})\).

## 1. Verdict

The proposed exact solution survives.

At capacity two, with the persistent \(40/10\) assignment, the infinite unweighted problem is solved by deploying every free unit, splitting on a two-unit tie, and otherwise concentrating on the posterior leader. A one-unit tie may go either way. The limiting optimal regret per unit of opening cash is

\[
\frac{9765-1925\sqrt{17}}{12192}=0.149936160653379547\ldots.
\]

This number lies in the earlier interval \([0.149936158926,\ 0.149936182311]\).

The stationary rule is optimal for the infinite unweighted control problem. The displayed formula is the limit of finite-horizon optimal regrets. Finite-horizon optimality of the same rule is a separate statement. It is recorded below only as a scan.

## 2. Model

Cash and exposure both start at two. Invoices are unit invoices. A deployment occupies one unit of each resource. Holds last one or two windows. Path 1 and path 2 keep their labels. The hidden assignment is persistent and the prior is symmetric. Conditional on the assignment, the two paths draw independent shocks, and shocks are fresh across dates. One used path produces one paired outcome, shared by every unit sent on that path in the window. The pair is observed before the next decision.

Type A releases both resources early with probability \(0.4\). Type B does so with probability \(0.1\). Each resource alone is released early with probability \(1/2\).

Let \(k\) be the signed log-odds, in base four, that path 1 is type A. A concordant pair on path 1 raises \(k\) by one. A discordant pair on path 1 lowers \(k\) by one. Path 2 uses the opposite updates.

The smaller free balance is \(r=\min(K,H)\). After a send of \(m\) units, the next smaller balance is \(2-m+Y\), where \(Y\) is the smaller of the new cohort’s two early-release counts. This identity was checked on the explicit state \((K,H,\text{pending cash},\text{pending exposure})\) for six windows. The reachable set contained 165 states, including 98 states with unequal free balances, and the identity held on every transition. Each missing free unit is a pending late return, and both resources satisfy \(K+\text{pending cash}=2\) and \(H+\text{pending exposure}=2\).

At zero free balance the desk waits one window, pays zero unweighted cost, and returns to a full desk with the same posterior. Thus \(J(0,k)=J(2,k)\).

## 3. Two prior probabilities

At the prior, the probability that both paths produce concordant pairs is \(4/25=0.16\). The probability that both paths release both resources early is \(1/25=0.04\).

These are joint probabilities under the persistent assignment. The product of the predictive marginals is \(1/4\) for concordance and \(1/16\) for both-early. Those products treat the path shocks as independent before the assignment is fixed. The assignment couples the two paths, so the products are the wrong comparison.

The split boundary uses the joint law. After a split at the prior, the four probabilities of \((\lvert k'\rvert,\text{next balance class})\) are \(4/25\), \(4/25\), \(17/50\) and \(17/50\). The full class includes a zero balance, because that state returns to two units after one free window.

## 4. Unweighted cost and the limiting interchange

Write \(U=r-m\) and \(V=0.4m-\mathbb{E}[Y\mid\text{history},\text{action}]\). The informed desk maximises early releases, so \(V\ge 0\). The unweighted stage cost is \(U+V\).

The informed slopes are \(s_0=0\) and \(s_h=1-0.6s_{h-1}\), and \(s_h\to 5/8\). The finite-horizon regret equals the sum of the Bellman shortfalls \(s_h U+s_{h-1}V\).

Let \(J^*\) be the minimum infinite unweighted expected cost, and let \(J_H^*\) be the minimum expected unweighted cost over the first \(H\) windows. Costs are nonnegative, so \(J_H^*\) increases and \(J_H^*\le J^*\). The first \(H\) windows have finitely many deterministic policies, because balances, actions and paired outcomes are finite. A diagonal subsequence of finite-horizon minimisers therefore stabilises on every fixed prefix. The limiting policy has every prefix cost at most \(\lim J_H^*\), so its infinite cost is at most that limit. Hence \(J_H^*\to J^*\).

On any fixed prefix, both shortfall weights converge uniformly to \(5/8\) as the horizon grows. The optimal weighted cost is therefore at least \((5/8-\varepsilon)J_H^*\) for large horizons. A policy with finite unweighted cost has weighted cost tending to \(5/8\) times that cost, by dominated convergence. The candidate below has finite cost \(J^*\). Dividing by the two units of opening cash gives

\[
\lim_{T\to\infty} R_T^*/2=\frac{5}{16}J^*.
\]

## 5. Candidate values

The posterior leader has probability \(4^{\lvert k\rvert}/Z_k\) with \(Z_k=1+4^{\lvert k\rvert}\). Set

\[
J(2,k)=J(0,k)=F_k/Z_k,\qquad J(1,k)=G_k/Z_k,
\]

\[
F_k=x+\lvert k\rvert,\qquad
D_k=F_k-G_k=3+(y-3)(5-\sqrt{17})^{\lvert k\rvert}.
\]

The base \(5-\sqrt{17}\) is the smaller root of \(z^2-10z+8=0\).

For a leader concentration the scaled coefficients are independent of \(k\). Sending two units on the leader has scaled stage cost \(3/5\), and the next absolute log-odds are \(\lvert k\rvert+1\) or \(\lvert k\rvert-1\) with scaled continuation weights \(1/5\) and \(4/5\). Sending one unit on the leader has scaled stage cost \(3/10\). Both early returns leave two units free and raise the absolute log-odds; every other pair leaves one unit free. The scaled continuation weights are \(1/10\), \(1/10\) and \(4/5\). These coefficients were recovered from the assignment mixture for \(k=1,\ldots,12\), and the candidate satisfies the resulting recurrences

\[
F_k=0.6+0.2F_{k+1}+0.8F_{k-1},
\]
\[
G_k=0.3+0.1F_{k+1}+0.1G_{k+1}+0.8G_{k-1}.
\]

At a tie, the one-unit and split actions give

\[
10G_0=3+F_1+3G_1,\qquad
25F_0=11+F_2+G_2+4(F_0+G_0).
\]

The split stage cost is \(11/50\) at every posterior. Given the assignment, exactly one path is type A, so the probability that both paths release both resources early is \(0.4\times 0.1=1/25\). Each resource is early with probability \(1/2\), and the probability that both paths release neither resource is also \(1/25\). Hence

\[
\mathbb{P}(Y=0)=\frac12-\frac1{25},\qquad
\mathbb{E}[Y]=\frac12+\frac{2}{25}=\frac{29}{50},
\]

and \(V=4/5-29/50=11/50\).

Solving the boundary equations gives

\[
x=\frac{1953-385\sqrt{17}}{381},\qquad
y=\frac{703-175\sqrt{17}}{1016}.
\]

Then \(J^*=F_0/2=x/2\), and the limiting regret per unit is \(5x/32\).

A candidate-policy value iteration, used only as a numerical check, reached \(J(2,0)\) within \(2\times 10^{-15}\) of \(x/2\).

## 6. Alternative actions

The bounds \(0.95<x<0.97\) and \(-0.019<y<-0.018\) hold. Also \(x<1\) and \(x-y<1\). The difference \(D_k\) increases from \(y\) toward 3, so \(G_k\le x+k-y<1+k\). Since \(1+4^k\ge 1+k\), both values lie in \((0,1)\). Any action that leaves a feasible unit idle therefore costs more than 1 immediately, which already exceeds the candidate value.

For \(k\ge 2\),

\[
J(2,k)<\frac{k+1}{1+4^k},\qquad J(1,k)<\frac{k+1}{1+4^k}\le\frac{3}{17}.
\]

The upper bound decreases after \(k=2\). A split costs \(11/50>3/17\). Sending one unit to the trailer costs \(0.3\cdot 4^k/Z_k\), and sending two units to the trailer costs \(0.6\cdot 4^k/Z_k\). Both are at least \(24/85>3/17\). Continuation costs are nonnegative, so these deviations stay above the candidate value for the whole tail.

The remaining alternatives sit at \(\lvert k\rvert\le 1\). The exact excesses of the named deviations are

| \(k\) | Free | Alternative | Excess |
|---|---:|---|---|
| 0 | 2 | Concentrate | \(-659/635+77\sqrt{17}/254\) |
| 1 | 1 | Send to the trailer | \(4853/3175-42\sqrt{17}/127\) |
| 1 | 2 | Send both to the trailer | \(9/25\) |
| 1 | 2 | Split | \(292/125-14\sqrt{17}/25\) |

Every excess is positive. The same comparison, with cash and exposure stored separately, was repeated for every feasible send on every pair of free balances in \(\{0,1,2\}^2\) and every signed \(k\) from \(-8\) to \(8\). All 340 action values were at least the candidate value, and the minimisers were exactly the prescribed actions.

## 7. Transversality

Under the candidate rule, Bellman equality and \(J\ge 0\) bound every expected partial sum by the initial value. The policy therefore has finite total expected cost.

Consider any policy with finite unweighted cost. A positive free balance recurs at least every other window. For a fixed \(M\), a ready state with \(\lvert k\rvert\le M\) has a uniformly positive stage cost for every action: an idle feasible unit costs at least 1, a split costs \(11/50\), and a concentration costs at least \(0.3/(1+4^M)\). The expected number of such visits is finite. An empty window lasts one step and keeps the same posterior, so it does not hide a visit to bounded \(k\). Thus \(\lvert k\rvert\to\infty\) almost surely. The candidate value is bounded and tends to zero as \(\lvert k\rvert\to\infty\), so its expected terminal value vanishes.

Iterating the Bellman inequality for a finite-cost policy and passing to the limit shows that its cost is at least \(J\). The candidate attains \(J\). An infinite-cost policy does not improve the infinite unweighted minimum. Therefore \(J^*=x/2\).

## 8. Finite horizons

The infinite theorem does not by itself say that the stationary rule is optimal at a finite horizon.

Two finite calculations are recorded as evidence. They allow every feasible send, including a partial send.

| Horizon | Unweighted optimal cost per unit | Weighted optimal regret per unit |
|---|---:|---:|
| 6 | 0.192488 | 0.126558 |
| 12 | 0.224065 | 0.139844 |

On every reached state through unweighted horizon 20 and weighted horizon 24, the stationary rule attained the finite optimum. On the last weighted window every full deployment ties, because the weight on \(V\) is zero. The weighted regret at 12 windows matches the earlier checkpoint value \(0.139844\). The earlier weighted regret at 40 windows is \(0.149798\), which remains below the infinite limit. These scans do not prove finite-horizon optimality for every horizon.

The unweighted optimal cost per unit is still below the infinite value \(x/4=0.239898\ldots\) at 12 windows, and it is rising.

## 9. Comparison with concentration

The concentrating posterior learner has limiting regret \(25/96\) per unit. The optimal limit is smaller by the factor

\[
1-\frac{9765-1925\sqrt{17}}{12192}\Big/\frac{25}{96}\approx 0.424245.
\]

The rounded figure \(42.42\%\) is this relative reduction in cumulative expected learning loss. It is not a gain in volume and not a PAGA performance estimate.

At one unit the desk cannot split, and the concentrating learner is already optimal. The two-unit formula is the first capacity at which the split changes the optimum.

## 10. What remains open

The closed form is proved for this two-unit \(40/10\) desk under the timing and observation assumptions above. It is not claimed for another capacity, an asymmetric pair, another shock coupling, or delayed evidence.

Finite-horizon optimality of the stationary rule remains unproved for arbitrary horizons, even though the scans above found no counterexample.

Version 5.5 stays frozen. This checkpoint stops for manuscript preparation.

## 11. Reproduction

```bash
pnpm research:two-clock:two-unit
pnpm research:two-clock:two-unit:smoke
pnpm exec tsx --test research/scripts/two-clock-two-unit.test.ts
```

Machine-readable results: `research/results/two-clock/two-unit.json`.
