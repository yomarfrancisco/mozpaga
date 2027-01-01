# Two clocks: capital-equivalence evidence register

| ID | Finding | Classification | Record |
|---|---|---|---|
| C1 | Full-deployment funding identities for `K ≠ H` | Proved | `two-window.json` |
| C2 | Reviewer shortfall equals `m/2` minus expected second-window funding | Proved | proof note |
| C3 | Proposed informed allocation is optimal, with recorded ties | Proved | proof note |
| C4 | Equal split is optimal for the uninformed desk, and not always unique | Proved | proof note |
| C5 | Piecewise premium `m g(σ)` | Proved | proof note |
| C6 | Absolute premium vanishes for `K ≤ 2H/3` and `K ≥ 3H/2` under the symmetric law | Proved | proof note |
| C7 | 40/10 absolute and relative peaks at `K = H` | Proved for absolute `G`; relative peaks checked on the piecewise curves | proof note |
| C8 | 30/20 absolute peak at `4H/3`; `G/K` peak at `3H/4` | Absolute peak proved; relative peaks checked on the curves | proof note |
| C9 | `d = 3c/2` absolute plateau on `[H, 4H/3]` | Proved | proof note |
| C10 | 40/10 capital examples `49/38` and `109/120` | Proved | `two-window.json` |
| C11 | 40/10 capital saving maximised at `Q = 7H/5` | Proved | breakpoint inverse |
| C12 | 30/20 capital saving positive off the balance target | Proved | breakpoint inverse |
| C13 | Two-window hedge fails on a recycling desk at `K = 4`, `H = 3`, `T = 3` | Counterexample | `recycle.json` |
| C14 | 30/20 recycling premium positive at balance after horizon 2 | Counterexample | `recycle.json` |
| C15 | About 20% continuous-recycling capital saving | Not reproduced | `recycle.json` |
| C21 | Divisible recycling grid of step `1/6`, horizon 4, 40/10 | Independently verified numerical result | `recycle.json` |
| C22 | Two-window zero premium at balance fails under recycling for 30/20 and `d=c` | Counterexample | `recycle.json` |
| C16 | Unequal margins leave a premium at `K = 3H/2` | Counterexample | `two-window.json` |
| C17 | Odd uninformed desk loses `1/25` at `K = H = 3` | Independently verified numerical result, exact | `two-window.json` |
| C18 | Assemble-to-order complementarity and bandit identification | Established in prior literature | literature note |
| C19 | Reliability, guarantee or profit capital | Unresolved empirical question | not estimated |
| C20 | Keep this work off the production desk | Engineering recommendation | this branch |

## Script map

| Output | Script |
|---|---|
| `research/results/two-clock/capital/two-window.json` | `research/scripts/two-clock-capital.py` |
| `research/results/two-clock/capital/recycle.json` | `research/scripts/two-clock-capital-recycle.py` |
| `research/figures/two-clock-capital/figure-a.pdf` | `research/scripts/two-clock-capital-figures.py` |
| Figure B and Figure C | same figure script |

Figure A is the capital value of information. The curves are the closed premium, and the markers are the same sixteen-outcome values at the labelled capital ratios. Figure B is the minimum float for a throughput target. Figure C is one optimal informed share on the lower path. The shaded regions mark capital ratios at which every split is optimal. No recycling figure is proposed for the main text.

## Environment

Python 3.10 or later. The checks use the standard library. The figures use matplotlib. No production credentials. No evaluation seeds.
