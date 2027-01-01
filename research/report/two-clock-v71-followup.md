# Version 7.1 follow-up: observation, threshold, residuals, and Theorem 4

Private research note. The Version 7.0 manuscript was not edited. The earlier Figure 3 recommendation is corrected below.

The reserve-and-probe construction examined here is the one left open by the checkpoint. When the smaller free balance is positive, the desk withholds a reserve `ε`, deploys `min(r, 1−ε)`, and places a positive probe on both paths. The claim under test is that this construction attains the both-path information value as the reserve and the probe vanish.

Two information benchmarks have to be kept apart.

- Deployed-window benchmark: both path outcomes are observed if and only if the current send is positive.
- Strong benchmark: both path outcomes are observed in every window, including a window in which nothing is sent.

A payment reveals a path only when that path receives a positive allocation. The strong benchmark is outside the payment model.

## 1. Reserve-and-probe construction

**Disproved for the strong benchmark. Not established as an improvement on the deployed-window benchmark.**

A zero send reveals nothing. After the free balance reaches zero, the reserve-and-probe construction observes nothing in that window. The strong benchmark still reveals both outcomes. The two values therefore need not agree, and the computed estimates do not agree. At `K = 1.127` and `λ = 0.10`, the unit-grid physical full-deployment estimate is `0.624625` and the strong estimate is `0.625082`. Reducing the reserve from `10^−3` to `10^−6` leaves the physical reserve estimate near `0.62440` on the coarse grid. The gap does not close.

The reserve is also unnecessary for the deployed-window comparison. On the unit grid, the original solver, the solver that forces a positive probe, and the solver that reveals both paths exactly when the send is positive all return `0.624625`. A physical reserve of `10^−5` returns `0.624624`, slightly lower. On a coarse grid that also allows partial deployment, the estimated rate equals the full-deployment rate, `0.622817`. That grid is too coarse to certify optimality. It does not show a gain from idling.

The useful continuum statement is narrower. For every finite horizon, a probe of size `δ` can imitate a deployed-window action that left one path unused. The immediate send is unchanged. The next smaller balance changes by at most `δ`. The horizon-`T` value changes by at most a constant times `T^2 δ`, because the `T`-window value changes by at most `T` per unit of balance away from the empty-window boundary. Letting `δ` tend to zero, the finite-horizon physical supremum equals the deployed-window value. An optimal physical policy need not exist, because the best probe may be driven to zero while a zero allocation reveals nothing.

That finite-horizon bound does not by itself pass to average reward. The grid calculation is the average-reward evidence: vanishing probes already available to the original solver attain the deployed-window estimate. They do not attain the strong estimate.

The reviewer grid is a different object. Its lowest state is `10^−5`, and a smaller next balance is lifted back to that floor. On that grid every state sends a positive amount, so physical observation and strong observation return the same rate, `0.624905` on the coarse grid. The reviewer residual therefore estimates the strong benchmark. It does not estimate a desk that can be empty.

## 2. Minimum informative size

**Finite-horizon bound proved. Average-reward capital shift not certified.**

Fix a horizon `T`. Suppose a path is observed only when its allocation is at least `τ`, and a smaller positive allocation is permitted but uninformative. Relative to costless observation, the threshold desk can copy a costless action whenever the free balance is at least `2τ`, by raising a smaller probe to `τ`. The allocation change is less than `τ`. Over `T` windows the funding difference from those perturbations is at most `T^2 τ`. In a window with free balance below `2τ`, both paths cannot be observed. Each such window can cost at most the remaining horizon. If `N_T` is the number of those windows in which the costless policy observed both paths,

```
0 ≤ W_T^costless − W_T^τ ≤ T^2 τ + T E[N_T].
```

The same comparison applies to the deployed-window benchmark after the costless value has been substituted. The bound grows with `T`, so dividing by `T` does not produce an average-reward bound of order `τ`.

If allocations between `0` and `τ` are infeasible, the action set is smaller as well. The threshold value cannot exceed the permitted-but-uninformative value. The two experiments remain distinct.

A whole-unit desk gives a positive gap. With `K = 5`, `H = 4`, horizon 6, belief grid `1/6` and minimum informative send 1, the costless and threshold values are both `16.25407`, because every positive send already meets the threshold. The deployed-window benchmark is `16.25500`. The gap is `0.000927`. Free observation of an unused path is worth more than a payment that must actually be sent. On `K = 10`, `H = 8`, horizon 4, raising the threshold from 1 to 2 lowers the value by `0.000752`. These are exact values on the stated discretisation. They are not continuum capital requirements.

At the published switching capital, the earlier simulation remains the long-run diagnostic. With smaller payments permitted but uninformative, throughput at `K = 1.1298` and `λ = 0.10` fell from `0.62504` to `0.62435` when `τ/H = 0.05`. The capital crossing under that threshold was not reoptimised.

## 3. Floating-point residual

**Independently verified numerical result. The last printed digit is not reproduced.**

The reviewer iteration in float64, stopped by the archive rule, gives the band

```
K = 1.127:  0.6250806834301522 to 0.6250810415341324
K = 1.128:  0.6252139246867215 to 0.625214289630659
```

Rounded to ten decimal places, those bands are `0.6250806834` to `0.6250810415`, and `0.6252139247` to `0.6252142896`. The reviewer’s printed endpoints are higher by about `7×10^−11` to `1.1×10^−10`. Neighbouring iterates do not produce the printed endpoints. Recentering the relative value function changes the endpoints only near `10^−15`.

The printed band is an early-stop residual interval, not the converged gain. After 400 iterations the `K = 1.127` residual span has collapsed and the gain is `0.6250808289`. Every one of these numbers is above `0.625`. The comparison with the target does not depend on the last digit. The earlier checkpoint statement that the residuals reproduced exactly was too strong for that digit. No float64 instability was found that moves the band across `0.625`.

The interpolation index uses truncation toward zero, which agrees with the floor on these nonnegative coordinates. No index mismatch was required to explain the residual.

## 4. Theorem 4, from bounded shortfall to equal capital

**Proved analytically, for the liminf capital requirement.**

Fix `K` and `H`, and set `m = min(K, H)`. The ranking is fixed and unknown, with even prior odds. Shocks are independent across windows. Given the ranking, the two paths are conditionally independent. The informed desk knows the ranking. The learner uses the informed allocation for the ranking it currently finds more likely, and sends the whole smaller free balance.

The informed finite-horizon value is nondecreasing in the free balance and changes by at most the horizon when the balance changes by one. The learner and the informed rule send the same amount when the learner is wrong, so the immediate rewards agree. The two possible next balances differ by at most `m`. The one-window shortfall is therefore at most `m`. A window with free balance zero adds nothing. An empty window also produces no observation, so the deployment count, not the calendar count, controls learning.

Each informative deployment multiplies the Bhattacharyya overlap by at most

```
β = 2√(ab) + √((1−2a)(1−2b)).
```

Seeing both paths cannot raise the overlap, because the joint overlap is the product of the path overlaps. After `k` deployments the probability of acting on the wrong ranking is at most `β^k / 2`. Summing the geometric series, the expected cumulative shortfall through every horizon is at most

```
R = m / (2(1−β)).
```

At 40/10, `β = 0.8` and `R = 2.5 m`. The same argument applies when `K ≠ H`.

Let `S_T^L` and `S_T^I` be cumulative funding. Then

```
E[S_T^I] − R ≤ E[S_T^L] ≤ E[S_T^I].
```

The right-hand inequality holds because the informed desk may ignore the ranking and copy the learner. Divide by `T` and take the limit inferior:

```
liminf E[S_T^L]/T = liminf E[S_T^I]/T.
```

Define the capital requirement of a desk by

```
K^*(ρ) = inf{ K : liminf E[S_T]/T ≥ ρ }.
```

The two desks have the same liminf rate at every cash level, so they have the same requirement. If one average rate converges, the other converges to the same limit. A single non-anticipating infinite-horizon policy is what the learner uses. The argument does not compare a different optimal policy at each horizon.

A whole-unit check at `K = 4`, `H = 3` stays inside the bound. The shortfall is `0.136`, `0.123`, `0.122` and `0.122` at horizons 4, 8, 12 and 16, against the bound `7.5`. The average gap falls from `0.034` to `0.0076`. This check uses a belief grid. It is not the proof.

The exact two-unit limit remains `(9765 − 1925√17)/12192 ≈ 0.149936160653`. The concentrating learner’s limit remains `25/96`.

## 5. Corrected Figure 3

**The previously corrected curve is not justified. The published curve remains an estimate.**

The curve previously recommended as the correction, about `1.1264` at `λ = 0.10`, is the capital crossing of the reviewer grid and of the strong benchmark. Both observe as if an empty window did not occur. That crossing is not the minimum capital of a desk that learns only from payments it sends.

Physical simulation of the extracted policies, 20,000 windows and seeds 3, 9, 15 and 21, gives a different picture. At `λ = 0.10` the reviewer policy’s mean throughput is `0.62488` at `K = 1.1264` and `0.62495` at `K = 1.127`. It is `0.62508` at `K = 1.128`. The original extracted policy’s mean is `0.62498` at `K = 1.1296` and `0.62510` at `K = 1.1305`. The reviewer policy can simulate a lower crossing than the extracted original policy. Those means are not a certificate, and they do not support `1.1264`.

The published Figure 3 curve remains the full-deployment estimate of the payment model. At `λ = 0.10` the fine-grid estimate is `1.1296`. It is not a certified minimum. A manuscript figure should keep that estimate, state that interior points have no certified error bound, and should not replace it with the strong-observation curve.

## Classification

| Claim | Classification |
|---|---|
| Reserve-and-probe attains observation in empty windows | Counterexample |
| Vanishing probes attain the deployed-window value on each finite horizon | Proved analytically |
| Average-reward equality with the deployed-window benchmark | Independently verified numerical result |
| Minimum-size finite-horizon bound | Proved analytically |
| Whole-unit gap from a positive informative minimum | Independently verified numerical result |
| Reviewer residual band above `0.625` | Independently verified numerical result |
| Reviewer’s last printed residual digit | Not reproduced |
| Theorem 4 liminf capital passage | Proved analytically |
| Corrected Figure 3 at `1.1264` | Not justified |
| Simulated reviewer crossing below the original extracted policy | Independently verified numerical result, not a certificate |
