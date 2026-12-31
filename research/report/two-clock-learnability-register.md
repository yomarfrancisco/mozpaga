# Learnability theorem and conjecture register

Baseline: `1fdb05a38d33e0b066484bb61f2dee6a441c3168`.

| ID | Status | Statement |
|---|---|---|
| L1 | Proved | \(2/3-4/7=2/21\), and the improvement over \(4/7\) is \(16.67\%\). |
| L2 | Proved | Under a common path shock, the aligned/crossed marginal-informed window-2 value is \(n/4\) for every split, and the joint-information premium is \(n/4\). |
| L3 | Proved | Under independent aligned/crossed invoice shocks, the information premium is \(\frac14\mathbb E\|S_n\|\), and the marginal-informed optimum concentrates on one unknown path. |
| L4 | Proved | For the common-shock family, \(V(x)=ax+b(n-x)+2(1/2-a)(1/2-b)\min(x,n-x)\). |
| L5 | Proved | Informed concentration is optimal if and only if \(a(1-b)>1/4\). Otherwise equal splitting is optimal and the before-feedback premium is zero. |
| L6 | Proved | For 40/10 common path shocks, the even-\(n\) premium is \(0.11n\). For odd \(n\) it is \(0.11n+0.04\). |
| L7 | Counterexample | Different joint laws with identical marginals need not create a positive information premium. The case \(a=0.3\), \(b=0.2\) is such a counterexample under common path shocks. |
| L8 | Proved | A completed 40/10 paired observation multiplies the assignment odds by \(4\) or \(1/4\). Customer-only and recovery-only histories have zero mutual information about type. |
| L9 | Proved | In the lag-\(\{1,2\}\) model, window-1 boundary silence reveals the missing duration category. |
| L10 | Proved | Crossed clustered mismatch equals \(b_n\mathbb E\|2S_{m_n}-m_n\|\) and is \(\Theta(\sqrt{n b_n})\). |
| L11 | Numerically established | In the computed 40/10 instances, the independent-shock premium grows much more slowly than \(n\), while the common-shock premium equals \(0.11n\). |
| L12 | Proved for the block model | If \(\lambda=1/2\), the before-feedback 40/10 premium remains \(0.11n\) in every window. If \(\lambda=1\), deterministic reversal is predictable after identification. |
| L13 | Counterexample | Slack resources can make joint-clock information worthless even when shocks are common. Shock concentration then reduces observations without preserving economic value. |
| L14 | Unproved | The independent-shock 40/10 premium is \(\Theta(\sqrt n)\) with a proved constant. |
| L15 | Unproved | The repeated-block learning result survives genuine continuous capital recycling. |
| L16 | Open literature | The full texts of Song, Xu and Liu (1999), Xu (2002) and Lu, Song and Yao (2003) were not accessed. Originality relative to those theorems remains unverified. |

Negative findings:

- The informed common-shock optimum does not always concentrate.
- One window of aggregate counts is a weak substitute for paired invoice observations.
- Persistent learning can remove the long-run premium, so the before-feedback premium is not permanent.
- Frequent change is not necessarily hard when the change is predictable.
- Classification error is not economic regret.
