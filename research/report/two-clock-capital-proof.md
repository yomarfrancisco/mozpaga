# Two clocks: proof note for the two-window float theorem

Private research record. The Version 5.9 manuscript was not edited.

Setting. Two windows, divisible flow, slack demand `H` in each window, identical unit rewards. Path A has joint early-release probability `a` and path B has `b`, with `0 ≤ b ≤ a ≤ 1/2`. Each path follows the symmetric Table 2 law: both resources early with probability `u`, customer only or cash only each with probability `1/2-u`, and neither with probability `u`. Path shocks are independent. A shock is shared by every invoice on that path. Write `α = 1/2-a`, `β = 1/2-b`, `d = a-b` and `c = 2αβ`. Let `m = min(K,H)`, `s = |K-H|` and, for `m>0`, `σ = s/m`. The informed desk knows which path is A. The uninformed desk averages the two assignments equally.

## 1. Funding identities

**Proved.** Suppose the first window deploys `m`. If `K ≥ H`, then `m = H` and the unused cash is `s = K-H`. Second-window funding is `min(H, X_C, s+X_R)`. The customer release satisfies `X_C ≤ H`, so funding equals `min(X_C, s+X_R)`. If `K ≤ H`, then `m = K` and the unused exposure is `s = H-K`. The cash release satisfies `X_R ≤ K ≤ H`, so funding equals `min(X_R, s+X_C)`. Both expressions are at most `H`, so the second-window demand cap is respected.

If `K=0` or `H=0`, then `m=0` and throughput is zero.

## 2. Full deployment

**Proved.** For an arbitrary release law, increasing first-window deployment by one unit raises first-window funding by one. The two second-window resource balances each fall by at most one, so second-window funding falls by at most one. Some optimal policy therefore deploys `m`. The same comparison applies to the uninformed average.

**Proved, strict form when `max(a,b)>0`.** Suppose a policy deploys `δ < m` and path A has `a>0`. Adding the remaining volume to A raises first-window funding by `m-δ`. With probability `a` that path releases both resources, the second-window balances are unchanged, and total funding rises by `m-δ`. In every other outcome total funding cannot fall. Expected throughput therefore rises by at least `a(m-δ)>0`. Every optimal policy deploys `m`.

**Independently verified on the checked desks, not claimed as a separate closed proof.** If `a=b=0`, every path releases exactly one resource. On the enumerated desks the best full deployment still strictly beat every checked partial deployment. The weak statement remains proved.

The full-deployment conclusion uses expiring demand, identical rewards and a two-window throughput objective. It does not say that a desk should commit capital needed for an existing promise.

## 3. Shortfall

Under full deployment the expected release of either clock is `m/2`. The funding identities give

`second-window funding = m/2 - E[(X_C - X_R - s)+]` if `K ≥ H`,

and the cash-exposure swap if `K ≤ H`. Under the symmetric law those two positive imbalances have the same distribution. The shortfall relative to `m/2` is therefore the expected positive imbalance. It is not the shortfall relative to `m`.

Let volume `x` use law `u_x` and volume `y` use law `u_y`, with `x+y=m`. Write `α_x = 1/2-u_x` and `α_y = 1/2-u_y`. The imbalance `X_C-X_R` equals `x` or `-x` only when that path releases one clock, and likewise for `y`. Enumerating the four imbalance directions gives

```
S = α_x α_y (m-s)^+
  + α_x α_y (|x-y|-s)^+
  + 2 u_y α_x (x-s)^+
  + 2 u_x α_y (y-s)^+.
```

The reviewer's formula is the same expression after the larger volume is placed first, which drops the inactive absolute-gap term. The identity was also checked by sixteen-outcome enumeration.

**Proved.** The formula follows from the imbalance events. The enumeration is a check, not the proof.

## 4. Informed slopes

Fix the informed assignment: volume `m-y` on A and volume `y` on B. Then `S` is a convex piecewise-linear function of `y`. Its breakpoints are `s`, `m-s`, `(m-s)/2` and `(m+s)/2`, restricted to `[0,m]`.

The one-sided slope on each open interval is obtained by differentiating the active positive parts. The identities used below are

`2aβ - α = d-c`,
`aβ - bα = d/2`,
`β + b = 1/2`,
`α + a = 1/2`.

### Surplus at least half the deployable volume

If `s ≥ m`, every positive part vanishes and `S=0` for every split. If `m/2 ≤ s < m`, then on `y ∈ [m-s, s]` both volumes lie between `m-s` and `s`, every gap term vanishes, and `S = αβ(m-s)`. Every extra positive part is nonnegative, so this interval minimises `S`. If `0<b<a<1/2`, the extra terms are positive off the interval and the minimiser set is exactly `[m-s, s] ∩ [0,m]`. At `s=m/2` the interval is the singleton `{m/2}`.

### Surplus below half, nondegenerate laws

Assume `0 < b < a < 1/2`, so `α,β>0` and `d>0`.

If `m/3 ≤ s < m/2`, the slopes in increasing `y` are `-α`, `-2bα`, `d`, `2aβ` and `β`. The first two are negative and the rest are nonnegative. The unique minimiser is `y=s`.

If `0 ≤ s < m/3`, the slopes are `-α`, `d-c`, `d`, `d+2αβ` and `β`.

- If `d>c`, the slope is negative up to `s` and positive afterwards. The unique minimiser is `y=s`.
- If `d<c`, the slope stays negative until `(m-s)/2` and is positive afterwards. The unique minimiser is `y=(m-s)/2`.
- If `d=c`, the slope is zero on `[s, (m-s)/2]` and positive afterwards. Every allocation in that interval is optimal.

At `s=0` these statements become concentration on A when `d>c`, the equal split when `d<c`, and every allocation of at most `m/2` to B when `d=c`.

At `s=m/3`, `(m-s)/2 = s`, so the hedge and the surplus allocation agree.

The reviewer's rule is therefore an optimal allocation. It is the unique optimum only in the nondegenerate cases listed above. In particular, `s>m/2` leaves an interval of optima, and `d=c` with `s<m/3` leaves an interval of optima.

### Degenerate laws

These sets follow from the same shortfall after the vanishing coefficients are removed. They were also enumerated.

- If `a=b`, the informed and uninformed problems coincide. An equal split is optimal. At exact balance it is unique when `a<1/2`. Off balance the optimal set is an interval: for `a=b=1/4` and `K/H=3/4`, every `y` from `m/3` to `m/2` ties.
- If `a=1/2`, then `α=0` and `S = β(y-s)^+`. Every `y ≤ min(m,s)` is optimal for the informed desk. At exact balance this forces concentration on A. At `s=m/2` the informed set is `[0, m/2]`.
- If `b=0`, then `β=1/2`. Concentration remains optimal at exact balance when `d>c`. At `s=m/2` the informed set can be larger than the equal split: for `a=2/5` and `K/H=2/3`, every `y` from `m/6` to `m/3` ties.
- If `a=b=0`, the equal split is optimal at exact balance and is unique on the checked grid. Off balance the optimal set is an interval.

`K=0` and `H=0` remain the zero-throughput cases.

## 5. Uninformed allocation

**Proved.** The uninformed shortfall is the average of the two assignments. Each assignment's shortfall is convex in its split, so the average is convex. Swapping the assignment and replacing `y` by `m-y` leaves the average unchanged, so the average is symmetric about `m/2`. A convex symmetric function on `[0,m]` attains its minimum at `m/2`. An equal split is therefore optimal for the uninformed desk.

It is not always unique. The optimal set is a closed interval around `m/2`. Examples, with `H=1`:

- 40/10 at `K=H`: the equal split is unique.
- 40/10 at `K=3/4`: every `y ∈ [1/4, 1/2]` ties.
- 40/10 at `K=7/6`: every `y ∈ [5/12, 7/12]` ties.
- If `a=1/2` and `K=H`, every allocation ties.
- At `s ≥ m/2`, both assignments have the same constant shortfall `αβ(m-s)^+` throughout `[m-s, s] ∩ [0,m]`, and the premium is zero. The equal split is one optimal point, not the only one when `s>m/2`.

## 6. Information premium

Because both desks deploy `m`, the premium equals the uninformed shortfall minus the informed shortfall.

For the equal split and `s < m/2`,

`S_U = αβ(m-s) + 2(aβ+bα)(m/2-s)`.

For the informed desk, the nondegenerate optima give

- `s ≥ m/2`: `S_I = αβ(m-s)^+`,
- `m/3 ≤ s < m/2`: `S_I = αβ(m-s) + 2bα(m-2s)`,
- `s < m/3` and `d ≥ c`: `S_I = αβ(m-s) + αβ(m-3s) + 2bα(m-2s)`,
- `s < m/3` and `d ≤ c`: `S_I = αβ(m-s) + bα(m-s) + aβ(m-3s)`.

Subtracting these expressions gives `G(K,H) = m g(σ)`, with

- `0 ≤ σ ≤ 1/3`: `g(σ) = [dσ + (d-c)^+(1-3σ)] / 2`,
- `1/3 ≤ σ ≤ 1/2`: `g(σ) = d(1/2-σ)`,
- `σ ≥ 1/2`: `g(σ) = 0`.

**Proved.** The piecewise premium follows from the shortfall formulae. The same identity holds for the degenerate laws in the symmetric family, including `a=1/2`, `b=0` and `a=b`. When `a=b`, `d=0` and the premium is zero.

The zero-premium region `σ ≥ 1/2` is exactly `K ≤ 2H/3` or `K ≥ 3H/2`. The mechanism is the surplus: once `s ≥ m/2`, both desks can keep each path's volume inside the surplus band, and second-window funding is then limited by the scarce clock. That clock's release law does not depend on the assignment.

## 7. Where absolute information is most valuable

**Proved**, from the premium formula, for `d>0`.

- If `d > 3c/2`, then `G` decreases on `[H, 4H/3]` and on `[4H/3, 3H/2]`, and `G(K) < G(H)` for `K<H`. The unique maximiser is `K=H`.
- If `d = 3c/2`, then `g(σ) = (d-c)/2` throughout `0 ≤ σ ≤ 1/3`. Absolute `G` equals `H(d-c)/2` throughout `H ≤ K ≤ 4H/3`, and every other capital level gives a strictly smaller premium. The reviewer's plateau is correct, including the endpoint `4H/3`.
- If `0 < d < 3c/2`, then `g` attains its maximum `d/6` at `σ=1/3`. The larger deployable volume at `K=4H/3` makes that point the unique absolute maximiser. The symmetric point `K=3H/4` has the same `σ` but only `m=3H/4`, so its absolute premium is smaller.
- If `0 < d ≤ c`, then `G(H)=0`, while `G(4H/3)=Hd/6>0` and `G(3H/4)=Hd/8>0`. Information is worthless at exact balance and valuable on both sides.

A desk can therefore be too lightly capitalised, or too heavily capitalised, to benefit from assignment information. The conclusion uses the symmetric independent shared-shock law, divisible two-window flow, and the surplus comparison. It is not a statement about guaranteed settlement.

The ratios `G/K`, `G/H` and `G/V_U` need not share this maximiser. On the 30/20 law, absolute `G` and `G/H` peak at `4H/3`, `G/K` peaks at `3H/4`, and `G/V_U` attains the same maximum at both points. On the `d=3c/2` law, `G/K` is maximised throughout `[3H/4, H]`, while `G/V_U` peaks at `H`.

## 8. Throughput and the capital inverse

**Proved.** Increasing `K` cannot reduce feasible deployments, so `V_I` and `V_U` are nondecreasing in `K`. On each interval between

`K/H ∈ {0, 1/2, 2/3, 3/4, 1, 4/3, 3/2, 2}`

the surplus regime is constant and `m` and `s` are linear in `K`. The optimal shortfall is linear in `m` and `s`, so both throughput functions are piecewise linear. They equal `0` at `K=0` and `3H/2` for every `K ≥ 2H`. Targets above `3H/2` are unattainable; the inverse capital is then infinite. Targets at or below `0` need no capital.

The inverse capital is the first capital at which the piecewise-linear throughput reaches the target. Absolute saving `ΔK(Q,H)` is therefore piecewise linear in `Q`, and its maximum occurs at a throughput attained at one of the capital breakpoints of either desk.

On a piece where both inverses are linear, `K_I/K_U` has a derivative of constant sign. Percentage saving is therefore monotone on each piece, and its maximum also occurs at one of those throughput breakpoints.

At 40/10 the breakpoint comparison gives a maximum absolute saving `11H/38` and a maximum saving fraction `11/49`, both at `Q=7H/5`. At that target `K_I*=H` and `K_U*=49H/38`. At `Q=129H/100`, `K_U*=H` and `K_I*=109H/120`. A capital smaller than the stated inverse misses the target because throughput is strictly increasing on the relevant piece.

At 30/20 the balance target `131H/100` has zero capital saving. The maximum saving is `5H/96`, at `Q=43H/30`, where the informed desk needs `4H/3` and the uninformed desk needs `133H/96`. Diversification at exact balance does not make information worthless at every throughput target.

The information-value peak and the capital-saving peak answer different questions. At 40/10 they meet because the informed desk first reaches `7H/5` at the same capital that maximises `G`. At 30/20 the absolute premium peaks at `4H/3`, and the capital saving peaks at the throughput which the informed desk first reaches at that same capital. The coincidence is a feature of these piecewise curves, not an identity between `G` and `ΔK`.
