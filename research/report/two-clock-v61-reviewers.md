# Two clocks: comparison with the Version 6.0 reviewer calculations

Private research record.

## Supplied material

| Item | Status |
|---|---|
| Version 6.0 manuscript and review pack | Read. Pack `verify.py` printed `All checks passed.` |
| ChatGPT `Two_Clocks_v6_0_Independent_Check.zip` | Read. `check.py` printed `PASS`. |
| Claude `theorem2_dependent_paths.py` | Not supplied. Not run. |
| Claude `long_run_cash_saving.py` | Not supplied. The described `H = 40` grid was not observed. |

## Dependent paths

ChatGPT's sign table is the imbalance table implied by the margins and simultaneous clock exchange. The proposed shortfall formula matched the sixteen-outcome enumeration on every checked law. The tie at `y = 40` and `y = 50` holds. The complete optimum is wider: every allocation from 25 to 50 ties.

The generalisation removes independence from Theorem 2. It does not preserve the independent 40/10 capital inverse.

## Long-run certificate

The reviewer's transition, late-path table and contraction coefficient `0.71` were rebuilt from the release pairs. The residual argument is valid. An independent integer calculation separates target `5/8` at the same two capital values. The printed reviewer decimals belong to the reviewer's potential. The independent bounds are recorded in `certificate.json`.

The saving interval uses the certified capital interval. Rounding to 16.57% is correct. The strict statement is `1.19867 < K_U*(5/8) ≤ 1.19868`.

## Claims not accepted as stated

- The reviewer tie note is incomplete.
- Finite-horizon optimality of the prior policy does not by itself prove average-reward optimality. The connection needs existence of the long-run average, which the contraction supplies for `K > 1`.
- The informed lower-bound sketch is sufficient, but the usable-release wording was replaced by an imbalance proof.
- No global maximum saving is established.
