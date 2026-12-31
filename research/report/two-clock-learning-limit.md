# Two clocks: learning limit and the Version 5.5 review

Private research record. Not a manuscript and not a public performance claim.

Branch: `research/two-clock-learning-limit`.
Parent: `a2fe90d96014c6ec3f49b2687110c1e652590673`.
Frozen manuscript baseline: Version 5.5, PDF SHA-256 `32d56d2aaf5eb4435ef5e031e7389a210c7eed9f209229f5b4e6b2ecb7a31d1a`.
The manuscript and the Version 5.5 pack were not edited. Evaluation seeds 7000–7099 stayed closed.

The independent review in `PAGA_v55_referee_report.md` was treated as a set of claims to check. Its script was run only as a cross-check. The calculations below use a separate implementation.

## 1. Verdict on the review

The review is right on the points that change the paper.

- Version 5.5 Proposition 3 states a bound for a general pair \((a,b)\), but its proof says the votes are independent whichever path produced them. That sentence is false when \(a+b\neq 1/2\).
- The Version 5.5 audit updates a signed vote count. At \(45/20\) that rule is not the posterior learner. The reported discrepancy is real: at 120 windows the signed-vote loss is \(0.410086n\) and the posterior loss is \(0.254297n\).
- The \(40/10\) losses in Version 5.5 are the losses of the posterior learner. At those laws the two rules coincide.
- The limit \(25/96\) is correct for the concentrating posterior learner at \(40/10\). It is policy regret, not the value of information once the desk can split.
- Figure 2 and the conclusion compare different objects. The redraw curve is the optimal uninformed loss under reassignment. The persistent curve is one learner.

The review’s replacement proof is the right repair. The bound itself survives.

## 2. Model used here

The setting is Version 5.5 Proposition 2, with a persistent hidden assignment and a symmetric prior. Path 1 is type A. A type with parameter \(u\) releases both resources early with probability \(u\), and each resource alone has early-release probability \(1/2\). One deployment on a path produces one release pair. The pair is observed before the next decision. If the deployment does not release both resources, the next window has nothing free; the following window is fully available. The concentrating learner sends every free unit to the path it currently believes more likely to be A, and tosses a fair coin on a tie.

Informed value uses concentration on A, which is optimal when \(a-b>c\). The loss \(R_T\) is informed deployments minus the learner’s deployments. Because the learner concentrates, \(R_T/n\) does not depend on \(n\).

## 3. Why the independence sentence fails

Orient a vote so that \(+1\) favours path 1 being A.

- If the learner uses path 1, a positive vote has probability \(2a\).
- If the learner uses path 2, a positive vote has probability \(1-2b\).

These probabilities are equal only when \(a+b=1/2\). Path choice depends on earlier votes, so the vote law depends on the history. Fresh shocks do not restore independence. At \(40/10\), \(a+b=1/2\) and both probabilities equal \(0.8\), so the \(40/10\) example does not exhibit the defect.

## 4. Affinity proof of the bound

Let \(P_k\) and \(Q_k\) be the laws of the history of the first \(k\) deployments under the two assignments. The history records the chosen path and the observed pair. The learner’s path probabilities depend only on that history, so they are the same under both assignments.

The Bhattacharyya affinity is
\[
\rho(P,Q)=\sum_h\sqrt{P(h)Q(h)}.
\]
Before any deployment, \(\rho=1\). Suppose the affinity after \(k\) deployments is \(\beta^k\). At a fixed history the next path is chosen with the same probabilities under both assignments. On either path, the two conditional laws of the pair have affinity
\[
\beta=\sqrt{4ab}+\sqrt{(1-2a)(1-2b)}.
\]
Interchanging the two laws leaves affinity unchanged. Averaging over the path choice and the pair therefore multiplies the history affinity by \(\beta\). Hence the affinity after \(k\) deployments is \(\beta^k\).

The numerical check matches this identity through four deployments at \(40/10\) and at \(45/20\).

For equal priors, the posterior rule, with half weight on ties, has error
\[
\frac12\sum_h\min\bigl(P_k(h),Q_k(h)\bigr)\le\frac12\rho(P_k,Q_k)=\frac{\beta^k}{2}.
\]
The inequality is \(\min(p,q)\le\sqrt{pq}\).

An incorrect deployment has informed shortfall at most \((a-b)n\). The shortfall is zero when the learner picks A, and it is zero in a window with nothing free. Index the possible mistakes by deployment number and drop the finite-horizon indicator. Then
\[
R_T\le (a-b)n\sum_{k\ge 0}\frac{\beta^k}{2}=\frac{(a-b)n}{2(1-\beta)}.
\]
Idle windows add neither a vote nor a shortfall. The waiting time is a function of the observed pair, so endogenous recycling does not change the deployment-indexed affinity. A finite horizon only removes terms. The bound therefore holds for every horizon, every \(n\), and every admissible pair with \(a-b>c\), including \(a+b\neq 1/2\) and the endpoints \(b=0\) or \(a=1/2\), provided \(\beta<1\). If \(\beta=1\), the two pair laws coincide and the learning problem is absent.

The performance-difference decomposition in Version 5.5 can stay. The sentence that asserts independent votes should be replaced by this affinity argument.

## 5. Bayesian learner

The odds that path 1 is A start at 1. A concordance on path 1 multiplies the odds by \(a/b\). A discordance on path 1 multiplies the odds by \((1-2a)/(1-2b)\). Path 2 uses the reciprocal multipliers. A zero likelihood is stored as odds 0 or as certainty, so the endpoints \(b=0\) and \(a=1/2\) do not divide by zero.

The signed-vote rule remains available as a historical comparison. It agrees with the posterior rule exactly when one concordance and one discordance cancel, which holds at \(40/10\) and fails at \(45/20\).

Exact losses, per unit of cash:

| Laws and rule | \(T=2\) | \(T=8\) | \(T=40\) | \(T=120\) |
|---|---:|---:|---:|---:|
| \(40/10\), both rules | 0.150000 | 0.204143 | 0.259678 | 0.260417 |
| \(45/20\), signed votes | 0.125000 | 0.196608 | 0.347862 | 0.410086 |
| \(45/20\), posterior | 0.125000 | 0.185447 | 0.252661 | 0.254297 |
| \(50/0\), posterior | 0.250000 | 0.167969 | 0.166667 | 0.166667 |

The \(45/20\) figures match the review. The original \(40/10\) figures are unchanged. At \(50/0\) one observation identifies the assignment, and the loss stays at \(1/6\) once the horizon is long enough for the continuation slope to settle. Backward induction and a separate forward propagation agree at \(40/10\) and \(45/20\).

## 6. The \(25/96\) limit

Work at \(40/10\), and index decisions by deployments. The signed evidence for the true assignment is a random walk with up-probability \(4/5\).

The probability of returning to zero is \(2/5\). The expected number of visits to zero, counting the start, is
\[
\frac{1}{1-2/5}=\frac53.
\]
From zero, the probability of ever hitting \(-1\) is \((1/5)/(4/5)=1/4\). Hence the probability of ever hitting \(-j\) is \(4^{-j}\). Conditional on hitting \(-j\), the expected number of visits to \(-j\) is again \(5/3\). The learner is wrong at every negative state and wrong on half of the visits to zero. The expected number of incorrect deployments is therefore
\[
\frac53\left(\frac12+\sum_{j\ge 1}4^{-j}\right)=\frac53\left(\frac12+\frac13\right)=\frac{25}{18}.
\]

At a deployment the free balance is \(n\). An error changes the next balance by \((a-b)n=0.3n\) in expectation. The informed continuation slope after a deployment with \(h\) windows left is the slope \(s_{h-1}\) of Proposition 2. That slope tends to \(1/(2-0.4)=5/8\), and it never exceeds 1.

Let \(E_k\) be the event that the \(k\)-th deployment is incorrect, counting a tie as half. Every deployment occurs after finitely many windows, because a failed release is followed by one idle window and then a full desk. For each fixed \(k\), the remaining horizon at the \(k\)-th deployment tends to infinity as \(T\to\infty\), so the slope tends to \(5/8\). The \(k\)-th shortfall is at most \(0.3n\), and \(\sum_k\mathbb P(E_k)=25/18<\infty\). Dominated convergence gives
\[
\lim_{T\to\infty}\frac{R_T}{n}=\frac{3}{10}\cdot\frac58\cdot\frac{25}{18}=\frac{25}{96}.
\]
The same recursion already contains the idle windows, so the limit survives capital recycling. At \(T=200\) the exact loss is within \(7.1\times 10^{-13}\) of \(25/96\). The reported \(0.2604n\) is this limit rounded at 120 windows.

This is the limit for the named concentrating learner. It is not an optimal Bayes value.

## 7. Symmetric family

Assume \(a+b=1/2\), \(0\le b<a\le 1/2\), and \(a-b>c\). Then a correctly oriented vote has probability \(2a\), whichever path is used. The walk has up-probability \(p=2a>1/2\). The same visit calculation gives
\[
\mathbb E[\text{incorrect deployments}]=\frac{1}{8(a-b)^2}.
\]
The informed release rate is \(a\), so the continuation slope tends to \(1/(2-a)\). Therefore
\[
\lim_{T\to\infty}\frac{R_T}{n}=\frac{1}{8(a-b)(2-a)}.
\]
At \(40/10\) this is \(25/96\). At \(45/5\) it is \(25/124\). At the endpoint \(a=1/2\), \(b=0\), the walk never leaves zero after the first observation, the expected error count is \(1/2\), and the limit is \(1/6\).

The formula is a theorem for this learner under those hypotheses. It is not claimed for \(a+b\neq 1/2\), and it is not claimed when \(a-b\le c\), because then the informed desk does not concentrate.

## 8. Asymmetric laws

If \(a+b\neq 1/2\), the affinity bound still makes the expected number of incorrect deployments finite: it is at most \(\sum_k\beta^k/2\). The same slope argument gives existence of the limit
\[
\lim_{T\to\infty}\frac{R_T}{n}=\frac{a-b}{2-a}\,\mathbb E[\text{incorrect deployments}].
\]
The expectation is an occupation quantity for the adaptive likelihood-ratio chain. No closed form was found. A search over denominators up to 400 found no simple rational for the \(45/20\) limit \(0.254297\). Numerical values are evidence only:

| Laws | deployments | expected incorrect deployments | predicted loss per unit |
|---|---:|---:|---:|
| \(45/20\) | 80 | 1.576643 | 0.254297 |
| \(35/20\) | 80 | 5.293886 | 0.481262 |

The \(45/20\) prediction matches the exact posterior loss at 120 windows, \(0.254297n\). The \(35/20\) count is still increasing at 80 deployments, so that row is an unfinished numerical estimate, not a limit.

## 9. Information value and policy regret

Three comparisons must stay separate.

1. Informed optimum against the optimal uninformed policy. This is the value of the assignment.
2. Informed optimum against the optimal uninformed policy under independent reassignment. This is the redraw premium. The optimal uninformed action is an equal split.
3. Informed optimum against the concentrating posterior learner under a persistent assignment. This is the regret of that learner.

At \(n=1\) the desk cannot split, so the concentrating learner is optimal and comparison 3 equals comparison 1. At \(n=2\) they separate. Exact gaps per unit of cash at \(40/10\):

| Horizon | Optimal uninformed | Concentrating learner | Equal split |
|---|---:|---:|---:|
| 12 | 0.139844 | 0.226777 | 0.600168 |
| 24 | 0.148384 | 0.253937 | 1.247965 |
| 40 | 0.149798 | 0.259678 | 2.116469 |

The optimal gap is still rising slowly at 40 windows. Its infinite limit is not identified here. It is already far below \(25/96\).

Equal split is feasible under persistence, and its loss grows with the horizon. The redraw premium therefore bounds the optimal persistent loss. It does not bound every learner. At two windows the concentrating learner loses \(0.150n\), while the redraw optimum loses \(0.110n\).

Figure 2 should label the redraw curve as the optimal reassigned desk and the persistent curve as the concentrating learner. The conclusion should say that the long-run average value of the assignment is positive under independent reassignment and zero under a persistent assignment that the desk can learn. It should not say that every horizon has a fixed total loss.

## 10. What Version 5.6 should contain

Include:

- the affinity proof of Proposition 3, with the observation-timing assumption stated;
- the posterior learner, and the \(45/20\) correction if any asymmetric number is shown;
- the limit \(25/96\) as the regret of the concentrating \(40/10\) learner;
- the symmetric formula \(1/[8(a-b)(2-a)]\), with the hypotheses \(a+b=1/2\) and \(a-b>c\);
- the distinction between information value and the regret of this learner;
- corrected labels on the two long-run curves.

Leave out, until they are proved:

- a closed form for asymmetric laws;
- a closed form for the optimal persistent information value at \(n>1\);
- any claim that \(25/96\) is the value of knowing the assignment when the desk can split.

The priority check against the assemble-to-order texts remains open. Version 5.5 remains the frozen manuscript baseline.

## 11. Reproduction

```bash
pnpm research:two-clock:limit
pnpm research:two-clock:limit:smoke
pnpm exec tsx --test research/scripts/two-clock-learning-limit.test.ts
```

Machine-readable results: `research/results/two-clock/learning-limit.json`.

## 12. Stop

This checkpoint stops for independent review. It does not revise Version 5.5, change production routing, or open the evaluation seeds.
