# Two clocks: consolidation before Version 5.7

Private research record. Not a manuscript and not a public performance claim.

Branch: `research/two-clock-learning-limit`.
Previously committed: learning-limit checkpoint `e8a5b7ac59670a5a1de2b15944d730fc2d2be52e`; two-unit checkpoint `f980fcfbacd0433dfd8df3faa69a3718b481f650`. Neither of those commits had been pushed when this consolidation began.
Frozen manuscript baseline: Version 5.6. The manuscript and the Version 5.6 pack were not edited. Evaluation seeds 7000–7099 stayed closed.

The reviewer note and the reviewer checker were treated as claims to test. The checker was run only as a cross-check. The calculations below use a separate implementation.

## 1. Source hashes

| File | SHA-256 |
|---|---|
| `Two_Clocks_One_Float_v5_6.pdf` and the duplicate `(1).pdf` | `03f019bfca07b35b7c91c047328ba3e99ca56f4a8720bc0bd973f5c319d181e7` |
| Packed PDF | same digest |
| `PAGA_Reviewer_Pack_v5_6.zip` | `8a960ec727d57a2b3ea58d4a9c52aaa521064bdb300e0548f12d9bb73b933979` |
| Packed `two_clocks.tex` | `ecd6908bac552cb86589bef1dd7c247abca334ab7a777e3b7f2abf016ac0181e` |
| `PAGA_v56_history_check.py` | `93a43c05edc0732797a9fbb4e46d02ab899b259b66515aee6a1a95b6db105713` |
| `PAGA_v56_integration_review.md` | `0b3a84740fb5d674d2fee995d1f6ad2df15f4828c6318677cbffcedb59c649a7` |

The two supplied PDFs are identical. `shasum -a 256 -c SHA256SUMS.txt` passed for every packed file. `python3 replication/audit.py` printed PASS and matched eleven tables. That audit checks \(40/10\) symmetry only. The reviewer checker also printed PASS after the counterexample and the two \(40/10\) thresholds had already been recomputed here.

## 2. Information structure used for Theorem 3

Each event is a two-window batch of even size \(n\), with both resources reset, as in Theorem 1. Path shocks are independent given the assignment, and fresh across events. Between events the hidden assignment switches with probability \(\lambda\). Switching is independent of the release shocks. The process starts from the symmetric prior.

A desk with history \(h\) has seen one paired outcome from one designated physical path in each of the last \(h\) events, and nothing earlier. The audit observes physical path 1 every event. That observation rule is fixed in advance. It does not depend on earlier evidence, so the identity of the observed path carries no extra information. The manuscript phrase “a used path” is weaker: if the used path is chosen from earlier evidence, the path label itself can inform the posterior.

The current decision uses the posterior after those \(h\) observations and the intervening switches. The premium \(\Pi_h(\lambda)\) is the optimal expected second-window funding of this desk, minus that of a desk with no history, on the current event.

Section 4 of the manuscript keeps resources across windows. Section 6 resets them. The history premium does not solve the persistent recycling problem with switching.

This note prices possession of a specified observation stream. It does not price the cost of acquiring that stream by routing invoices.

## 3. Corrected history theorem

Assume \(0\le b<a\le 1/2\), \(d=a-b\), and the independent-shock complementarity \(c=2(1/2-a)(1/2-b)\). Write \(P_h\) for the current posterior that path 1 is A.

**Theorem.** Under the information structure of Section 2:

(a) \(\Pi_h(\lambda)=\frac n2\,\mathbb E[(d|2P_h-1|-c)^+]\). The premium is zero at \(h=0\) and nondecreasing in \(h\).

(b) For every \(h\), and for any information about past events, \(\Pi\le\frac n2(|1-2\lambda|d-c)^+\). In particular the premium is zero whenever \(|1-2\lambda|\le c/d\). This dead zone is sufficient. At \(40/10\) it is the interval \([11/30,19/30]\). It is not the exact one-path boundary.

(c) If \(a+b=1/2\) and the observation is one fixed path, then \(\Pi_h(\lambda)=\Pi_h(1-\lambda)\). The same equality holds for every scanned law at \(h\le 1\). It fails for general laws once \(h\ge 2\). The unrestricted statement in Version 5.6 is false.

(d) For \(0<\lambda<1\), let \(\Lambda=\bigl|\log\frac{1-\lambda}{\lambda}\bigr|\) and \(\Pi_\infty=\lim_h\Pi_h\). Then \(0\le\Pi_\infty-\Pi_h\le\frac{nd}{4}\Lambda|1-2\lambda|^h\). This is an upper bound on the contribution of older history. It is not an exact decay rate.

(e) For \(\lambda\in\{0,1\}\), \(\Pi_\infty=\frac n2(d-c)^+\) and \(\Pi_\infty-\Pi_h\le\frac{nd}{2}\beta^h\), with the usual convention that a zero-likelihood outcome is handled as certainty rather than as an infinite log-odds.

### Proof of (a)

At belief \(p\), Theorem 1 gives second-window value \(n\bigl[(a+b)/2+\frac12\max\{c,d|2p-1|\}\bigr]\). The no-history desk has \(p=1/2\) and earns the split value \(n(a+b+c)/2\), which does not depend on \(p\). Subtracting yields the displayed premium. The integrand is convex in \(p\) and zero at \(1/2\). A longer fixed-path record is a refinement of a shorter one, so the distribution of \(P_h\) is a mean-preserving spread of the distribution of \(P_{h-1}\). The expectation cannot fall.

The argument uses the reset event and the same coupling \(c\) under both assignments. It does not use symmetry of the laws.

### Proof of (b)

Whatever is known about the previous event, the current probability that path 1 is A is \(\lambda+(1-2\lambda)q\) for some \(q\in[0,1]\). Hence \(|2p-1|\le|1-2\lambda|\), and the integrand is at most \((|1-2\lambda|d-c)^+\). If \(|1-2\lambda|\le c/d\), every belief lies in the split region and the premium is zero.

### Proof of (c), and the counterexample

Suppose \(a+b=1/2\). Then \(2a=1-2b\). Reverse the hidden labels at alternate dates and keep the current label fixed. The switch probability becomes \(1-\lambda\). On the relabelled dates, exchange concordance and discordance. The observation law is unchanged, the map on records is a bijection, and the current payoff \(d|2p-1|\) is unchanged. Therefore the premium is symmetric.

The same equality need not hold when \(a+b\neq 1/2\). After one switch, the next concordance probability depends on \(\lambda\), and the concordance and discordance likelihoods are not exchanged by a label swap.

Independent reconstruction at \(a=9/20\), \(b=1/5\), \(c=3/100\), \(d=1/4\), \(h=2\), path 1:

| Switch probability | CC | CD | DC | DD | Premium |
|---|---:|---:|---:|---:|---:|
| \(1/10\) | \(1773/80000\) | \(527/80000\) | \(127/80000\) | \(1053/80000\) | \(87/2000=0.0435\) |
| \(9/10\) | \(0\) | \(1527/80000\) | \(1407/80000\) | \(53/80000\) | \(2987/80000=0.0373375\) |

The contributions are the history probabilities times the current payoffs, scaled by \(80000\). The two premiums differ, so Version 5.6 Theorem 3(c) is false under the manuscript’s general assumptions.

The condition \(a+b=1/2\) is sufficient for one fixed path. It is not claimed to be necessary. At \(h=0\) the premium is zero. At \(h=1\), one pre-switch observation has outcome probabilities independent of \(\lambda\), and replacing \(\lambda\) by \(1-\lambda\) sends each posterior \(p\) to \(1-p\), which leaves \(|2p-1|\) unchanged. That identity was checked at \(45/20\) for several switch probabilities. The failure appears at \(h=2\) and remains at \(h=3\) and \(h=4\):

| \(h\) | \(\Pi_h(1/10)\) | \(\Pi_h(9/10)\) |
|---:|---|---|
| 2 | \(87/2000\) | \(2987/80000\) |
| 3 | \(71329/1600000\) | \(70523/1600000\) |
| 4 | \(1835679/40000000\) | \(7140499/160000000\) |

Two conditionally independent path observations were symmetric at \(45/20\) for every scanned \(\lambda\) through \(h=3\). That scan is not a proof, and it is not stated as a theorem. A shared bank shock is one observation, not two independent path observations.

At \(40/10\), \(a+b=1/2\), so the Table 4 and Figure 4 experiments remain inside the sufficient condition. The audit’s \(40/10\) symmetry check does not establish the general claim.

### Proof of (d)

Work in log-odds. An observation on a fixed path adds the same log-likelihood ratio to every prior with a positive likelihood. A zero-likelihood outcome is certainty and is excluded from this comparison; part (e) treats the deterministic endpoints separately.

A switch maps \(p\) to \(p'=\lambda+(1-2\lambda)p\). The derivative of the new log-odds with respect to the old log-odds is
\[
(1-2\lambda)\frac{p(1-p)}{p'(1-p')}.
\]
The image \(p'\) is at least as close to \(1/2\) as \(p\), so the absolute value of that derivative is at most \(|1-2\lambda|\).

The finite-history desk enters the last \(h\) events from the symmetric prior, with log-odds \(0\). An unlimited-history desk enters those events from a prediction after a switch, so its log-odds lie in \([-\Lambda,\Lambda]\). The two desks then apply the same \(h\) observations and \(h\) switches. Their final log-odds differ by at most \(\Lambda|1-2\lambda|^h\). Beliefs move at most one quarter as fast as log-odds, and the premium integrand has slope at most \(nd\) in the belief. The displayed bound follows.

On exact \(40/10\) values the bound held through \(h=18\) at \(\lambda=0.10\). It is loose: at that horizon the exact premium has already settled to more digits than the bound certifies.

### Proof of (e)

If \(\lambda=0\), the assignment is persistent. After \(h\) observations the posterior error is at most \(\beta^h/2\), and an incorrect concentration costs at most \(nd\). As \(h\to\infty\) the desk identifies the assignment and earns the informed premium \(\frac n2(d-c)^+\).

If \(\lambda=1\), the assignment reverses after every event. The current label is the opposite of the previous label. Tracking that parity reduces the problem to the persistent case, with the same identification rate. The written Version 5.6 proof states only the no-switching argument.

At \(40/10\), one-event premiums are \(1/20\) at both \(\lambda=0\) and \(\lambda=1\), and zero at \(\lambda=1/2\).

## 4. Observation breadth

These thresholds are statements about exogenous information at \(40/10\), with conditionally independent path shocks, \(\lambda\in[0,1/2]\), and decision threshold \(p^*=19/30\).

From predicted belief \(p\), a record with likelihood ratio \(L\) produces
\[
q=\frac{Lp}{1-p+Lp},\qquad p'=\lambda+(1-2\lambda)q.
\]
The maximal map is increasing for \(\lambda<1/2\). Iterating it from \(1/2\) bounds every finite record and is attained by a string of strongest favourable observations. The limiting fixed point equals \(19/30\) when
\[
\lambda=\frac{q^*-p^*}{2q^*-1},\qquad q^*=\frac{Lp^*}{1-p^*+Lp^*}.
\]
At equality the limit reaches \(19/30\) and the strict premium is zero. Finite favourable iterates stay strictly below \(19/30\). Below the boundary some finite positive-probability record crosses it. The map is monotone, and the \(\lambda=0\) endpoint is immediate.

| Observation experiment | \(L\) | Lower switch boundary |
|---|---:|---|
| One fixed path each event | \(4\) | \(209/650\) |
| Both conditionally independent paths each event | \(16\) | \(209/586\) |
| Perfect knowledge of the previous assignment | \(\infty\) | \(11/30\) |

Reflect the cutoffs around \(1/2\) for these \(40/10\) experiments. At \(\lambda=8/25\), below the one-path boundary, the third favourable one-path observation crossed \(19/30\). At the boundary \(\lambda=209/650\), twenty maximal iterates remained strictly below \(19/30\).

At \(\lambda=1/3\), \(209/650<1/3<209/586\). One fixed path cannot create a positive premium: the maximal iterate approaches \((2+\sqrt{13})/9\approx 0.6228<19/30\), and the exact premium stayed zero through \(h=6\). One both-path event with likelihood ratio \(16\) reaches belief \(11/17>19/30\) and premium \(7/2500=0.0028\).

The same algebra gives a general \(40/10\) expression for any attainable maximum likelihood ratio \(L\), provided the strongest record has the same \(L\) under either assignment and the observations inside an event are conditionally independent given that assignment. Two paths that share one bank-wide shock do not supply \(L=16\).

**Corollary, for the manuscript.** At \(40/10\), with exogenous observations and \(\lambda=1/3\), one paired record from a fixed path is worthless for the current allocation at every history length, while one paired record from each of two conditionally independent paths can have positive value.

This corollary does not say that splitting invoices to obtain both records is optimal.

## 5. Information value and acquisition

The history theorem values a specified observation stream. Four acquisition questions remain separate.

- Exogenous access to one fixed path.
- Exogenous access to two conditionally independent paths.
- Observations acquired because the desk routed invoices to a path.
- The opportunity cost of splitting or probing.

The observation-breadth thresholds survive as statements about exogenous information. They are not a net gain from deliberate exploration.

The independent-type probe rule \(n>D/I\) prices a different model: the two path types are independent, an unused path stays unknown, and the probe has an opportunity cost. A shared hidden assignment makes either used path informative, so that probe cost is not the history premium.

Exclusive access to paired records and an incumbent’s temporary head start are also distinct. Exclusive access can be worth \(\Pi_\infty(\lambda)\) in every event against a desk that never sees paired outcomes. An entrant that later observes the same events faces only the head start \(\sum_{h\ge 0}(\Pi_\infty-\Pi_h)\).

## 6. Table 4, Figure 4 and the head starts

Finite-history entries in Table 4 are exact rationals. After rounding to four decimals they match the printed rows. Examples at \(40/10\):

| \(\lambda\) | \(h=1\) | \(h=2\) | \(h=4\) | \(h=8\) |
|---|---|---|---|---|
| \(0\) | \(1/20\) | \(157/2500\) | \(5309/62500\) | \(795561/7812500\) |
| \(1/20\) | \(41/1000\) | \(5047/100000\) | \(6021861/100000000\) | \(3160898697041/50000000000000\) |
| \(1/10\) | \(4/125\) | \(122/3125\) | \(33589/781250\) | \(169730471/3906250000\) |
| \(1/5\) | \(7/500\) | \(59/3125\) | \(7673/390625\) | \(4797232/244140625\) |
| \(3/10\) | \(0\) | \(29/12500\) | \(29/12500\) | \(29/12500\) |

Figure 4 uses the same finite recursion for \(h=1\) and \(h=4\). Spot checks at \(\lambda=0\), \(0.05\), \(0.10\), \(0.25\), \(0.30\) and \(0.50\) matched the printed six-decimal series.

Unlimited-history columns and head starts are not exact rationals. Version 5.6 computed them on a \(4001\)-point belief grid, after checking the grid against exact values through ten events. A check through ten events does not bound later discretisation error.

Independent grid refinement moved the \(\lambda=0.10\) unlimited estimate from \(0.04345850\) at \(501\) bins to \(0.04345824\) at \(4001\) bins. An independent float filter through \(18\) events gave \(0.04345823686\). Those figures support the printed \(0.0435\). They do not turn it into an exact value.

The forgetting bound certifies four decimals only when it is smaller than half a unit in the fourth decimal. At \(\lambda=0.30\), exact \(\Pi_{16}=29/12500\) and a tiny remaining bound certify unlimited \(0.0023\) and head start \(0.0046\). At \(\lambda=0\), the persistent recursion through \(60\) events plus the \(\beta^h\) tail places the head start in \([0.349999880,\ 0.350000800]\), so \(0.3500\) is justified.

At \(\lambda=0.05\), \(0.10\) and \(0.20\), the proved forgetting bound at the computable exact horizons does not certify four printed decimals. The printed unlimited premiums \(0.0634\), \(0.0435\) and \(0.0196\), and the printed head starts \(0.1121\), \(0.0610\) and \(0.0265\), match the independent numerical estimates:

| \(\lambda\) | Numerical unlimited premium | Numerical head start |
|---|---:|---:|
| \(0.05\) | \(0.063402163\) | \(0.112091622\) |
| \(0.10\) | \(0.043458237\) | \(0.060981127\) |
| \(0.20\) | \(0.019649503\) | \(0.026487018\) |

Those last three rows are empirical convergence evidence. The original printed numbers are preserved above for reconciliation.

## 7. Persistent-learning results

These results concern a persistent assignment, fresh path shocks, and paired evidence before the next decision. They are not switching-history premiums.

1. **Adaptive-history bound.** For the concentrating posterior learner, \(R_T\le(a-b)n/[2(1-\beta)]\). Assumptions: \(a-b>c\), \(\beta<1\), symmetric prior, observation of each used path before the next decision. Status: proved in `research/report/two-clock-learning-limit.md` by the affinity argument. The Version 5.6 independence sentence is false when \(a+b\neq 1/2\). Commercial reading: cumulative learning loss is bounded. Average loss per window vanishes. This is not a volume claim.

2. **Symmetric-family limit.** If \(a+b=1/2\) and \(a-b>c\), the concentrating learner has \(\lim R_T/n=1/[8(a-b)(2-a)]\). Status: proved for that learner. It is policy regret, not the optimal value of information once the desk can split.

3. **One-unit \(40/10\) limit.** At \(n=1\) the concentrating learner is optimal, and the limit is \(25/96\). Status: proved.

4. **Two-unit \(40/10\) limit.** The infinite unweighted optimum is \((9765-1925\sqrt{17})/12192\approx 0.149936160653379547\). Status: proved in `research/report/two-clock-two-unit.md` by Bellman verification on separate cash and exposure balances. Finite-horizon optimality of the same stationary rule is not proved for every horizon. The scans found no counterexample through the recorded horizons.

5. **Relative reduction.** \(1-\frac{9765-1925\sqrt{17}}{12192}\big/\frac{25}{96}\approx 0.424245\). The rounded \(42.42\%\) is a reduction in cumulative expected learning loss per unit of opening cash, relative to perpetual concentration, at this two-unit \(40/10\) desk. It is not a payment-volume improvement, a production estimate, or a result for arbitrary capacity.

The learning-limit and two-unit tests were re-run for this consolidation and passed.

## 8. Literature

This is a bounded check, not an originality finding.

- Zhao and Simchi-Levi (2006): the author PDF was inspected. The paper analyses assemble-to-order fill rates and stochastic sequential lead times. It does not price a hidden settlement assignment with identical marginal clocks.
- Zhang and Cheung, arXiv:2212.02855: the full text was inspected. The model allocates reusable resources when type laws are known or learned as arrival parameters. It does not contain the history premium or the two-unit Bellman solution.
- Li and Xu (2000): the abstract was accessed. The full theorem text was not.
- Xu (2002): the chapter remained unread.

No originality claim is drawn from unread texts. A theorem-level priority check against the unread assemble-to-order sources remains open.

## 9. Remaining blockers, ranked

1. Version 5.6 still states Theorem 3(c) without the fixed-path restriction or the condition \(a+b=1/2\).
2. Proposition 3 still uses the false independence sentence, and the audit still counts signed votes.
3. The manuscript still says the optimal persistent learner’s exact value is open, although the two-unit infinite unweighted solution is now verified.
4. Figure 2 still compares the redraw optimum with one persistent learner.
5. Unlimited-history and head-start figures are still described as exact values.
6. The observation rule is still written as “a used path”.
7. The abstract still describes the forgetting bound as an exact decay rate.
8. The assemble-to-order priority check remains open for the unread texts.
9. Finite-horizon optimality of the two-unit rule remains unproved. That gap does not block a draft that labels the infinite unweighted result correctly.

## 10. Reproduction

```bash
pnpm research:two-clock:v57
pnpm research:two-clock:v57:smoke
pnpm exec tsx --test research/scripts/two-clock-v57.test.ts
pnpm exec tsx --test research/scripts/two-clock-learning-limit.test.ts
pnpm exec tsx --test research/scripts/two-clock-two-unit.test.ts
```

Machine-readable results: `research/results/two-clock/v57.json`.

## 11. Stop

This checkpoint stops for Version 5.7 drafting. It does not revise Version 5.6, change production routing, or open the evaluation seeds.
