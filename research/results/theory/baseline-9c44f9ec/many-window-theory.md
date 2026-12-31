# Many-window information and reusable capital

Correction and extension pass after independent review. Private research manuscript. Not a public performance claim.

The frozen baseline is commit `354e12f6ba9853bb4f0a17001e5c454ceef633c0`. Baseline tables and the reviewed note are preserved in `research/results/theory/baseline-354e12f6/`. This revision does not reopen the identification programme, does not change Version 3, and does not estimate PAGA capital savings.

Reproduction:

```bash
pnpm research:theory
pnpm exec tsx --test research/scripts/many-window.test.ts
```

Machine-readable correction output: `research/results/theory/correction.json`.

## 1. Question

Under what conditions can superior information about settlement paths substitute for working capital in a payment network with reusable capital and customer deadlines?

The theoretical object is the difference between two optimal values on the same physical system. It is not the observed gap between two heuristic learners.

## 2. Model and notation

Time is a finite sequence of funding windows \(t=1,\ldots,T\). At the start of window \(t\), \(d_t\) unit invoices arrive. Demand is exogenous. A policy observes the current demand and the current physical state, then accepts and funds an invoice immediately or refuses it. A refused invoice does not return. The policy is non-anticipative: it does not observe future demand or future recovery draws.

Opening capital is an integer \(K\ge 0\). Four constraints are distinct.

1. **Liquid working capital.** A funded unit is locked until recovery. Recovered capital becomes liquid at the start of a later window. Idle capital carries forward.
2. **Cumulative bank acceptance allowance \(B\).** Each acceptance consumes one unit of \(B\). The allowance does not reset.
3. **Payment-linked exposure \(H^{\mathrm{pay}}\).** Outstanding exposure falls when the customer is paid. Under sufficient deadline slack, payment occurs before the next funding window, so this constraint caps acceptances inside the current window and then releases.
4. **Recovery-linked exposure \(H^{\mathrm{rec}}\).** Outstanding exposure falls when the funded unit's capital recovers. Until that recovery, the unit continues to occupy exposure even if the customer has already been paid.

A recovery lag \(R\) is a positive integer. A unit funded in window \(t\) with lag \(R\) returns at the start of window \(t+R\). Lag draws are independent of funding time and of the policy, unless a later section states a correlated law.

Two information structures are compared on the same physical law. Bank information observes only the bank lag law. Path information observes a finer law. In the perfect-path case used by Proposition 2, path information yields lag 1 with probability 1.

The expected-throughput objective is

\[
V(K,\mathcal F)=\sup_{\pi\in\Pi(K,\mathcal F)}\mathbb E^\pi\Bigl[\sum_{t=1}^T X_t\Bigr].
\]

The information premium is \(\Delta(K)=V(K,P)-V(K,B)\).

Exact full fulfilment, expected throughput, the fraction of presented demand fulfilled, and reliability conditional on acceptance are different objectives. Under sufficient slack and accept-or-refuse funding, every accepted invoice is funded and pays on time, so conditional reliability equals 1. That identity does not make the other three objectives equal.

For a target \(y\), 

\[
K^*(y,\mathcal F)=\min\{k\in\mathbb N:V(k,\mathcal F)\ge y\},
\]

or \(+\infty\) if the target is unattainable. The capital equivalent of information is \(K^*(y,B)-K^*(y,P)\).

## 3. Correction of the exposure experiment

The baseline `advance()` function incremented `exposureUsed` permanently whenever `exposureReleasesOnPayment` was false. That implemented a cumulative non-resetting acceptance allowance. It did not release exposure when capital recovered. The baseline Section 7.3 described the latter and reported the former.

The corrected solver separates the four constraints in Section 2.

At \(T=3\), demand \((1,1,1)\), \(K=1\), \(H=1\) and deterministic lag 2:

| Constraint | Funded invoices |
|---|---|
| Recovery-linked exposure | 2 |
| Payment-linked exposure | 2 |
| Cumulative exposure, wrongly used as a recovery proxy | 1 |
| Cumulative bank allowance \(B=1\) | 1 |

Genuine recovery-linked exposure permits funding in windows 1 and 3. Window 2 is blocked by locked capital, and the same lock holds exposure. After recovery, both capital and exposure are free.

The \(K=1\) instance does not separate payment-linked from recovery-linked exposure, because capital itself blocks window 2. The distinguishing instance is \(K=2\), \(H=1\), the same demand and lag:

| Constraint | Funded invoices |
|---|---|
| Payment-linked exposure | 3 |
| Recovery-linked exposure | 2 |
| Cumulative acceptance allowance | 1 |

With payment-linked exposure, the unused capital unit can fund window 2 because the first customer has already been paid. With recovery-linked exposure, the first unit still occupies the exposure limit until window 3, so window 2 cannot be funded. The economic difference is one on-time payment.

## 4. Greedy dominance

### 4.1 Theorem

Assume identical unit rewards, sufficient deadline slack, immediate accept-or-refuse decisions, exogenous demand, non-anticipative policies, independent recovery lags unaffected by funding time or policy, and a finite non-resetting cumulative acceptance allowance, which may be infinite. Recovery lags are arbitrary positive integers. Demand may be deterministic or stochastic. The horizon is an arbitrary finite integer.

Then the greedy policy, which funds as many currently feasible invoices as demand, liquid capital and the remaining cumulative allowance permit, maximises expected throughput.

### 4.2 Coupling proof

Fix a demand realisation and a sequence of lag draws \((R_j)_{j\ge 1}\). Assign \(R_j\) to the \(j\)-th unit funded by a policy. This coupling is valid because lag draws are independent of funding time and of the policy. The \(j\)-th deployment is an index in funding order, not a window index. Several deployments may share a window. Their order inside the window does not affect the argument, because the lags are exchangeable.

Let \(G\) be greedy and let \(A\) be any feasible alternative. Write \(\tau_j^G\) and \(\tau_j^A\) for the funding windows of deployment \(j\). The claim is \(\tau_j^G\le \tau_j^A\) for every index \(j\) reached by \(A\).

The claim holds for \(j=1\). If \(A\) funds a first unit, demand, capital and allowance permit a funding, and greedy funding takes it at the first such window.

Assume the claim for every earlier index. Consider the window \(t=\tau_j^A\). Each earlier deployment \(i<j\) satisfies \(\tau_i^G\le \tau_i^A\le t\), so \(G\) has already funded at least \(j-1\) units by window \(t\). If \(G\) has already funded \(j\) units, then \(\tau_j^G\le t\).

Suppose \(G\) has funded exactly \(j-1\) units. Those are the same deployment indices that \(A\) has funded. Because each was funded no later under \(G\) and carries the same lag, every unit that has returned under \(A\) has returned under \(G\). Therefore \(G\) has at least as much liquid capital as \(A\). Also \(G\) has used at most as many acceptances as \(A\), so \(G\) has at least as much remaining cumulative allowance. Demand is exogenous and \(A\) is funding another invoice in window \(t\), so unfilled demand remains. Greedy \(G\) therefore funds its \(j\)-th unit in window \(t\) or earlier.

By induction, every deployment made by \(A\) is made no later by \(G\). Hence \(G\) has funded at least as many units as \(A\) by every horizon. Taking expectations over demand and lags preserves the inequality. Non-anticipativity is respected: the coupling is an analytical device, and neither policy observes future draws.

The same pathwise comparison applies after a stochastic demand realisation is revealed. The theorem therefore covers stochastic exogenous demand.

### 4.3 What the proof does not use

The baseline induction was limited to lag support \(\{1,2\}\) and unlimited acceptance capacity. The coupling proof replaces that induction. It resolves the earlier conjectures that greedy funding remains optimal for finite cumulative capacity and for stochastic demand realised at the start of the window.

The proof as written uses a cumulative acceptance allowance. Payment-linked and recovery-linked exposure are different constraints. The corrected solver found no greedy failure under those rules on 2,880 small configurations, including lags up to 3, empty windows and binding exposure. That numerical result is not a proof. Greedy optimality under payment-linked or recovery-linked exposure is left as a conjecture.

The reviewer's separate dynamic programme, with 61,440 configurations and no counterexample, is likewise not treated as proof.

### 4.4 Attempted disproof

The argument would fail if recovery depended on funding time, if refused invoices could return later, if rewards differed across windows, or if a policy could observe future demand. None of those features is present in the maintained model. A search over deterministic and irregular demand, lags in \(\{1,2,3\}\), finite bank allowances and the three exposure rules found no counterexample. No counterexample to the stated theorem was found.

## 5. Capital equivalence for arbitrary demand

### 5.1 Theorem

Let demand \(d_t\) be deterministic. Suppose every bank lag is at most \(L\) almost surely, bank and exposure constraints are non-binding, and deadline slack is sufficient. Exact fulfilment of every invoice is possible if and only if

\[
K\ge K(L):=\max_t \sum_{s=\max(1,t-L+1)}^t d_s.
\]

If path information guarantees lag 1, then \(K_{\mathrm{path}}=\max_t d_t=K(1)\) and the exact capital equivalent is \(K(L)-K(1)\).

If the two information structures have maximum lag supports \(L_B\) and \(L_P\), the same formula gives \(K_B=K(L_B)\) and \(K_P=K(L_P)\), provided the necessity condition below holds for each law.

### 5.2 Proof

A unit funded in window \(s\) with lag \(R\) is still locked at the start of window \(t\) when \(s<t\) and \(s+R>t\). If \(R\le L\), every deployment older than \(L\) windows has returned. The deployments that can still be locked at window \(t\) are those from windows \(t-L+1,\ldots,t-1\). If all earlier demand was funded, locked capital is at most the demand in those \(L-1\) windows. Capital \(K(L)\) therefore leaves at least \(d_t\) liquid units. Induction on \(t\) gives sufficiency. Sufficiency uses only the almost-sure lag bound. It does not require independence.

For necessity, consider a maximising window \(t\) and the block of windows from \(\max(1,t-L+1)\) to \(t\). A unit funded in the first window of that block and given lag \(L\) is still locked throughout window \(t\). On the event that every deployment in the block takes lag \(L\), exact fulfilment of the block requires capital at least equal to the block sum. The necessity argument therefore requires that this joint maximum-lag event has positive probability.

Independence and a positive marginal probability of lag \(L\) are sufficient for that joint event, not necessary. The precise requirement is joint support: the probability that all funded units in the busiest \(L\)-window block simultaneously take lag \(L\) must be positive. If correlation rules that event out, a smaller capital stock may suffice for exact fulfilment, and the necessity half of the theorem fails.

### 5.3 Boundary cases

Short horizons are included. If \(T\le L\), no unit returns before the horizon ends when every lag equals \(L\), and \(K(L)\) equals total demand.

Empty windows contribute zero to the sliding sum. They do not create a separate capital requirement.

Irregular demand is included. For demand \((3,3,1,1)\) and \(L=2\), the block sums are \(3,6,4,2\), so \(K_B=6\), \(K_P=3\) and the capital equivalent is 3. The exact solver confirms that capital 6 fulfils all 8 invoices under deterministic lag 2 and capital 5 does not.

For demand \((1,0,4,1)\) and \(L=2\), \(K_B=5\) and \(K_P=4\). The empty window prevents the two neighbouring positive demands from adding inside one lag-2 block.

For constant demand \(n\) and \(T\ge L\), \(K(L)=Ln\). With path lag 1, the capital equivalent is \((L-1)n\). For \(L=2\), this is the earlier constant-demand equivalent \(n\).

The two-window Table 1 target of 8 requires bank capital 8 and path capital 4. The capital equivalent is 4. The baseline note incorrectly called the equivalent 8.

### 5.4 What this theorem does not say

The formula is an exact full-fulfilment statement. It is not an expected-throughput statement. It does not survive binding bank or exposure constraints. It does not apply unchanged to correlated recoveries without the joint-support check.

## 6. Imperfect information

Now suppose \(0<q_B<q_P<1\), with both laws supported on the same lags \(\{1,2\}\). Path information no longer guarantees lag 1.

### 6.1 Exact full fulfilment

Both laws have maximum lag 2 and positive probability of lag 2. Theorem 5.1 therefore gives the same exact full-fulfilment capital for both structures. The exact capital equivalent of fulfilling every invoice is zero.

This is the commercially important negative result. A finer recovery signal that does not reduce the maximum lag cannot reduce the capital required for a sure service guarantee.

### 6.2 Expected throughput

For constant demand \(n\), non-binding capacity and \(K\le n\), units remain independent. Expected throughput is linear in \(K\), and the premium equals \(K\bigl(v(q_P)-v(q_B)\bigr)\). The premium therefore rises on \(\{0,\ldots,n\}\).

For \(K>n\), path throughput is no longer flat, because path recovery is imperfect. The earlier proof that the premium peaks at \(K=n\) used \(q_P=1\). That proof does not extend automatically.

On the computed constant-demand grid, including \(q_B=0.4\), \(q_P=0.7\) and the closer pair \(0.45\), \(0.55\), the expected-throughput premium still peaked at \(K=n\). The peak did not move with the three horizons checked. This is evidence, not a theorem. The global peak location under imperfect information remains a conjecture.

### 6.3 Approximate targets

Approximate-target capital savings need not be positive. For \(T=3\), \(n=3\), \(q_B=0.4\), \(q_P=0.7\) and target 8.75, path information needs capital 5 and bank information needs capital 6. For \(T=4\), \(n=2\) and target 7.75, both structures need capital 4. The discrete frontier can erase an approximate saving even when expected throughput differs at smaller capital stocks.

### 6.4 Bounds

A useful sure-service bound is Theorem 5.1: capital \(K(L)\) fulfils every invoice when lags are at most \(L\).

For expected throughput under constant demand and \(K\le n\), a unit-level bound is available. One bank-informed unit yields \(v(q_B)\) expected deployments, so \(V(K,B)=K v(q_B)\). The same identity holds for path information.

For a reliability target short of sure fulfilment, capital between \(\max_t d_t\) and \(K(L)\) may suffice. No closed reliability formula is claimed here. The exact solver can evaluate \(P(\text{fulfil every invoice})\) on small instances. Under deterministic lags that probability is 0 or 1.

### 6.5 Different maximum supports

If path lags are at most 2 and bank lags are at most 3, each with positive probability of its maximum, exact full-fulfilment capitals are \(K(2)\) and \(K(3)\). For constant demand 2 and horizon 4, those capitals are 4 and 6. Imperfect probabilities change expected throughput and do not change the sure-service capital once the maximum supports differ and the joint-support condition holds.

## 7. Other maintained results

Proposition 2 is reproduced on 1,830 two-window instances. At \(n=4\), \(M=8\), \(K=4\), bank value is 6, path value is 8 and the premium is 2.

The non-unimodality counterexample on demand \((3,3,1,1)\) is unchanged: the premium falls from 1.125 at \(K=1\) to 1.0625 at \(K=2\) and rises to 1.515625 at \(K=3\).

Recovery-first remains suboptimal when the fast-recovery path misses the customer deadline.

Correlated recovery remains material once the payoff is nonlinear: at \(n=4\), \(K=5\), \(M=8\), independent recovery gives 6.9375 and a common shock gives 6.5.

## 8. Register

### Proved

- Information refinement: \(V(K,P)\ge V(K,B)\) when path information can reconstruct bank information.
- Proposition 2 as the two-window case.
- Greedy optimality under the hypotheses of Section 4.1, including finite cumulative acceptance capacity, arbitrary finite horizons, arbitrary exogenous demand sequences, stochastic exogenous demand and arbitrary positive integer lags.
- Exact full-fulfilment capital \(K(L)\) under the hypotheses of Section 5.1, including the joint-support necessity condition.
- Under constant demand and \(q_P=1\), the expected-throughput premium peaks at \(K=n\).
- Under imperfect information with identical maximum lag support, the exact full-fulfilment capital equivalent is zero.
- For \(K\le n\) and constant demand, the imperfect-information expected-throughput premium is linear in \(K\).

### Assumptions that matter

- Equal unit rewards and sufficient deadline slack, for greedy optimality and for recovery-first.
- Exogenous demand and non-anticipativity, for the coupling proof.
- Non-binding bank and exposure constraints, for the capital formula \(K(L)\).
- Joint support of the maximum-lag event, for necessity of \(K(L)\).
- Constant demand, for the intermediate-capital peak of the expected-throughput premium.

### Conjectures

- The expected-throughput premium still peaks at \(K=n\) when \(0<q_B<q_P<1\) and demand is constant.
- Greedy funding remains optimal under payment-linked or recovery-linked exposure.
- A closed reliability bound between \(\max_t d_t\) and \(K(L)\) can be written for a target fulfilment probability below 1.

### Rejected claims

- The baseline exposure experiment measured recovery-linked exposure. It measured a cumulative acceptance allowance.
- The capital equivalent of the two-window target 8 is 8. Bank capital is 8, path capital is 4, and the equivalent is 4.
- Information has greatest expected-throughput value at intermediate capital for every demand path. Demand \((3,3,1,1)\) is the counterexample.
- Imperfect path information necessarily produces a positive exact capital saving. If the maximum lag support is unchanged, the exact saving is zero.
- Approximate-target capital savings are always positive under imperfect information. The \(T=4\), \(n=2\), target 7.75 calculation is a counterexample.
- Numerical agreement on a large grid proves greedy optimality.

## 9. Originality

The exact full-fulfilment capital \(K(L)\) is a worst-case pipeline requirement. It is the same covering calculation that appears when stock must cover demand over a lead time.

- Zipkin, *Foundations of Inventory Management*, McGraw-Hill, 2000, ISBN 978-0-256-11379-2, develops the base-stock model in which inventory must cover lead-time demand. The present \(K(L)\) is the deterministic worst-case form of that requirement, with recovery lag in place of replenishment lead time.
- Eppen, *Management Science* 25(5):498–501, 1979, DOI [10.1287/mnsc.25.5.498](https://doi.org/10.1287/mnsc.25.5.498), studies inventory pooling. Pooling changes the distribution of demand. It does not compare bank-level and path-level recovery information.
- Erlang's loss formula, as reviewed by Kelly, *Annals of Applied Probability* 1(3):319–378, 1991, DOI [10.1214/aoap/1177005872](https://doi.org/10.1214/aoap/1177005872), gives the stationary occupancy of a loss system. Occupancy is an average congestion quantity. It is not the capital required for exact fulfilment of a finite demand path.
- Ross, *Stochastic Processes*, 2nd edition, Wiley, 1996, Section 3.6, states the renewal reward theorem. For one capital unit that is redeployed whenever it returns and demand is present, long-run throughput is the reciprocal of the mean lag. That asymptotic rate does not give the finite-horizon capital equivalent.
- Le Boudec and Thiran, *Network Calculus*, Springer LNCS 2050, 2001, DOI [10.1007/3-540-45318-0](https://doi.org/10.1007/3-540-45318-0), derive deterministic backlog bounds from arrival and service curves. A lag bound \(L\) is a service guarantee of that kind. The sliding-window capital \(K(L)\) is the corresponding backlog requirement for unit invoices.
- The reusable-resource papers cited in the baseline note — Gong, Goyal, Iyengar, Simchi-Levi, Udwani and Wang, *Management Science* 2022; Goyal, Iyengar and Udwani, *Operations Research* 2025; Baek and Ma, *Operations Research* 2022; Chen, Levi and Shi, *Production and Operations Management* 2017 — study online allocation with known usage laws. They do not derive the capital equivalent of replacing lag support \(L_B\) by lag support \(L_P\).

The covering formula \(K(L)\) is therefore not new. Expressing it in payment-network language does not create a new theorem. The greedy coupling is a specialised exchange argument for identical reusable units; it should be read as a complete proof for this model, not as a claim that no related interchange argument exists in reusable-resource scheduling.

What remains specific to this research programme is the comparison of two information structures on the same payment desk: the expected-throughput premium, the distinction between sure fulfilment and expected throughput, the zero exact capital equivalent under unchanged maximum lag, and the exposure distinction between customer payment and capital recovery. Those comparisons use existing covering and coupling ideas. They are not a new general theory of reusable resources.

## 10. Recommendations for the later capital sweep

Do not run that sweep in this pass. When it is authorised:

1. Sweep liquid capital separately from cumulative bank allowance, payment-linked exposure and recovery-linked exposure.
2. Report exact full fulfilment, expected throughput, demand fraction and conditional reliability as separate columns.
3. Include one imperfect-information pair with identical maximum lag, because the exact capital equivalent is then zero even when expected throughput differs.
4. Include one irregular demand path and one empty window.
5. Keep bank-informed and path-informed optima distinct from learner heuristics.
6. Use development seeds only. Keep evaluation seeds 7000–7099 closed.
7. Do not treat 80.88, or any other heuristic interaction, as the information premium.

## 11. Stop

This correction pass stops for independent review. No merge, no deployment, no production change, and no public performance claim.
