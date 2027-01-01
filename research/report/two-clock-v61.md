# Two clocks: Version 6.1 research checkpoint

Private research record. The Version 6.0 manuscript was not edited. Evaluation seeds 7000–7099 stayed closed.

Branch: `research/two-clock-v61`.
Parent checkpoint: `6f9e8cfb21903e8e9235a7ad3984a2ad4c33e2ff`.

Claude's `theorem2_dependent_paths.py` and `long_run_cash_saving.py` were not among the supplied files. ChatGPT's `check.py` was run only as a cross-check. The identities below were rebuilt independently.

## 1. Dependent-path float theorem

Setting. Two windows, divisible flow, identical unit rewards, expiring demand `H`, opening cash `K`, exposure limit `H`, one shared shock on each path, and the symmetric Table 2 margins. Write `m = min(K,H)`, `s = |K-H|`, `d = a-b`, and `D = C-R`.

**Proved.** Simultaneous clock exchange sends `(D_A, D_B)` to `(-D_A, -D_B)`. Together with the Table 2 margins, invariance of the imbalance law forces

```
p       r       c/2
r+d     t       r+d
c/2     r       p
```

with `t = 2b - 2r`. The table need not be symmetric about its diagonal when `a ≠ b`. Swapping the physical assignment transposes the table. Those are different operations.

**Proved.** Full first-window deployment remains weakly optimal for any release law. If `max(a,b) > 0`, it is strictly optimal: the both-release event has the marginal probability `a` or `b`, and does not require independent paths.

**Proved.** If the first window deploys `m`, the expected second-window shortfall is

```
S = p(m-s)^+ + (c/2)(|x-y|-s)^+ + r(x-s)^+ + (r+d)(y-s)^+.
```

The identity uses the imbalance events. A zero imbalance may be split arbitrarily between both clocks early and neither clock early. Symmetry of the full sixteen-outcome law under clock exchange is stronger than necessary. Symmetry of the imbalance law is enough.

**Proved.** The prior shortfall is the average of `S` and its coordinate swap. That average is convex and symmetric, so an equal split remains optimal for the uninformed desk.

**Proved.** For `d > 0`, the allocation selected by Version 6.0 Theorem 2 remains optimal. The slope of `S` in the volume sent to `B` is `d` near an equal split, then `d-c`, and it is nonpositive once the lower volume falls to the surplus. The premium is still `G(K,H) = m g(σ)`, because `p` and `r` cancel between the informed and uninformed shortfalls. The boundaries `2/3` and `3/2`, and the peak classification at `d = 3c/2`, depend only on `g` and `m`, so they survive.

**Proved.** The uninformed funding curve is

```
V_U = 3m/2 - p(m-s)^+ - (2r+d)(m/2-s)^+.
```

**Proved.** Independence is unnecessary for Theorem 2 under these assumptions. Proposition 2 is not preserved. Its 40/10 capital numbers use the independent coupling. The dependent table with `p = 0`, `r = 0`, `c = 1/5` and `d = 3/10` gives balance values `V_I = 7H/5` and `V_U = 27H/20`, so the inverse capital requirement changes.

Weakest verified assumptions: Table 2 margins, one shared shock on each path, and invariance of the joint imbalance law under simultaneous clock exchange. Arbitrary dependent path laws are outside the theorem. Unequal customer and cash margins, and a margin-preserving coupling with `P(D_A=+1, D_B=-1) ≠ P(D_A=-1, D_B=+1)`, both break the shortfall formula.

## 2. Optimal ties

**Counterexample, independently enumerated.** The reviewer's 40/10 table, with each zero imbalance split equally between both and neither, has the Table 2 margins and is invariant under simultaneous clock exchange. At `K = 150`, `H = 100`, both `y = 40` and `y = 50` have shortfall zero. The complete informed optimum is the wider interval `y ∈ [25, 50]`. The reviewer's two points are optimal, and they are not the whole correspondence.

Under the generalised law, with `d > 0`:

- If `s ≥ m`, every split is optimal.
- If `m/2 ≤ s < m`, every `y` with `m-s ≤ y ≤ s` is optimal when the surplus coefficients are positive. If `r = 0`, the interval can extend below `m-s`.
- If `s = m/2` and `r = 0`, the informed optimum contains an interval around the equal split. In the checked table that interval is `[m/4, m/2]`.
- If `d = c` and `s < m/3`, the informed optimum is an interval.
- If `a = b`, both desks face the same problem.
- If `a = 1/2` or `b = 0`, zero coefficients enlarge the tie sets.

Uniqueness of the selected informed allocation needs the active coefficients to be strictly positive, in particular `d > 0` and, at the relevant breakpoints, `r > 0` or `c > 0`.

Three statements remain distinct.

- Knowing the assignment has zero value.
- An equal split is optimal for both desks.
- Every split is optimal.

Under the verified assumptions, the first two coincide: the uninformed value is the equal-split value, so a zero premium makes that split optimal for the informed desk as well. Neither statement implies that every split is optimal. At `K = 3H/2` and independent 40/10, the premium is zero and an equal split is optimal, while sending everything to `A` is strictly worse. At `s ≥ m`, every split is optimal. The allocation share is undefined at `K = 0`.

The independent checker compared 3130 allocation cases with the sixteen-outcome values. The largest discrepancy was 0.

## 3. Long-run state and the prior policy

**Proved.** With lag one or two and fixed totals `K` and `H`, free cash plus cash still outstanding equals `K`, and likewise for exposure. After the current send, the late part of the previous cohort has returned, so the next free balances are

```
C' = K - z + X_R,    E' = H - z + X_C.
```

The next smaller balance is `min(C', E')`. Feasible deployment depends on the current pair only through `r = min(C, E)`, once demand is normalised so that `r ≤ 1`. The continuation therefore depends on the pair only through `r`. Separate cash and exposure balances remain a correct state. They are unnecessary once `K` and `H` are fixed. The earlier warning remains relevant to an implementation that updates balances without restoring the known totals. An explicit cash-and-exposure recursion matched the smaller-balance recursion on every checked integer desk, including `K = 4`, `H = 3`.

**Proved.** For the uninformed desk, equal splitting and full deployment are optimal at every finite horizon. The argument does not use 40/10 margins.

1. The terminal value is zero.
2. If the continuation is nondecreasing, concave and 1-Lipschitz in `r`, then for fixed shocks the next smaller balance is a minimum of two affine functions of the two allocations, hence concave. An increasing concave function of a concave map is concave. Expectation preserves concavity. The expected objective is therefore concave in the two allocations.
3. A fresh fair reassignment makes that expectation symmetric. A concave symmetric function on `x+y = z` is maximised at the equal split. Symmetry is a property of the expectation, not of each shock.
4. Under an equal split, increasing deployment by `δ` reduces the next smaller balance by at most `δ`. The current reward rises by `δ`, and a 1-Lipschitz continuation falls by at most `δ`, so the objective is nondecreasing in deployment. Full deployment is optimal.
5. The maximised value remains nondecreasing, because a larger balance only enlarges the action set and the next state does not depend on the unused remainder. It remains 1-Lipschitz, because the extra balance can add at most that much current funding and the continuation cannot overturn a unit loss. It remains concave, because the maximum of a concave reward over `[0, r]` is concave in `r`.

The same induction holds for any exchangeable pair of paths, any within-window cross-path dependence, and any early-or-late release law. It uses fresh reassignment. A persistent assignment can be learned, and the prior then changes. The induction does not by itself identify the long-run average. If the stationary policy is optimal at every finite horizon, and its long-run average exists, that average is optimal for the average-reward criterion: every other policy has finite-horizon average at most the optimal average, whose limit is the stationary gain. For `K > 1`, the prior transition contracts mean distance by `71/100`, so the gain exists and does not depend on the initial balance.

On the checked integer desks, the restricted equal-split full-deployment policy matched the uninformed optimum.

## 4. Informed capital at target 5/8

**Proved.** At `K = H = 1`, the informed 40/10 recursion gives long-run throughput `1/(2-0.4) = 5/8`.

**Proved.** Let `K < 1` and `s = 1-K`. After any send, the next deployable balance is `U = min(K-z+X_R, 1-z+X_C)`, and

```
E[U] = 1 - z/2 - E[(X_C - X_R + s)^+].
```

For independent 40/10 shocks, and for either assignment, the imbalance expectation is at least `z/10 + (18/25)s`. The case division is below. Therefore

```
E[U | history] ≤ K - (3/5)z + (7/25)s.
```

The proposed usable-release bound is valid, and this imbalance argument is the proof used here. Summing and discarding the bounded endpoint terms gives long-run throughput at most `(K + 0.28s)/1.6 = 5/8 - 0.45s < 5/8`. The inequality is loose away from the concentrating balanced action, and it is sufficient. Idling and allocations with more than half the send on `B` are included, because the bound holds for every feasible `z` and `y`.

**Proved.** `K_I*(5/8) = 1`.

The imbalance bound uses the independent 40/10 probabilities. Write `x` and `y` for the two volumes. If the first path is A, the always-nonnegative imbalance events contribute at least `0.06x + 0.36y + 0.54s`. The remaining events are kept only on the region where their imbalance is nonnegative.

- If `x ≤ s` and `y ≤ s`, the retained terms give at least `0.04(x+y) + 0.96s` when `x+y > s`, and exactly `s` when `x+y ≤ s`. Both dominate `0.1(x+y) + 0.72s`, because `x+y ≤ 2s`.
- If `y ≤ s ≤ x ≤ y+s`, the lower bound is `0.06x + 0.04y + 0.94s`. The gap to the target is at most `0.14s`, against a surplus of `0.22s`.
- If `y ≤ s` and `x ≥ y+s`, the lower bound is `0.10x + 0.90s`, and `0.18s ≥ 0.1y`.
- If `x ≤ s ≤ y ≤ x+s`, the lower bound is `0.04x + 0.36y + 0.64s`, and `0.26y` covers `0.06x + 0.08s`.
- If `x ≤ s` and `y ≥ x+s`, the lower bound is `0.40y + 0.60s`, and `0.30y ≥ 0.1x + 0.12s`.
- If `x ≥ s`, `y ≥ s` and `|x-y| ≤ s`, the lower bound is `0.06x + 0.36y + 0.62s`. Then `0.26y ≥ 0.04x + 0.10s`.
- If `y ≥ x+s` with both volumes at least `s`, the lower bound is `0.02x + 0.40y + 0.58s`, and `0.30y ≥ 0.08x + 0.14s`.
- If `x ≥ y+s` with both volumes at least `s`, the lower bound is `0.10x + 0.32y + 0.58s`, and `0.22y ≥ 0.14s`.

The swapped assignment exchanges `x` and `y`. The target is unchanged, so the same division applies after that exchange. The checker also evaluates the inequality on a rational grid for both assignments.

## 5. Continuous-flow certificate

**Proved.** Under equal splitting and full deployment, with `K = 1+s`, the next balance is `F(r) = 1 - max(i r/2, j r/2 - s)`, where `i` and `j` count late beneficiary payments and late cash recoveries. The probability table, in hundredths, is

```
(0,0):4  (0,1):17  (0,2):4
(1,0):17 (1,1):16  (1,2):17
(2,0):4  (2,1):17  (2,2):4
```

**Proved.** A common-shock coupling contracts mean absolute distance by `E[max(i,j)/2] = 71/100`. The limiting expected throughput exists and does not depend on the initial balance.

**Proved.** For any bounded potential `h`, the average of `D(r) = r + E[h(F(r))] - h(r)` equals the long-run throughput, because the telescoping potential vanishes. Hence `min D` and `max D` bound that throughput. The test potential need not solve the Poisson equation.

**Computer-assisted.** An independent integer residual calculation, with `N = 100000`, gives

- at `K = 1.19867`, throughput at most `19531242761323/31250000000000 < 5/8`;
- at `K = 1.19868`, throughput at least `25000062713109/40000000000000 > 5/8`.

The knot grid restricts only the test potential. Branch crossings lie at `s` and `2s`. Preimages of knots on the nonconstant branches are knots. A half-knot audit on coarser grids stayed inside the knot residual range. Therefore

```
1.19867 < K_U*(5/8) ≤ 1.19868.
```

Relative to the uninformed requirement, the informed saving satisfies

```
16.574203% < saving ≤ 16.574899%,
```

which rounds to 16.57%. This is a computer-assisted enclosure at one target. It is not a closed form, and it is not a proof of the maximum saving over all targets.

The reviewer's script printed nearby bounds from a different potential. Those printed decimals were reproduced by that script. The enclosure used here is the independent one.

## 6. Other targets, and the earlier recycling claims

The bounded frontier records prior residual intervals and concentration residual intervals for `K` from 1 to 1.4. Concentration is feasible, so its rate is a lower bound on informed throughput. It is not proved optimal for `K > 1`. On that coarse capital grid, the implied lower bounds on saving do not exceed the certified saving at `Q = 5/8`. That is not a proof that 16.57% is the maximum. A larger saving at another target remains a conjecture.

Claude's 16.58% calculation was described as an integer dynamic programme with interpolation, and the request noted a possible `H = 40`. The script was not supplied, so the grid sizes actually run are unknown.

The earlier percentages use different experiments and different denominators.

- If the informed desk needs 1 and the uninformed desk needs 1.19867, the uninformed desk needs about 19.867% more cash. The informed desk uses about 16.574% less cash. The original approximately 20% extra-float statement matches the first denominator under the long-run model at target 5/8.
- The failure to reproduce 20% on small integer desks does not overturn that long-run comparison. Those desks have a different horizon, an integer constraint, or both.
- The 25% figure at `H = 4` and horizon 8 is an integer finite-horizon comparison.
- The 22.45% figure is the two-window capital saving at the two-window target `Q = 7H/5`. It is not the long-run saving at `Q = 5/8`.

**Counterexample, recomputed.** At `K = 4`, `H = 3`, `T = 3`, the opening allocation of two units to `A` and one to `B` remains optimal, with value `667/100`. After `A` releases only the beneficiary payment and `B` releases only cash, both free balances equal 2. With two windows left, splitting one unit to each path funds `99/25`. Sending both units to `A`, which is the two-window rule for a fresh balanced desk, funds `39/10`. Repeating the current-balance rule gives `16629/2500`. The counterexample shows that the opening rule, applied again to current free balances, can be suboptimal after the first window. It does not show that the opening allocation was wrong, and it does not overturn the prior-desk policy.

## 7. Reproduction

```bash
pnpm research:two-clock:v61
pnpm research:two-clock:v61:smoke
```
