# Two clocks: capital equivalence before Version 6.0

Private research record. Not a manuscript and not a public performance claim.

Branch: `research/two-clock-capital-equivalence`.
Parent checkpoint: `9263c6cb5c50106d1b3746f0a8bd548c415742ef`.
Frozen manuscript baseline: Version 5.9. The manuscript was not edited. Evaluation seeds 7000–7099 stayed closed.

The proposed float theorem was reconstructed from the sixteen release outcomes. A separate reviewer checker was named in the request and was not among the supplied files. The Version 5.9 pack checker `verify.py` printed `All checks passed.`

## 1. Source hashes

| File | SHA-256 |
|---|---|
| Downloads PDF | `6ceb29c3338fcc91a2ddf996fd344ddb2372b4f9a76920327d5ee9e43d50912f` |
| Pack PDF | `1db3e55127a607cf3e6a26d1de78c06b1cc3de4ec529f7ebd5272ed067d0c9d8` |
| Review pack | `e84f24840fd200a7de3999a74f8ea5713c64b497364d4a16dd49c988cff61c3e` |
| Pack `two_clocks.tex` | `a115ca9c4d19cdcefade2e47aab1d9851b4f43444b88743441c9da8b956b68f3` |

The two PDFs have different file digests and identical extracted text, both 13 pages. The supplied files were not copied into the repository.

## 2. Two-window float theorem

Setting: two windows, divisible flow, shared path shocks, independent paths, symmetric margins from the Version 5.9 table, slack demand `H` in each window, and unit rewards. `K` and `H` may differ. `m = min(K,H)`, `s = |K-H|`.

**Proved.** If the first window deploys `m`, second-window funding is `min(X_C, s + X_R)` when `K ≥ H`, and `min(X_R, s + X_C)` when `K ≤ H`. Both expressions respect the second-window demand cap, because the scarce release count cannot exceed `m ≤ H`.

**Proved.** Some optimal policy deploys `m` in the first window. Adding one unit of deployment raises first-window funding by one and cannot reduce second-window funding by more than one. If `max(a,b)>0`, every optimal policy deploys `m`: the remaining volume can be placed on a path that releases both resources with positive probability.

**Proved.** Under the symmetric independent law, expected second-window funding equals `m/2` minus the reviewer's shortfall `S`. The same shortfall equals the expected positive imbalance after the surplus `s`. The formula is a shortfall relative to `m/2`, the expected release of either clock, and not relative to `m`.

The proposed informed allocation is optimal. It is not always unique. The slope comparison is in `two-clock-capital-proof.md`.

Complete correspondence under the symmetric independent law, with path `B` the lower joint-release path:

- If `m = 0`, throughput is zero.
- If `s > m/2`, every full deployment ties. The second window is limited by the scarce clock, whose release law does not depend on the split.
- If `s = m/2`, an equal split is optimal. It is unique for 40/10 and 30/20, and not unique for `a = 1/2` or `b = 0`.
- If `d ≥ c` and `s < m/2`, allocating `s` to `B` is optimal. At `d = c` and `s = 0`, every allocation from concentration through the equal split ties. If `a = 1/2`, every allocation of at most `s` to `B` ties.
- If `d < c` and `s ≤ m/3`, allocating `(m-s)/2` to `B` is optimal.
- If `d < c` and `m/3 ≤ s ≤ m/2`, allocating `s` to `B` is optimal.
- The uninformed desk always has an optimal equal split. The split is unique at exact balance for 40/10, and not unique for several unequal-capital desks. If `a = 1/2` and `K = H`, every allocation ties for the uninformed desk.

**Proved.** The premium formula `G(K,H) = m g(σ)` follows from the optimal shortfalls. The zero-premium boundaries `K ≤ 2H/3` and `K ≥ 3H/2` are the region `σ ≥ 1/2`.

`K = 0` or `H = 0` gives zero throughput. `a = b` gives a zero premium. Degenerate members of the symmetric family, including `a = 1/2` and `b = 0`, keep the premium formula and enlarge the tie sets.

## 3. Where information is most valuable

These statements are for the two-window symmetric model.

- Absolute premium `G` is zero for `K ≤ 2H/3` and for `K ≥ 3H/2`. A desk can be too lightly capitalised, or too heavily capitalised, to gain from assignment information. The reason is the surplus `s`: once the surplus covers half the deployable volume, the scarce clock alone determines second-window funding.
- At 40/10, `d > 3c/2`, and `G`, `G/K`, `G/H` and `G/V_U` all attain their maxima at `K = H`. The common maximum of `G/H` is `11/100`.
- At 30/20, `0 < d < c < 3c/2`. Absolute `G` and `G/H` peak at `K = 4H/3`, with `G/H = 1/60`. The premium per unit of opening float, `G/K`, peaks at `K = 3H/4`. The relative throughput gain `G/V_U` attains `1/85` at both `3H/4` and `4H/3`.
- At `d = 3c/2`, absolute `G` equals `H/140` throughout `H ≤ K ≤ 4H/3`. The same plateau appears for `G/H`. The ratio `G/K` attains its maximum throughout `3H/4 ≤ K ≤ H`. The ratio `G/V_U` peaks at `K = H`.
- When `0 < d ≤ c`, information is worthless at `K = H` and positive on both sides of balance, inside the open interval `(2H/3, 3H/2)`.

The maximisers of the four quantities differ. The location of one maximum is not the location of another.

## 4. Capital equivalence

**Proved** from the piecewise throughput curves at 40/10 and 30/20. Both value functions are nondecreasing in `K`, constant at `0` when `m = 0`, and constant at `3H/2` for `K ≥ 2H`. They are piecewise linear between the breakpoints `K/H ∈ {0, 1/2, 2/3, 3/4, 1, 4/3, 3/2, 2}`. Targets above `3H/2` are unattainable. Targets at or below `0` need no capital.

At 40/10:

- `V_I(H,H) = 7H/5` and `V_U(H,H) = 129H/100`.
- For `Q = 7H/5`, `K_I* = H` and `K_U* = 49H/38`. The uninformed desk needs `11/38 ≈ 28.95%` more float. The informed desk needs `11/49 ≈ 22.45%` less float.
- For `Q = 129H/100`, `K_U* = H` and `K_I* = 109H/120`. The informed desk needs `11/120 ≈ 9.17%` less float.
- A capital just below each stated level misses the target.

Both absolute capital saving and percentage capital saving are maximised at `Q = 7H/5`. Absolute saving is piecewise linear in the target, and percentage saving is monotone on each linear piece of the inverse, so both maxima occur at a throughput breakpoint. The information-value peak at `K = H` is the capital point that supports that target for the informed desk. The two peaks coincide in this example because the informed desk first reaches `7H/5` at balance.

At 30/20, information saves no capital for the balance target `131H/100`. For `Q = 43H/30`, the informed desk needs `4H/3` and the uninformed desk needs `133H/96`, a saving of `5H/96`. Diversification at exact balance does not make information worthless at every capital level. Off balance, the informed desk uses the mismatch hedge rather than an equal split.

## 5. Recycling

The lag-2 state map `C' = K - m_t + X_R,t` and `E' = H - m_t + X_C,t` holds from the opening desk. An early release returns before the next decision, and a late release returns one window later. The smaller-balance reduction from the equal-resource proof is not assumed. When `K` and `H` differ, cash and exposure remain separate balances.

Exact integer dynamic programming on small desks gives these findings.

- Full deployment and the two-window hedge remain optimal at horizon 2 on the tested desks.
- From horizon 3, the two-window hedge is not always optimal. The smallest counterexample in this pass is 40/10, `K = 4`, `H = 3`, `T = 3`. The same failure appears for the `d = c` and `d = 3c/2` laws on unequal desks.
- At 30/20 and at `d = c`, the two-window premium is zero at `K = H`, but the recycling premium is positive from horizon 3 on the smaller balanced desks and from horizon 4 at `H = 4`. Continuation value depends on more than the two-window shortfall.
- On the tested desks with `K/H = 2/3` or `K/H = 3/2`, the finite-horizon premium stayed zero through horizon 8, including the degenerate law `a = 1/2`, `b = 0`.
- At 40/10 and `K = H = 4`, the average premium per window was about `0.169` at horizon 8, `0.168` at horizon 16 and `0.170` at horizon 32. The premium remains positive. The averages have not settled enough to quote a long-run rate.
- Concentration matches the informed optimum at 40/10 balance and fails on the unequal desks, where the two-window hedge is already not concentration. Equal splitting matched the uninformed integer optimum on the tested desks.
- The relevant reported criterion is the finite-horizon average. No infinite-horizon theorem is claimed.

The reported continuous figure of about 20% more float was not reproduced. On the integer desk `H = 4`, horizon 8, matching the informed 40/10 average requires the uninformed desk to move from `K = 4` to `K = 5`, an extra `25%`. A divisible grid of step `1/6`, horizon 4, gives a different diagnostic: the uninformed desk misses the informed balance target at `K = 7H/6` and first reaches it at `K = 4H/3`. That grid excludes off-grid actions, so the `1/3` gap is not a capital theorem. The continuous-recycling capital claim remains unproved.

Persistent learning is outside this benchmark. A desk that can learn a fixed assignment is not permanently uninformed.

## 6. Limits, integers and interpretation

The `2/3` and `3/2` boundaries are properties of the symmetric independent law. They are not universal.

- Dependent path shocks can change the preferred split. The common-customer probe is a counterexample search, not a replacement theorem.
- Unequal customer and cash margins can leave a positive premium at `K = 3H/2` and at `K = 2H`. In the checked unequal law, concentration remained optimal for the informed desk at those ratios, and the premium was `7/100` and `3/20`.
- A deterministic opposite-release law is solved by matching volumes across paths. The allocation then depends on the joint atoms, not only on `a`, `b` and `c`.

An account-rail path is not a bank. Two paths at one bank can receive different treatment and still share a liquidity constraint.

Whole invoices change odd desks. At 40/10, `K = H = 3`, the informed divisible value is attained, while the uninformed desk loses `1/25` because an equal split is not an integer. Rounding a neighbouring breakpoint is not proved sufficient. The zero-premium ratios `2/3` and `3/2` remained zero on the small integer desks that realise those ratios exactly. Small-desk capital percentages need not equal the divisible percentages.

The model maximises expected throughput under slack deadlines. It does not give the minimum float for guaranteed settlement, an 18-hour promise, 99% reliability, a contribution margin, or a maximum loss. Full deployment is justified here by expiring demand, identical rewards and the two-window objective. A desk may rationally idle capital under a different commitment.

## 7. What Version 6.0 can use

The two-window float comparison and the inverse capital requirement are the results ready for editorial use, with the tie sets and the four distinct maximisers stated. The recycling calculation should stay a bounded diagnostic. The `2/3` and `3/2` boundaries should be stated with the symmetric-law assumption.

## 8. Reproduction

```bash
pnpm research:two-clock:capital
pnpm research:two-clock:capital:smoke
```

Python 3.10 or later is enough for the checks. The figures use matplotlib.
