# Many-window information and reusable capital

Technical note for independent review. Private research manuscript. Not a public performance claim.

This note extends Proposition 2 of *Two Clocks, One Float* from two funding windows to a finite horizon. It does not reopen the identification programme, does not change Version 3, and does not estimate PAGA capital savings.

Reproduction:

```bash
pnpm research:theory
pnpm exec tsx --test research/scripts/many-window.test.ts
```

Machine-readable output: `research/results/theory/verification.json`.

## 1. Question

Under what conditions can superior information about settlement paths substitute for working capital in a payment network with reusable capital and customer deadlines?

The theoretical object is the difference between two optimal values on the same physical system. It is not the observed gap between two heuristic learners.

## 2. Model and notation

Time is a finite sequence of funding windows \(t=1,\ldots,T\). At the start of window \(t\), \(d_t\) unit invoices arrive. Each invoice must be accepted and funded immediately or refused. A refused invoice does not return.

Opening capital is an integer \(K\ge 0\). Liquid capital may fund invoices or remain idle and carry forward. A funded unit is locked until recovery. Recovered capital becomes liquid at the start of a later window.

A shared bank allowance \(B\) and a customer-exposure limit \(H\) are nonnegative integers or \(+\infty\). In the restricted model of Proposition 2 both constraints act as a single acceptance cap \(M=\min(B,H)\) with no reset. Section 8 separates them.

Two information structures are compared on the same physical law.

- Bank information observes only the bank mixture of recovery times.
- Path information observes a signal that identifies the early-recovery path when such a path exists.

In the clean many-window model each funded unit returns at the start of the next window with probability \(q\), and otherwise returns two windows later. Path information that always selects a one-window recovery path is represented by \(q=1\). Bank information that cannot distinguish the paths is represented by a mixture \(q\in(0,1)\). The two-window model of Proposition 2 is the special case \(T=2\), in which a two-window lag never returns inside the horizon.

The objective is the expected number of funded invoices. Under the sufficient-slack assumption of Section 3, every funded invoice pays on time, so this objective coincides with on-time settlement.

Let \(\Pi(K,\mathcal F)\) be the feasible policies under information \(\mathcal F\), including policies that leave capital idle. Define

\[
V(K,\mathcal F)=\sup_{\pi\in\Pi(K,\mathcal F)}\mathbb E^\pi\Bigl[\sum_{t=1}^T X_t\Bigr],
\]

where \(X_t\) is the number of invoices funded in window \(t\). The **information premium** is

\[
\Delta(K)=V(K,P)-V(K,B).
\]

A heuristic gap \(W(K,P,\pi_P)-W(K,B,\pi_B)\) is a different quantity. It confounds information with policy quality.

For a target \(y\), the minimum capital under information \(\mathcal F\) is

\[
K^*(y,\mathcal F)=\min\{k\in\mathbb N:V(k,\mathcal F)\ge y\},
\]

and \(+\infty\) if the set is empty. The **capital equivalent of information** at an attainable path-informed target is \(K^*(y,B)-K^*(y,P)\). Integer capital is retained. A tolerance \(y-\varepsilon\) defines a different discrete frontier. Adding \(\varepsilon\) does not make the frontier continuous.

## 3. Assumptions for the clean result

The theorems below use the following restrictions.

A1. Finite horizon \(T\ge 2\).
A2. Unit invoices and deterministic demand \(d_t\).
A3. Immediate accept-or-refuse funding.
A4. Sufficient deadline slack: every funded invoice pays on time.
A5. Recovery lag in \(\{1,2\}\), independent across funded units, with known law under the maintained information structure.
A6. Idle capital carries forward.
A7. Bank allowance and exposure collapse to one non-resetting acceptance cap \(M\), or \(M=+\infty\).
A8. Path information weakly raises the probability of lag-1 recovery and does not change the physical constraints.

Section 8 records which of these restrictions are necessary for the stated conclusions.

## 4. Dynamic programme

At the start of a window the state is

\[
(t,L,P_1,P_2,M^{\mathrm{left}}),
\]

where \(L\) is liquid capital, \(P_1\) is the number of units returning at the next window, \(P_2\) is the number returning two windows later, and \(M^{\mathrm{left}}\) is remaining acceptance capacity. The feasible action set is

\[
x\in\{0,1,\ldots,\min(d_t,L,M^{\mathrm{left}})\}.
\]

After funding \(x\), recoveries \((S_1,S_2)\) follow the maintained lag law, idle capital \(L-x\) carries forward, and the next state is determined by the pipeline recursion. The Bellman equation is

\[
W_t(L,P_1,P_2,M^{\mathrm{left}})=\max_x\Bigl\{x+\mathbb E\bigl[W_{t+1}(L',P_1',P_2',M^{\mathrm{left}}-x)\bigr]\Bigr\},
\]

with \(W_{T+1}=0\). The shadow value of liquid capital is the forward difference

\[
\lambda_t=W_t(L+1,P_1,P_2,M^{\mathrm{left}})-W_t(L,P_1,P_2,M^{\mathrm{left}}).
\]

Capital has value only when \(\lambda_t>0\). That fails when remaining demand is zero, when \(M^{\mathrm{left}}=0\), or when liquid capital already covers every remaining feasible acceptance.

## 5. Established results

### Proposition A. Information refinement

If path information can reconstruct bank information at no cost, and the feasible set is otherwise identical, then \(V(K,P)\ge V(K,B)\). Both values are nondecreasing in \(K\).

*Proof.* The argument of Proposition 1 in Version 3 applies unchanged. A path-informed desk can ignore the extra signal and run any bank-informed policy. Extra capital can be left idle. \(\square\)

This orders optimal values. It does not order two learners.

### Proposition B. Two-window recovery

For \(T=2\), \(d_1=d_2=n\), and lag-1 recovery probability \(q\), the exact solver returns

\[
V= \mathbb E\bigl[\min\{m+n,M,K+S_m\}\bigr],\qquad m=\min(n,K,M),
\]

where \(S_m\sim\mathrm{Binomial}(m,q)\). This is equation (6) of Version 3. On the enumerated grid \(n\le 6\), the solver matches the formula at every checked point.

*Proof.* For \(T=2\), a lag-2 recovery never returns inside the horizon, so the second-window liquid capital is \(K-j+S_j\) after \(j\) first-window acceptances. The remainder of the Version 3 coupling proof applies: the total is nondecreasing in the number of early returns, and appending one first-window trial cannot reduce the minimum that defines the total. \(\square\)

Table 1 of Version 3 is reproduced exactly. At \(n=4\), \(M=8\), \(K=4\), bank value is 6, path value is 8, and the premium is 2. Seven bank-informed units yield 7.9375. The exact capital equivalent of target 8 is 8.

### Proposition C. Greedy funding under the clean assumptions

Under A1–A6 and unlimited acceptance capacity, there exists an optimal policy that funds

\[
x_t=\min(d_t,L_t)
\]

in every window. The same funding rule remains optimal for \(T=2\) when \(M\) is finite, by Proposition B. For \(T>2\) and finite \(M\), greedy funding was optimal on every enumerated verification instance; a complete finite-capacity proof is not claimed.

*Proof.* Under lag support \(\{1,2\}\) the state reduces to \((t,L,P_1,M^{\mathrm{left}})\): every unit still outstanding after the current recoveries returns at the following window. Write \(\widehat G_r(L,P_1,M)\) for the greedy value with \(r\) windows left, and \(G_r\) for the optimal value.

The proof is a joint induction. The invariant is

\[
0\le \widehat G_r(L,P_1,M)-\widehat G_r(L-1,P_1+1,M)\le 1.
\]

The left inequality says that holding a unit liquid now is weakly better than receiving that same unit one window later. The right inequality says that the advantage is at most one payment. Both bounds hold for \(r=1\), because a one-window value depends only on liquid capital and changes by \(0\) or \(1\) when liquid capital rises by one. Greedy funding is optimal for \(r=1\).

Assume that greedy funding is optimal for \(r-1\) windows, so \(\widehat G_{r-1}=G_{r-1}\), and that the invariant holds for \(\widehat G_{r-1}\). Compare the two greedy systems \(W=(L,P_1,M)\) and \(F=(L-1,P_1+1,M)\) over \(r\) windows. Let \(g_W=\min(d,L,M)\) and \(g_F=\min(d,L-1,M)\).

If \(g_W=g_F\), both systems fund the same number of units. The extra liquid unit in \(W\) remains idle, while the extra pipeline unit in \(F\) returns at the next window, so the successor states coincide. The greedy-value difference is \(0\).

If \(g_W=g_F+1\), then necessarily \(g_W=L\) and \(g_F=L-1\). System \(W\) funds one extra unit \(U\) and therefore earns one extra current payment. Couple the recoveries of the other funded units.

- If \(U\) returns next window, the successor states coincide and the greedy-value difference equals \(1\).
- If \(U\) returns two windows later, the successor of \(W\) is exactly \((L'-1,P_1'+1,M')\) relative to the successor of \(F\). The induction hypothesis bounds the future greedy difference by a number in \([-1,0]\). Combined with the extra current payment, the total difference lies in \([0,1]\).

This proves the invariant for \(\widehat G_r\).

Now compare funding \(x\) and \(x+1\) in an \(r\)-window problem, with \(x\) strictly below the greedy amount. Couple the recoveries of the first \(x\) units. If the extra unit returns next window, funding it yields one extra current payment and the same successor state. If it returns two windows later, funding it yields one extra current payment and a successor of the form \((L'-1,P_1'+1,M')\), while withholding it yields successor \((L',P_1',M')\). The right-hand invariant for \(\widehat G_{r-1}=G_{r-1}\) says that the optimal continuation loss is at most one, so funding the extra unit is weakly better. Therefore greedy funding is optimal for \(r\) windows, \(G_r=\widehat G_r\), and the invariant holds for the optimal value. \(\square\)

Greedy funding is weakly optimal, not uniquely optimal. With lag 2 and equal rewards, funding a unit now or one window later can yield the same total. The exact solver found no violation of greedy optimality on the verification grid. Those checks support the proof; they do not replace it.

The argument uses equal unit rewards, deterministic demand, unlimited \(M\), and lag support \(\{1,2\}\). It does not cover a path that misses the customer deadline. When \(M\) is finite, funding a unit now consumes an acceptance that cannot be recovered, and the one-unit exchange must track remaining capacity as well as the pipeline. That extension is left open.

### Proposition D. Constant demand and the intermediate-capital peak

Assume A1–A8, constant demand \(d_t=n\), \(M\ge Tn\), path recovery \(q_P=1\), and bank recovery \(q_B<1\) with positive lag-2 probability.

1. For \(0\le K\le n\), units do not compete for demand or capacity. The premium is linear:
   \[
   \Delta(K)=K\bigl(T-v(q_B)\bigr),
   \]
   where \(v(q_B)\) is the expected number of deployments of one bank-informed unit over \(T\) windows. Hence \(\Delta\) is strictly increasing on \(\{0,\ldots,n\}\).
2. For \(K\ge n\), path information funds every invoice, so \(V(K,P)=Tn\). Bank value is nondecreasing in \(K\), so \(\Delta(K)=Tn-V(K,B)\) is nonincreasing on \(\{n,n+1,\ldots\}\).
3. Therefore \(\Delta\) peaks at \(K=n\).
4. Path information attains \(Tn\) with \(K=n\). Bank information attains \(Tn\) with \(K=2n\), by staggering two cohorts of \(n\) units under lag-2 recovery. If lag 2 has positive probability, exact attainment of \(Tn\) can require the full \(2n\) units, because a slow-recovery path of positive probability leaves a residual shortfall at every smaller capital. The exact capital equivalent of the path-informed maximum is then \(n\).

*Proof.* Under \(K\le n\le d_t\) and \(M\ge Tn\), greedy funding deploys every liquid unit in every window, and liquid capital never exceeds \(K\). Distinct units therefore evolve independently, which gives linearity. Path information with \(q=1\) redeploys each unit in every window, so \(V(K,P)=TK\) for \(K\le n\) and \(V(K,P)=Tn\) for \(K\ge n\). The remaining claims follow from Proposition A and the staggering construction. \(\square\)

This is the many-window extension of the two-window statement that the information premium peaks at intermediate float. The peak location is the window demand \(n\), not a generic interior point of the capital range.

### Proposition E. Vanishing premium

Under A1–A8, \(\Delta(K)=0\) in each of the following cases.

1. \(K=0\).
2. \(M=0\).
3. \(K\) is large enough that both information structures fund every invoice. Under constant demand, lag-2 bank recovery and \(M\ge Tn\), this occurs at \(K\ge 2n\).
4. \(M\) is small enough that both structures attain \(M\). Extra early recovery cannot raise a total already capped by acceptances.

These are sufficient conditions, not a complete characterisation.

### Proposition F. Recovery-first under sufficient slack

Assume A4: every eligible path pays the customer on time. Then choosing a lag-1 path rather than a lag-2 path weakly raises \(V\). The ranking is implied by first-order stochastic dominance of the lag distribution, not by minimum expected lag alone. A shorter mean lag that still misses the next useful funding window has no continuation value.

*Proof.* Under A4 the immediate reward is identical. A lag-1 return weakly enlarges the next liquid balance relative to a lag-2 return. Proposition A style coupling, or Proposition C with a higher lag-1 probability, gives the claim. \(\square\)

Minimum expected recovery duration is not the right criterion when the objective is on-time settlement. Maximum probability of recovery before the next useful funding window is the relevant one-step comparison. Expected continuation value is the multi-window criterion, and it is the shadow value \(\lambda_{t+1}\) of the returned unit.

## 6. Capital equivalence

Under the hypotheses of Proposition D, the path-informed maximum \(y=Tn\) requires \(K^*(y,P)=n\) and \(K^*(y,B)=2n\). The capital equivalent of information is \(n\).

For an approximate target the required bank capital can be smaller. In the two-window Table 1 example, target 7.9375 is attained at bank capital 7, while the exact target 8 requires 8. The frontier remains a step function of integer capital. Plateaus occur whenever an extra unit does not raise \(V\), which happens once the path-informed system is saturated and, for the bank-informed system, once residual slow-recovery probability no longer changes the attainable total.

If \(y>V(K_{\max},\mathcal F)\) for every feasible capital, the target is unattainable and \(K^*=+\infty\). Information can still raise the attainable set: a path-informed desk may reach a target that no bank-informed capital can reach when \(M\) or the horizon cuts off late recovery.

## 7. Counterexamples and boundary cases

### 7.1 Unimodality fails under non-constant demand

Take \(T=4\), demand \((3,3,1,1)\), \(M=+\infty\), bank \(q=1/2\), path \(q=1\). Exact values:

| \(K\) | Bank | Path | Premium |
|---|---|---|---|
| 0 | 0 | 0 | 0 |
| 1 | 2.875 | 4 | 1.125 |
| 2 | 4.9375 | 6 | 1.0625 |
| 3 | 6.484375 | 8 | 1.515625 |
| 4 | 7.375 | 8 | 0.625 |
| 5 | 7.875 | 8 | 0.125 |
| 6 | 8 | 8 | 0 |

The premium falls from \(K=1\) to \(K=2\) and then rises at \(K=3\). The two-window intermediate-capital peak does not extend to arbitrary demand sequences. Constant demand is a necessary restriction for Proposition D, not a cosmetic one.

The same demand with \(M=8\) produces the same premium path. The failure is caused by the demand shape.

### 7.2 Recovery-first is not optimal when clocks oppose

Suppose one invoice, one capital unit, and two paths. Path F returns capital inside the reuse window and pays the customer after the deadline. Path R pays the customer on time and returns capital later. Recovery-first selects F and earns on-time value 0. Deadline-first selects R and earns on-time value 1. Recovery-first is optimal only when the fast-recovery path also meets the customer deadline, or when a missed deadline is excluded from the feasible set.

This is the two-clock conflict already present in Version 3. Many windows do not remove it.

### 7.3 Early recovery is immaterial when a constraint other than capital binds

If remaining demand is zero, a returned unit has shadow value 0. If \(M^{\mathrm{left}}=0\), the same is true. If exposure remains locked until recovery, exposure and capital move together. If exposure releases when the customer is paid, while capital remains locked, the two constraints separate. In the instance \(T=3\), \(d_t=1\), \(K=1\), lag-2 recovery and \(H=1\), locking exposure until recovery permits one acceptance; releasing exposure on payment permits two. Information about recovery cannot relax a still-binding exposure count.

### 7.4 Correlated recovery

At \(n=4\), \(K=4\), \(M=8\), independent Bernoulli recovery and a common shock with the same marginal \(q=1/2\) both give expected value 6, because the two-window payoff \(4+S\) is linear in the number of returns. At \(K=5\) the cap binds: independent recovery gives 6.9375, while the common shock gives 6.5. Independence is therefore not innocuous once the payoff is nonlinear in recovered capital.

### 7.5 Stochastic demand

Let first-window demand be 4, second-window demand be 2 or 6 with equal probability, \(K=4\), \(M=8\). Bank value is 5.8125 and path value is 7. The coupling that ranks a higher early-return probability still applies, but the premium is no longer the deterministic formula. A general stochastic-demand theorem is not claimed.

### 7.6 Heuristic gap versus information premium

At the Table 1 point, the theoretical premium is \(8-6=2\). A path-side heuristic that ignores the path signal and funds as if \(q=1/2\) also earns 6. The heuristic gap against the path optimum is 2, while the observed gap against the bank optimum is 0. An empirical comparison of two learners can hide the entire information premium.

## 8. Necessary and relaxable assumptions

Necessary for Proposition D:

- Constant demand, or another structure that restores unit independence for \(K\le n\). Section 7.1 is the counterexample.
- Path recovery that is strictly faster in the lag-1 sense. A pure mean-lag improvement is not enough.
- Sufficient deadline slack, otherwise recovery-first can reduce on-time value.
- A horizon in which recovered capital can meet later demand.

Relaxable without destroying the comparison of optimal values:

- \(T=2\). Propositions A, C, E and F are stated for general \(T\).
- Unlimited \(M\). Binding \(M\) changes the peak location and can drive the premium to zero, but the refinement inequality remains.
- Lag support \(\{1,2\}\). Longer lags preserve the dynamic programme; they change the capital required to saturate demand.
- Exposure locked until recovery. Releasing exposure on payment changes the feasible set and must be modelled separately.

Not covered by the theorems:

- Endogenous recovery delay that depends on congestion.
- Learning from censored outcomes.
- Heuristic ranking rules.
- Continuous cash.

## 9. Exact numerical verification

The solver is finite-horizon dynamic programming. It enumerates funding actions and lag outcomes. It reproduced Proposition 2 on 1,830 two-window instances with \(n\le 6\). It found no greedy-optimality failure on 720 clean many-window instances with \(T\le 5\), and none on a further 2,100 instances with lost recovery mass. Those checks support Proposition C. They do not replace the proof.

Complexity is \(O(T K^3 M_{\mathrm{state}} n^3)\) in the lag-1/lag-2 implementation, because each state stores liquid capital and two pipeline counts, each action ranges up to \(n\), and each action sums a trinomial recovery table. The verification tables use \(T\le 5\), \(n\le 4\) and \(K\le 9\). Beyond about \(T=8\), \(n=8\) and \(K=16\), repeated exact sweeps become impractical. A later capital sweep should use Proposition C when its hypotheses hold, and should not treat the exact solver as a production engine.

The solver is research-only. It does not call the empirical simulator and does not open evaluation seeds.

## 10. Relationship to Proposition 2

Proposition 2 is the \(T=2\) case of the present model after lag-2 recoveries are treated as lost. The formula, the optimality of funding \(\min(n,K,M)\) in the first window, the peak at \(K=n\) when \(M\ge 2n\), and the vanishing of the premium at \(K\ge 2n\) are recovered.

The many-window result adds three statements that Proposition 2 does not contain.

1. Under constant demand the premium still peaks at window demand \(n\), and the exact capital equivalent of the path-informed maximum remains \(n\).
2. With unlimited acceptance capacity, greedy funding remains optimal when recovered capital can return after two windows and be reused again.
3. The peak statement is false for some non-constant demand sequences.

The general theorem that information has greatest value at intermediate capital for every many-window demand path is therefore false. The strongest correct replacement is Proposition D.

## 11. Relationship to the identification checkpoint

The identification checkpoint remains the empirical record. Version 3 is unchanged at `b0a7d0497883acf46fd9b09bfa2203e12ecef3ed`. The checkpoint branch is `research/identification-checkpoint` at `edc238f1ea6a6965c8bd0ae894089830cd5ec2c0`.

The checkpoint separated information, learning, allocation and endogenous observation. The present note uses that distinction. The 80.88 figure is a decision-random interaction, not a throughput headline, and it is not used here. The theoretical premium is an optimal-value difference. The checkpoint comparison of path learners, bank learners and oracles is a heuristic comparison. A learner can lose to a weaker information structure if its allocation rule is worse, which is exactly the gap in Section 7.6.

No new empirical calibration is reported.

## 12. Originality

The closest existing results do not subsume Proposition D.

- Gong, Goyal, Iyengar, Simchi-Levi, Udwani and Wang, *Management Science* 68(7):4772–4785, 2022, DOI [10.1287/mnsc.2021.4134](https://doi.org/10.1287/mnsc.2021.4134), study online assortment with reusable resources and a myopic \(1/2\)-competitive guarantee. Usage distributions are known. The paper does not compare bank-level and path-level recovery information, and it does not compute a capital equivalent of information.
- Goyal, Iyengar and Udwani, *Operations Research* 73(4):1897–1915, 2025, DOI [10.1287/opre.2021.0695](https://doi.org/10.1287/opre.2021.0695), give a \(1-1/e\) guarantee for known usage laws and large capacity. The benchmark is clairvoyant demand, not a coarser recovery signal.
- Baek and Ma, *Operations Research* 70(4):2226–2236, 2022, DOI [10.1287/opre.2022.2282](https://doi.org/10.1287/opre.2022.2282), give approximation ratios for network revenue management with reusable resources. The information structure is the usual online arrival sequence.
- Chen, Levi and Shi, *Production and Operations Management* 26(5):836–859, 2017, DOI [10.1111/poms.12672](https://doi.org/10.1111/poms.12672), study admission control for reusable capacity with advanced reservations. Recovery information is not the scarce object.
- Levi, Janakiraman and Nagarajan, *Mathematics of Operations Research* 33(2):351–374, 2008, DOI [10.1287/moor.1070.0285](https://doi.org/10.1287/moor.1070.0285), give a 2-approximation for lost-sales inventory. Inventory is replenished by order, not by settlement recovery.
- Cachon and Fisher, *Management Science* 46(8):1032–1048, 2000, DOI [10.1287/mnsc.46.8.1032.12029](https://doi.org/10.1287/mnsc.46.8.1032.12029), measure the value of shared demand information. The shared object is demand, not path-level capital recovery.
- Afonso and Shin, *Journal of Money, Credit and Banking* 43(s2):589–619, 2011, DOI [10.1111/j.1538-4616.2011.00454.x](https://doi.org/10.1111/j.1538-4616.2011.00454.x), model precautionary liquidity in a payment system. Buckle and Campbell, Bank of England Working Paper 209, 2003, model RTGS delay and throughput rules. Both treat liquidity recycling. Neither compares path-level and bank-level recovery information under customer deadlines.
- Blackwell, *Annals of Mathematical Statistics* 24(2):265–272, 1953, DOI [10.1214/aoms/1177729032](https://doi.org/10.1214/aoms/1177729032), and Howard, *IEEE Transactions on Systems Science and Cybernetics* 2(1):22–26, 1966, DOI [10.1109/TSSC.1966.300074](https://doi.org/10.1109/TSSC.1966.300074), supply the general language of experiment comparison and value of information. Proposition A is an application of that language.
- Pike-Burke, Agrawal, Szepesvári and Grünewälder, ICML 2018, PMLR 80:4105–4113, study delayed aggregated feedback. Zhalechian, Keyvanshokooh, Shi and Van Oyen, *Operations Research* 70(4):2138–2161, 2022, DOI [10.1287/opre.2022.2294](https://doi.org/10.1287/opre.2022.2294), study online allocation with delayed learning. Those papers concern learning from incomplete feedback. The present note takes the recovery law as known under each information structure and studies the value of the finer law.

What is new is the combination, not the separate ingredients: a finite-horizon payment desk with reusable working capital, customer accept-or-refuse decisions, bank-level versus path-level recovery information, an information premium defined on optimal values, and a capital equivalent of that premium. Proposition D is a specialised extension of Proposition 2. It is not a claim that reusable-resource theory was previously empty.

## 13. Recommendations for a later capital and exposure sweep

Do not run that sweep in this milestone. When it is authorised:

1. Sweep \(K\) at fixed demand, separately for abundant and binding \(M\), and separately for exposure that releases on payment.
2. Keep bank-informed and path-informed optima distinct from learner heuristics.
3. Use development seeds only. Keep evaluation seeds 7000–7099 closed.
4. Report plateaus and unattainable targets rather than interpolating a continuous capital-equivalent curve.
5. Include at least one non-constant demand path, because Section 7.1 shows that the constant-demand peak need not survive.
6. Do not treat 80.88, or any other heuristic interaction, as the information premium.

## 14. Labelled conjectures

C1. Under stochastic demand with the same support in every window, and with the other hypotheses of Proposition D, the premium still peaks near mean window demand. Not proved.

C2. If recovery lags may exceed 2, the constant-demand premium still peaks at \(K=n\) when path information yields lag 1 and bank information has a heavier lag law. The saturation capital is then larger than \(2n\). Not proved.

C3. Greedy funding remains optimal when demand is stochastic and realised at the start of the window, provided unused invoices are lost and rewards are equal. Not proved.

C4. Greedy funding remains optimal for \(T>2\) when \(M\) is finite. The verification grid found no counterexample. Not proved.

## 15. Stop

This milestone stops for independent review. No merge, no deployment, no production change, and no public performance claim.
