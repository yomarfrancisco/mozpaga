# Two clocks: Version 5.8 evidence register

Private research record. Classifications apply to this verification pass.

| ID | Finding | Classification | Record |
|---|---|---|---|
| E1 | Shared-shock identity \(V(x)=ax+b(n-x)+c\min(x,n-x)\) without identical margins | Proved | `v58-general.json` |
| E2 | Strict concentration if and only if \(a-b>c\), for integer \(n\ge 2\) | Proved | `v58-general.json` |
| E3 | Equality ties every allocation from the better-path lean through concentration | Proved | `v58-general.json` |
| E4 | Premium formula requires the same \(c\) under the exchanged assignment | Proved | `v58-general.json` |
| E5 | General Frechet bounds on \(c\), attained on the asymmetric example | Proved | `v58-general.json` |
| E6 | Both-path premium \(\max(0,157/2500-9\lambda/50)\) at \(40/10\) | Proved | `v58.json` |
| E7 | Revealed-state upper bound on unlimited one-path history | Computer-assisted proof | `v58.json` |
| E8 | Garbling and monotonicity on \([0,1/2]\) | Proved, with finite checks of the constructed laws | `v58.json` |
| E9 | Sufficient breadth interval \([87/1000,157/450)\) | Computer-assisted proof | `v58.json` |
| E10 | Exact lower crossover | Unresolved; bracketed by \((0.086,0.087]\) | `v58.json` |
| E11 | Two-unit limiting regret \((9765-1925\sqrt{17})/12192\) | Proved in the earlier two-unit checkpoint; reproduced numerically here | `two-unit.json`, `v58-desk.json` |
| E12 | Table 2 regrets and displayed actions at capacities 1, 2, 3, 4, 8 and 16 | Independently verified numerical result | `v58-desk.json` |
| E13 | Idling unused at capacities 1–8, 12 and 16 | Independently verified numerical result | `v58-desk.json` |
| E14 | One-unit probes stable under the tested clips | Independently verified numerical result | `v58-desk.json` |
| E15 | Common-shock even-batch premium share \(11/100\) | Proved | `v58.json` |
| E16 | Independent-invoice shares about \(1.599\%\) and \(0.279\%\) | Independently verified numerical result, exact convolution | `v58.json` |
| E17 | Absolute two-unit saving \(0.11048051\) and \(0.1768\) informed windows | Independently verified numerical result | `v58.json` |
| E18 | Asymmetric history premiums \(87/2000\) and \(2987/80000\) | Proved by exact enumeration | `v58.json` |
| E19 | Feldman posterior-leader rule; bounded regret with known permuted laws | Established in prior literature | literature register |
| E20 | Live settlement, capital or profit effect | Unresolved empirical question | not estimated |
| E21 | Keep research code off the production desk | Engineering recommendation | this branch |

## Script map

| Output | Script |
|---|---|
| `research/results/two-clock/v58.json` | `research/scripts/two-clock-v58.py` |
| `research/results/two-clock/v58-general.json` | `research/scripts/two-clock-v58-general.py` |
| `research/results/two-clock/v58-desk.json` | `research/scripts/two-clock-v58-desk.py` |
| Version 5.8 Figure 2 | packed `replication/horizon.csv`, checked by packed `audit.py` |
| Version 5.8 Table 2 | packed `replication/capacity.csv`, independently recomputed by `two-clock-v58-desk.py` |
| Version 5.8 Figure 3 | packed `replication/scaling.csv` |
| Version 5.8 Table 3 and Figure 4 | packed `replication/history.csv` and `history_curve.csv` |

The packed scripts are not vendored. The repository scripts are the independent checks.

## Environment

Python 3.10 or later. Standard library only. No production credentials. No evaluation seeds.
