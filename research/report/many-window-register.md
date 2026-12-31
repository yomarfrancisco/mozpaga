# Many-window result register

Correction baseline: `9c44f9ecd258c673b3628f945fb4f08fc13242b2`.

Earlier frozen records: Version 3 `b0a7d0497883acf46fd9b09bfa2203e12ecef3ed`; identification checkpoint `edc238f1ea6a6965c8bd0ae894089830cd5ec2c0`; first theory milestone `354e12f6ba9853bb4f0a17001e5c454ceef633c0`.

| ID | Status | Statement |
|---|---|---|
| R1 | Proved | Path information that refines bank information cannot reduce optimal expected throughput. |
| R2 | Proved | Proposition 2 is the two-window case of the reusable-capital model. |
| R3 | Corrected | Bank capital 8 and path capital 4 give capital equivalent 4 for the two-window target 8. |
| R4 | Corrected | Recovery-linked exposure at \(T=3\), \(K=1\), \(H=1\), lag 2 permits two fundings. The baseline experiment implemented a cumulative allowance and obtained one. |
| R5 | Proved | Payment-linked and recovery-linked exposure differ: at \(K=2\), \(H=1\), lag 2, the values are 3 and 2. |
| R6 | Proved | Greedy funding is optimal for equal rewards, exogenous demand, arbitrary positive integer lags and a cumulative acceptance allowance. |
| R7 | Proved | Exact full-fulfilment capital equals the maximum \(L\)-window demand sum when lags are at most \(L\) and the joint maximum-lag event has positive probability. |
| R8 | Proved | If bank and path laws share the same maximum lag, the exact full-fulfilment capital equivalent is zero. |
| R9 | Rejected | The expected-throughput premium is unimodal for every demand path. |
| R10 | Rejected | Under imperfect information and constant demand, the expected-throughput premium still peaks at window demand. Exact counterexamples: \(T=3\), \(n=5\), \(q_B=0.4\), \(q_P=0.7\), peak at \(K=6\); and \(T=3\), \(n=2\), \(q_B=1/8\), \(q_P=1/4\), peak at \(K=3\). |
| R11 | Proved under implemented rules | Recovery-linked exposure is equivalent to capital \(\min(K,H)\). Payment-linked exposure is equivalent to demand \(\min(d_t,H)\). Greedy funding is therefore optimal under those two implemented rules. |
| R12 | Numerical only | Corrected-solver exposure grids found no greedy counterexample. The implemented-rule proof now supersedes that numerical claim for payment-linked and recovery-linked exposure. |
| R13 | Proved | Under the fluid assumptions, \(v_3(k,q)=(2+q^2)k\) for \(0\le k\le 1\), \(2+q^2+(1+q)(k-1)\) for \(1<k<2-q\), and 3 thereafter. The finite stochastic system converges to this recursion, including expectations. |
| R14 | Proved | For \(0<q_B<q_P<1\) and every fixed \(T\ge 3\), the fluid expected-throughput premium has a unique peak at \(k^*=2-q_P\). The maximum normalised premium is \((q_P-q_B)m_T(q_B)\). For \(T=3\) this equals \((q_P-q_B)(1+q_B)\). |
| R15 | Proved | For \(T=2\), the fluid premium is maximised on the interval \([1,2-q_P]\). Finite two-window premiums can still peak at window demand. |
| R16 | Proved | Exact finite-system optimal capital need not equal \(\lfloor n(2-q_P)\rfloor\). The fluid maximiser is a large-system statement. |
| R17 | Proved | For fixed \(\alpha<1\), \(K_\alpha(n,q)=n(2-q)+c_\alpha(q,T)\sqrt n+o(\sqrt n)\) with \(c_\alpha(q,T)=\Phi^{-1}(\alpha^{1/(T-1)})\sqrt{q(1-q)}\). The first-order capital equivalent is \(n(q_P-q_B)\). |
| R18 | Proved | Sure-fulfilment capital remains \(2n\) for both laws when both have maximum lag 2. The limits \(n\to\infty\) and \(\alpha\to 1\) do not commute. |
| R19 | Proved | For \(K\ge n\), full funding of every window is equivalent to \(\max_{t\le T-1}S_t\le K-n\) with i.i.d. slow cohorts. The exact capital \(K_\alpha(n,q)\) is the corresponding binomial quantile. |
| R20 | Conditional | The funding-index coupling extends to i.i.d. exogenous pairs of customer and recovery durations. It is not applied to endogenous congestion. |
| R21 | Unsupported | The correction note's reference to \(q_B=0.45\) and \(q_P=0.55\) is absent from the committed solver and from `correction.json`. |
