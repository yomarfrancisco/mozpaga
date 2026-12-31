# Many-window result register

Baseline commit: `354e12f6ba9853bb4f0a17001e5c454ceef633c0`.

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
| R10 | Conjecture | Under imperfect information and constant demand, the expected-throughput premium still peaks at window demand. |
| R11 | Conjecture | Greedy funding remains optimal under payment-linked or recovery-linked exposure. |
| R12 | Numerical only | 2,880 corrected-solver configurations found no greedy counterexample. This is not a proof. |
