# Many-window information and reusable capital

Analytical extension after independent review. Private research manuscript. Not a public performance claim.

The frozen correction baseline is commit `9c44f9ecd258c673b3628f945fb4f08fc13242b2`. The reviewed correction note, register and numerical output are preserved in `research/results/theory/baseline-9c44f9ec/`. Earlier frozen records remain at Version 3 `b0a7d0497883acf46fd9b09bfa2203e12ecef3ed`, the identification checkpoint `edc238f1ea6a6965c8bd0ae894089830cd5ec2c0`, and the first theory milestone `354e12f6ba9853bb4f0a17001e5c454ceef633c0`.

This revision does not reopen the identification programme, does not change Version 3, and does not estimate PAGA capital savings.

Reproduction:

```bash
pnpm research:theory
pnpm research:theory:extension
pnpm exec tsx --test research/scripts/many-window.test.ts research/scripts/many-window-fluid.test.ts
```

Machine-readable extension output: `research/results/theory/extension.json`.

## 1. Question

What is the capital value of imperfect settlement information under commercially relevant service criteria?

The theoretical object remains the difference between two optimal values on the same physical system. Sure fulfilment, a high fulfilment probability, expected throughput and reliability conditional on acceptance are separate objectives.

## 2. Formal assumptions

The maintained deployment model is the corrected many-window desk.

Time is a finite sequence of funding windows \(t=1,\ldots,T\). At the start of window \(t\), \(d_t\) unit invoices arrive. Demand is exogenous. A policy funds an invoice immediately or refuses it. A refused invoice does not return. The policy is non-anticipative.

Opening capital is an integer \(K\ge 0\). A funded unit is locked until recovery. Recovered capital becomes liquid at the start of a later window.

Unless a later section states otherwise, the analytical extension uses the following restrictions.

1. Constant demand \(d_t=n\).
2. Immediate funding or refusal, with equal unit rewards.
3. Sufficient customer deadline slack.
4. Recovery lag 1 with probability \(q\) and lag 2 otherwise.
5. Independent recoveries.
6. Non-binding shared bank allowance and non-binding exposure.

Under these restrictions the greedy policy funds \(X_t=\min(n,L_t)\), where \(L_t\) is liquid capital at the start of window \(t\). Greedy funding is optimal by the coupling theorem in the frozen correction note.

Write \(V_T(K,q)\) for optimal expected throughput. The normalised capital ratio is \(k=K/n\), with the finite system using \(K=\lfloor kn\rfloor\). The normalised fluid value is

\[
v_T(k,q)=\lim_{n\to\infty}V_T(\lfloor kn\rfloor,q)/n.
\]

Bank information uses \(q_B\). Path information uses \(q_P\). The information premium is \(\Delta_T(K)=V_T(K,q_P)-V_T(K,q_B)\).

Four service criteria are kept distinct.

- **A. Sure fulfilment.** Every presented invoice is funded, on every recovery realisation in the support.
- **B. High-probability fulfilment.** The probability of funding every presented invoice is at least \(\alpha\).
- **C. Expected-throughput service.** Expected funded invoices are at least \((1-\delta)\) of presented demand.
- **D. Conditional reliability.** The probability that an accepted invoice is paid on time.

Under sufficient slack and accept-or-refuse funding, criterion D equals 1 at every capital stock. That identity does not identify A, B or C.

## 3. Rejection of R10

R10 stated that, under imperfect information and constant demand, the expected-throughput premium still peaks at window demand.

The reviewer evaluated \(T=3\), \(n=5\), \(q_B=0.4\), \(q_P=0.7\) with exact arithmetic. Independent reproduction with rational arithmetic gives:

| \(K\) | Bank | Path | Premium |
|---|---|---|---|
| 5 | \(54/5=10.8\) | \(249/20=12.45\) | \(33/20=1.65\) |
| 6 | \(118109571/9765625=12.0944200704\) | \(69042413973/5000000000=13.8084827946\) | \(8570313621/5000000000=1.7140627242\) |
| 7 | \(129779232/9765625=13.2893933568\) | \(18283150479/1250000000=14.6265203832\) | \(1671408783/1250000000=1.3371270264\) |

The premium at \(K=6\) exceeds the premium at window demand \(K=5\). The peak on this grid is \(K=6\).

The reviewer's \(K=7\) premium \(1.3371070264\) differs from the independent value in the fifth decimal. The \(K=5\) and \(K=6\) figures match exactly. The peak location is unchanged by that transcription difference.

A smaller exact counterexample is \(T=3\), \(n=2\), \(q_B=1/8\), \(q_P=1/4\):

| \(K\) | Premium |
|---|---|
| 2 | \(3/32=0.09375\) |
| 3 | \(559/4096=0.136474609375\) |
| 4 | 0 |

The peak is \(K=3\), above window demand. R10 is rejected.

The committed correction solver and `correction.json` use only \(q_B=0.4\) and \(q_P=0.7\). The pair \(q_B=0.45\), \(q_P=0.55\) does not appear in the committed solver or in `correction.json`. The correction note's sentence that this closer pair still peaked at \(K=n\) is unsupported by the committed record. A later uncommitted check of that pair on small grids can still peak at \(K=n\). That finite-\(n\) accident does not restore R10: at \(T=3\), \(n=5\), the same pair peaks at \(K=6\).

The committed \(0.4/0.7\) grids at \(n=2\) and \(n=3\) also peak at \(K=n\). Small systems can hide the later peak. Finite-\(n\) peak location is an integer optimisation, and it need not equal the fluid maximiser.

## 4. Three-window fluid theorem

### 4.1 Finite deployment recursion

Under the assumptions of Section 2, locked capital at the start of window \(t\ge 2\) equals the slow-recovery cohort of window \(t-1\). A lag-1 unit funded in window \(t-1\) has returned. A lag-2 unit funded in window \(t-2\) has returned. Therefore

\[
X_1=\min(n,K),\qquad
S_t\sim\mathrm{Bin}(X_t,1-q),\qquad
X_{t+1}=\min(n,K-S_t).
\]

### 4.2 Fluid recursion

The proposed fluid recursion is

\[
x_1=\min(1,k),\qquad
x_t=\min\bigl(1,k-(1-q)x_{t-1}\bigr).
\]

### 4.3 Convergence

Let \(K_n=\lfloor kn\rfloor\) and \(x_t^{(n)}=X_t/n\). Then \(x_1^{(n)}=\min(1,K_n/n)\to\min(1,k)\).

The map \((u,s)\mapsto\min(1,\max(0,u-s))\) is Lipschitz. Conditional on \(X_t\), Chebyshev's inequality gives

\[
\mathrm{Var}(S_t/n\mid X_t)\le 1/(4n).
\]

Hence \(S_t/n-(1-q)x_t^{(n)}\to 0\) in probability. Induction on the finite horizon yields \(x_t^{(n)}\to x_t\) in probability for each \(t\le T\).

Each \(x_t^{(n)}\) lies in \([0,1]\), so \(V_T(K_n,q)/n=\sum_t x_t^{(n)}\) is bounded by \(T\). Bounded convergence therefore gives

\[
\mathbb E\bigl[V_T(\lfloor kn\rfloor,q)/n\bigr]\to v_T(k,q)=\sum_{t=1}^T x_t.
\]

The same argument gives \(\mathbb E|x_t^{(n)}-x_t|\to 0\). Convergence of expectations is part of the statement. The continuous maximiser of the fluid premium is a large-system statement. It is not an exact finite-system optimal capital.

### 4.4 Closed form for three windows

Direct evaluation of the recursion gives the reviewer's three-window value.

If \(0\le k\le 1\), then \(x_1=k\), \(x_2=qk\) and \(x_3=k(1-q+q^2)\), so

\[
v_3(k,q)=(2+q^2)k.
\]

If \(1<k<2-q\), then \(x_1=1\), \(x_2=k-1+q\) and \(x_3=k-(1-q)(k-1+q)\). The sum is

\[
v_3(k,q)=2+q^2+(1+q)(k-1).
\]

If \(k\ge 2-q\), then \(x_t=1\) for every window and \(v_3(k,q)=3\).

These three formulae agree with the recursion at the junctions \(k=1\) and \(k=2-q\).

### 4.5 Peak of the three-window fluid premium

Assume \(0<q_B<q_P<1\).

On \([0,1]\) the premium equals \(k(q_P^2-q_B^2)\) and is strictly increasing.

On \((1,2-q_P)\) both systems are unsaturated, and the premium equals

\[
\bigl(v_3(1,q_P)-v_3(1,q_B)\bigr)+(q_P-q_B)(k-1).
\]

The slope \(q_P-q_B\) is positive, so the premium is strictly increasing on this interval.

On \([2-q_P,2-q_B)\) path value equals 3 and bank value is still strictly increasing, so the premium is strictly decreasing.

On \([2-q_B,2]\) both values equal 3 and the premium is 0.

The unique maximiser is therefore

\[
k^*=2-q_P.
\]

The maximum normalised premium is

\[
3-v_3(2-q_P,q_B)=(q_P-q_B)(1+q_B).
\]

The reviewer's three-window fluid theorem is proved.

At \(q_B=0.4\) and \(q_P=0.7\), \(k^*=1.3\) and the maximum normalised premium is \(0.42\). Finite systems approach this location only as \(n\) grows. At \(n=4\) the finite peak remains at \(K=4\). At \(n=40\) the finite peak is \(K=49\), or \(1.225n\).

## 5. Extension to \(T\) windows

### 5.1 Normalised throughput

For \(k\ge 2-q\), \(v_T(k,q)=T\). The fluid saturation capital is therefore \(n(2-q)\), independently of \(T\) once \(T\ge 2\).

For \(0\le k\le 1\), the trajectory is linear:

\[
x_t=c_t(q)\,k,\qquad c_1=1,\qquad c_t=1-(1-q)c_{t-1}.
\]

The closed form is \(c_t=\bigl(1-(-(1-q))^t\bigr)/(2-q)\), and

\[
v_T(k,q)=k\sum_{t=1}^T c_t(q).
\]

For \(1<k<2-q\), window 1 is saturated and later windows remain unsaturated. The marginal value of normalised capital is constant on that interval:

\[
m_T(q)=\sum_{t=2}^T d_t(q),\qquad
d_2=1,\qquad
d_t=1-(1-q)d_{t-1}.
\]

The closed form is

\[
d_t=\frac{1-(-(1-q))^{t-1}}{2-q},
\]

and

\[
v_T(k,q)=v_T(1,q)+m_T(q)(k-1).
\]

The identity \(T=v_T(1,q)+(1-q)m_T(q)\) follows by evaluating the unsaturated formula at the saturation point \(k=2-q\).

### 5.2 Two windows

For \(T=2\), \(m_2(q)=1\) for every \(q\). The fluid premium equals \(k(q_P-q_B)\) on \([0,1]\), equals the constant \(q_P-q_B\) on \([1,2-q_P]\), and then declines. The fluid maximum is the whole interval \([1,2-q_P]\). The peak location is not unique.

Finite two-window premiums need not stay flat on that interval. At \(n=10\), \(q_B=0.4\) and \(q_P=0.7\), the premium equals 3 at \(K=10\) and then declines. The finite peak is window demand.

### 5.3 Peak for \(T\ge 3\)

It remains to show that \(m_T(q)\) is strictly increasing on \([0,1]\) for every \(T\ge 3\). Write \(r=1-q\) and \(s=2-q=1+r\). Then

\[
m_T= \frac{T-1}{s}+\frac{r\bigl(1-(-r)^{T-1}\bigr)}{s^2}.
\]

Differentiating with respect to \(r\) gives \(\mathrm dm_T/\mathrm dr=P/s^3\), where

\[
P=(1-N)(1+r)-2r+r\bigl[(1+N)+r(N-1)\bigr](-r)^{N-1}
\]

and \(N=T-1\ge 2\). The non-oscillatory part equals \(-(N-1)-r(N+1)\). Bounding the oscillatory term by its absolute value yields

\[
P\le -(N-1)(1-r^2).
\]

Hence \(\mathrm dm_T/\mathrm dr\le 0\) on \([0,1]\), and \(\mathrm dm_T/\mathrm dr<0\) on \([0,1)\). Therefore \(m_T(q)\) is strictly increasing in \(q\).

The same region analysis as in Section 4.5 then applies for every fixed \(T\ge 3\). Below window demand the premium is strictly increasing. On \((1,2-q_P)\) the slope is \(m_T(q_P)-m_T(q_B)>0\). After path saturation the premium declines. The unique fluid maximiser is again

\[
k^*=2-q_P.
\]

The maximum normalised premium is

\[
\bigl(q_P-q_B\bigr)m_T(q_B).
\]

For \(T=3\), \(m_3(q)=1+q\), which recovers \((q_P-q_B)(1+q_B)\). For \(T=4\), \(m_4(q)=2+q^2\).

The peak location depends on path recovery and not on the horizon. The peak height depends on the horizon through \(m_T(q_B)\).

No counterexample to this fluid peak statement was found on the checked horizons \(T=3,4,5,8,12\) and the pairs \((0.4,0.7)\), \((0.2,0.8)\), \((0.1,0.4)\), \((0,0.5)\) and \((0.5,1)\). The two-window case remains the exception: the maximum is an interval.

### 5.4 Long-horizon limit

The mean occupancy of one funded unit is \(2-q\). As \(T\to\infty\), throughput per window converges to the stationary rate

\[
\min\bigl(1,k/(2-q)\bigr).
\]

The long-run premium per window therefore peaks at the same ratio \(k^*=2-q_P\), with maximum value

\[
1-\frac{2-q_P}{2-q_B}.
\]

The finite-horizon premium of total throughput grows with \(T\). The maximising capital ratio does not.

### 5.5 Finite systems

The fluid maximiser is not an exact finite-\(n\) rule. For \(T=3\), \(q_B=0.4\) and \(q_P=0.7\):

| \(n\) | Finite peak \(K\) | Peak ratio | Fluid ratio |
|---|---|---|---|
| 4 | 4 | 1.000 | 1.300 |
| 8 | 9 | 1.125 | 1.300 |
| 12 | 14 | 1.167 | 1.300 |
| 20 | 24 | 1.200 | 1.300 |
| 40 | 49 | 1.225 | 1.300 |

The finite peak moves toward \(1.3n\) and remains below it on this range. Exact finite optimal capital must be computed from the finite recursion.

## 6. Capital equivalence under the four service criteria

### 6.1 Sure fulfilment

If both laws have maximum lag 2 and the joint maximum-lag event has positive probability, Theorem 5.1 of the frozen correction note gives the same exact capital \(2n\) for both structures whenever \(T\ge 2\) and demand is constant. The sure-fulfilment capital equivalent is zero.

This remains true for every finite \(n\) and after \(n\to\infty\). Path information that leaves a positive probability of lag 2 cannot reduce the capital required to fund every invoice on every supported recovery path.

### 6.2 High-probability fulfilment

For a fixed \(\alpha<1\), Section 7 derives

\[
K_\alpha(n,q)=n(2-q)+c_\alpha(q,T)\sqrt n+o(\sqrt n).
\]

The first-order capital equivalent is therefore

\[
S_{\mathrm{fluid}}=n(q_P-q_B).
\]

The precise asymptotic statement is

\[
\lim_{n\to\infty}\frac{K_\alpha(n,q_B)-K_\alpha(n,q_P)}{n}=q_P-q_B
\]

for every fixed \(\alpha\in(0,1)\), every fixed \(T\ge 2\) and \(0\le q_B<q_P\le 1\). The safety terms contribute only at order \(\sqrt n\).

The reviewer's fluid saturation capital \(K_{\mathrm{fluid}}(q)=n(2-q)\) is the first-order term in this expansion. It is the capital that covers mean slow occupancy after window demand has been reserved. It is not the exact finite-\(n\) capital for any \(\alpha<1\), and it is not the sure-fulfilment capital.

### 6.3 Expected-throughput service

Criterion C asks for \(V_T(K,q)\ge(1-\delta)Tn\). The required capital is the smallest integer meeting that expectation. It can be strictly smaller than the criterion-B capital at the same numerical tolerance, because occasional shortfalls can still leave a high expectation. The two frontiers are different functions of \(K\).

### 6.4 Conditional reliability

Criterion D equals 1 under the maintained slack and accept-or-refuse rules. Capital does not buy conditional reliability in this model. A later empirical sweep that reports 99% reliability on accepted invoices is measuring a different object from criteria A, B and C.

### 6.5 Order of limits

For sure fulfilment and \(q<1\),

\[
\frac{K_1(n,q)}{n}=2
\]

for every \(n\). Sending \(n\to\infty\) after imposing sure fulfilment leaves capital ratio 2 and capital equivalent 0.

For every fixed \(\alpha<1\),

\[
\lim_{n\to\infty}\frac{K_\alpha(n,q)}{n}=2-q.
\]

Sending \(\alpha\to 1\) after that first-order limit produces the ratio \(2-q\), which is strictly less than 2 when \(q>0\).

The limits do not commute:

\[
\lim_{\alpha\to 1}\lim_{n\to\infty}\frac{K_\alpha(n,q)}{n}=2-q
\neq
2=\lim_{n\to\infty}\lim_{\alpha\to 1}\frac{K_\alpha(n,q)}{n}.
\]

The same non-commutation appears if a vanishing expected-throughput shortfall \(\delta_n\to 0\) is imposed after \(n\to\infty\), or if \(n\to\infty\) is taken first at fixed \(\delta>0\). A commercial statement of the form "almost sure service at large scale" is incomplete until the order of those limits is named.

At \(T=3\), \(n=12\), \(q_B=0.4\) and \(q_P=0.7\), the computed capitals are:

| Criterion | Bank | Path | Equivalent |
|---|---|---|---|
| A. Sure fulfilment | 24 | 24 | 0 |
| B. \(\alpha=0.90\) | 22 | 18 | 4 |
| B. \(\alpha=0.95\) | 22 | 19 | 3 |
| B. \(\alpha=0.99\) | 23 | 20 | 3 |
| B. \(\alpha=0.999\) | 24 | 21 | 3 |
| C. \(\delta=0.10\) | 17 | 14 | 3 |
| C. \(\delta=0.05\) | 19 | 15 | 4 |
| C. \(\delta=0.01\) | 21 | 17 | 4 |
| D. Conditional reliability | identical at every \(K\) | identical at every \(K\) | 0 |

## 7. Finite-system safety capital

### 7.1 Exact representation

Assume \(K\ge n\). Window 1 can then be fully funded. Full funding of every later window holds if and only if every slow cohort satisfies \(S_t\le K-n\). On that event every window funds \(n\) units, so the cohorts \(S_1,\ldots,S_{T-1}\) are i.i.d. \(\mathrm{Bin}(n,1-q)\). Therefore the service event for criterion B is exactly

\[
\bigl\{\max_{1\le t\le T-1}S_t\le K-n\bigr\}.
\]

If \(K<n\), window 1 already fails. If \(q=1\), every cohort is empty and capital \(n\) suffices. If \(q<1\) and \(\alpha=1\), the maximum can equal \(n\), so sure fulfilment requires \(K=2n\).

### 7.2 Exact finite-system capital

For \(0<q<1\) and \(\alpha\in(0,1]\),

\[
K_\alpha(n,q)=\min\Bigl\{K\in\{n,\ldots,2n\}:\bigl[F_{n,1-q}(K-n)\bigr]^{T-1}\ge\alpha\Bigr\},
\]

where \(F_{n,p}\) is the binomial cdf. This formula is exact. It is computed from the binomial distribution before any asymptotic limit.

### 7.3 Asymptotic approximation

The de Moivre-Laplace theorem gives

\[
\frac{S_1-n(1-q)}{\sqrt{nq(1-q)}}\Rightarrow N(0,1).
\]

The maximum of \(T-1\) independent copies then satisfies

\[
P\bigl(M_n\le n(1-q)+z\sqrt{nq(1-q)}\bigr)\to\Phi(z)^{T-1}.
\]

The level-\(\alpha\) choice is \(z_\alpha=\Phi^{-1}(\alpha^{1/(T-1)})\). Therefore

\[
K_\alpha(n,q)=n(2-q)+c_\alpha(q,T)\sqrt n+o(\sqrt n),
\]

with

\[
c_\alpha(q,T)=\Phi^{-1}\bigl(\alpha^{1/(T-1)}\bigr)\sqrt{q(1-q)}.
\]

This coefficient is derived, not assumed. The displayed formula is an asymptotic approximation. Continuity correction and lattice effects remain in the \(o(\sqrt n)\) term. At \(q=0\) or \(q=1\) the variance vanishes and the exact capitals are \(2n\) and \(n\).

At \(T=3\) and \(n=100\), the approximation is already close to the exact binomial capital:

| \(q\) | \(\alpha\) | Exact \(K_\alpha\) | Asymptotic | Fluid \(n(2-q)\) |
|---|---|---|---|---|
| 0.4 | 0.90 | 168 | 168.00 | 160 |
| 0.4 | 0.99 | 172 | 172.61 | 160 |
| 0.7 | 0.90 | 138 | 137.48 | 130 |
| 0.7 | 0.99 | 142 | 141.80 | 130 |
| 0.4 | 1 | 200 | 200 | 160 |
| 0.7 | 1 | 200 | 200 | 130 |

### 7.4 Conservative bound

A union bound gives the sufficient condition

\[
(T-1)\,P\bigl(\mathrm{Bin}(n,1-q)>K-n\bigr)\le 1-\alpha.
\]

The resulting capital is a conservative bound. It is exact for \(\alpha=1\). For \(\alpha<1\) it can exceed the exact capital, and on several checked grids it coincides with the exact capital after integer rounding.

### 7.5 Bank and path comparison

For fixed \(\alpha<1\), bank capital and path capital differ by the first-order saving \(n(q_P-q_B)\) plus the difference of the two safety terms. The safety coefficient depends on \(\sqrt{q(1-q)}\), which is maximised at \(q=1/2\). A higher path recovery probability therefore need not produce a smaller safety buffer. For large \(n\) the first-order saving dominates.

At \(T=3\), \(n=100\), \(q_B=0.4\) and \(q_P=0.7\):

| \(\alpha\) | Bank | Path | Saving | First-order saving |
|---|---|---|---|---|
| 0.90 | 168 | 138 | 30 | 30 |
| 0.95 | 169 | 139 | 30 | 30 |
| 0.99 | 172 | 142 | 30 | 30 |
| 0.999 | 176 | 146 | 30 | 30 |
| 1 | 200 | 200 | 0 | 30 |

The sure-fulfilment row is the finite-system zero-saving theorem. The high-probability rows show the first-order saving of 30, with equal integer safety buffers on this particular grid.

## 8. Resolution of R11 under the implemented model

### 8.1 Recovery-linked exposure

Under the implemented recovery-linked rule, each funded unit occupies one unit of capital and one unit of exposure until the same recovery event. Outstanding exposure therefore equals locked capital.

If \(H\ge K\), exposure never binds. If \(H<K\), at most \(H\) units can be outstanding, and the unused capital \(K-H\) cannot be deployed. After any recovery, deployable capital equals recovered exposure. The feasible set is the same as the feasible set of an unconstrained desk with capital \(\min(K,H)\).

The corrected solver matches this equivalence on the checked recovery-linked configurations. The greedy coupling theorem then applies to the equivalent capital \(\min(K,H)\).

### 8.2 Payment-linked exposure

Under the implemented payment-linked rule, the customer is paid at the end of the funding window. Exposure therefore resets at the next window and caps only current-window acceptances. Feasible funding is \(\min(d_t,L_t,H)=\min(\min(d_t,H),L_t)\). The system is equivalent to unconstrained demand \(\min(d_t,H)\).

The corrected solver matches this equivalence on the checked payment-linked configurations. The greedy coupling theorem then applies to the modified demand sequence.

R11 is therefore resolved for the two implemented rules: both reduce to instances already covered by the proved greedy theorem.

### 8.3 Distinct customer and recovery durations

A genuine multi-window exposure model pays the customer after an exogenous duration \(C\) and recovers capital after an exogenous duration \(R\). If the pairs \((C_j,R_j)\) are i.i.d. and assigned to the \(j\)-th deployment in funding order, the funding-index coupling extends. An earlier funding starts both clocks no later, so both liquid capital and free exposure are at least as large as under a later funding of the same index. The induction of the frozen coupling proof then compares the two resources together.

That extension uses exogenous durations. If recovery or customer payment depends on congestion created by the policy, the same lag cannot be assigned to the same deployment index under two policies. The coupling is not applied to endogenous congestion.

## 9. Numerical verification

The extension script uses rational arithmetic for the two R10 counterexamples and for exact safety capital. Expected throughput on the constant-demand \(\{1,2\}\) model is computed from the slow-cohort recursion, and that recursion is checked against the general solver.

The verification includes:

- the two new counterexamples;
- imperfect information at \((0.4,0.7)\), \((0.1,0.4)\) and \((0.2,0.8)\);
- horizons \(T=2,3,4,5,8,12\);
- service targets 90%, 95%, 99%, 99.9% and exact fulfilment;
- low and high recovery probabilities;
- boundary cases \(q=0\) and \(q=1\);
- finite-versus-fluid peaks at \(n=4,8,12,20,40\).

All recorded identity checks passed. The empirical settlement simulator was not run.

## 10. Revised results register

The register is maintained in `research/report/many-window-register.md`. The material changes are the rejection of R10, the fluid peak theorem, the order-of-limits capital equivalence, the exact safety-capital formula, and the resolution of R11 under the implemented exposure rules.

## 11. Originality

The fluid recursion is a finite-horizon mean-field approximation of a reusable resource with two-period occupancy. Fluid limits of this kind are standard in stochastic networks and in reusable-resource allocation. Feng, Niazadeh and Saberi, arXiv:2010.03983, use fluid approximations of stochastic occupancy to guide online reusable-resource allocation. Maglaras, discrete-review policies for stochastic networks, uses fluid models and safety stocks to keep servers busy. Those papers do not compare bank-level and path-level recovery information.

The covering capital \(2n\) is the same lead-time covering calculation already identified in the correction note: Zipkin, *Foundations of Inventory Management*, 2000; Le Boudec and Thiran, *Network Calculus*, 2001.

The \(\sqrt n\) safety term is the classical safety-stock approximation applied to binomial occupancy rather than to demand. Standard references are the lead-time demand formulae reviewed by Rossetti and by the safety-stock literature, together with the de Moivre-Laplace theorem. The quantile of a maximum of independent windows is the elementary identity \(P(M\le x)=F(x)^{T-1}\).

Erlang occupancy, renewal reward rates and inventory pooling remain relevant background. They do not locate the imperfect-information premium peak, and they do not separate sure fulfilment from high-probability fulfilment.

The following items are standard applications of existing tools: the fluid recursion, the law-of-large-numbers limit, the binomial safety-stock expansion, the union bound, and the reduction of the implemented exposure rules to effective capital or effective demand.

The following items appear specific to this research programme. They are specialised theorems for the payment-desk comparison, constructed from those standard tools.

- The rejection of a window-demand peak under imperfect information, with exact counterexamples.
- The fluid theorem that the expected-throughput premium peaks at \(k^*=2-q_P\) for every fixed \(T\ge 3\), with maximum value \((q_P-q_B)m_T(q_B)\).
- The exact representation of full-horizon fulfilment by the maximum slow cohort, and the resulting finite-system capital \(K_\alpha(n,q)\).
- The non-commutation of the large-system limit and the vanishing-failure limit for capital equivalence.

These comparisons are new relative to the searched reusable-resource, inventory and safety-stock results. They are not a new general theory of reusable resources.

## 12. Economic interpretation for PAGA

Path information has two different capital meanings.

If the commercial promise is that every presented invoice is funded, and if path information still leaves some settlements on the slow lag, the desk needs the same worst-case capital as the bank-informed desk. The exact capital saving is zero.

If the commercial promise is a high fulfilment probability, or a high expected fraction of demand, better path information reduces mean locked capital. The first-order saving is about one window of demand times the improvement in the fast-recovery probability. A safety buffer of order \(\sqrt n\) remains, and that buffer depends on recovery variance.

Expected-throughput value is greatest near the path saturation capital \(n(2-q_P)\), which lies above window demand when path recovery is imperfect. Sizing a desk at window demand leaves unused information value on the table once the book is large enough for the finite peak to move.

Conditional reliability on accepted invoices does not measure this capital trade-off under the maintained accept-or-refuse rule.

## 13. Recommendation for the later capital sweep

Do not run that sweep in this pass. When it is authorised:

1. Report criteria A, B, C and D as separate columns.
2. Include at least one imperfect-information pair with identical maximum lag, and size capital on both sides of \(n(2-q_P)\).
3. Record the finite expected-throughput peak separately from \(\lfloor n(2-q_P)\rfloor\).
4. For high-probability targets, compare exact binomial capital with the first-order term \(n(2-q)\) and the safety term.
5. Sweep liquid capital separately from payment-linked and recovery-linked exposure, using the effective-capital and effective-demand reductions only inside the implemented rules.
6. Keep bank-informed and path-informed optima distinct from learner heuristics.
7. Use development seeds only. Keep evaluation seeds 7000–7099 closed.
8. Name the order of any large-book and high-service limits before quoting a capital equivalent.

## 14. Stop

This extension pass stops for independent review. No merge, no deployment, no production change, and no public performance claim.
