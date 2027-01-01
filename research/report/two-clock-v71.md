# Two clocks: Version 7.1 research checkpoint

Private research record. The Version 7.0 manuscript was not edited. Evaluation seeds 7000–7099 stayed closed. All numerical results are synthetic.

Branch: `research/two-clock-v71`.
Parent checkpoint: `3edc26891bdfb3237f515d87db99d76a34c157ec`.
Evidence commit: [`6edf39ee4e68965604d04e1198c30015e72e4803`](https://github.com/yomarfrancisco/mozpaga/commit/6edf39ee4e68965604d04e1198c30015e72e4803).

Pinned files:

- [Verification note](https://github.com/yomarfrancisco/mozpaga/blob/6edf39ee4e68965604d04e1198c30015e72e4803/research/report/two-clock-v71.md)
- [Theorem register](https://github.com/yomarfrancisco/mozpaga/blob/6edf39ee4e68965604d04e1198c30015e72e4803/research/report/two-clock-v71-theorems.md)
- [Figure 3 diagnosis](https://github.com/yomarfrancisco/mozpaga/blob/6edf39ee4e68965604d04e1198c30015e72e4803/research/report/two-clock-v71-figure3.md)
- [Math checks](https://github.com/yomarfrancisco/mozpaga/blob/6edf39ee4e68965604d04e1198c30015e72e4803/research/scripts/two-clock-v71-math.py)
- [Switching checks](https://github.com/yomarfrancisco/mozpaga/blob/6edf39ee4e68965604d04e1198c30015e72e4803/research/scripts/two-clock-v71-switch.py)
- [Figure](https://github.com/yomarfrancisco/mozpaga/blob/6edf39ee4e68965604d04e1198c30015e72e4803/research/figures/two-clock-v71/figure3-comparison.pdf)
- [Reviewer package](https://github.com/yomarfrancisco/mozpaga/blob/6edf39ee4e68965604d04e1198c30015e72e4803/research/review/two-clock-v71/two-clock-v71-reviewer.zip)

The Version 7.0 archive is preserved unchanged in `research/baseline/two-clock-v70`. Independent checks do not import the archive programs.

## Baseline

The review zip, manuscript PDF and Version 6.1 supplement match the supplied hashes. Every file in `SHA256SUMS.txt` matches. `python3 verify.py` completed in 70.5 seconds and printed `All checks passed.` Python 3.10.16 and NumPy 1.25.2 were used.

The archive programs remain the object under review. Their own assertions are recorded in `research/results/two-clock/v71/baseline.json`.

## Theorem 1

**Proved analytically, with independent enumeration.** Under sign symmetry, identical separate clocks and a ranking reversal that transposes the path law, the posterior mixture of the sixteen outcomes gives the shortfall in equation (2). The belief enters only through `δ = d|2q−1|` and the complementary coefficient. The stated allocation is optimal on the checked rational beliefs, including values other than 0.5, 0.6, 0.8 and 1, and on the named boundaries.

The gain formula depends on `δ` and `c`. It does not depend on the remaining coupling parameters. Replacing the path difference while letting `c` change does not preserve the premium. For independent paths, difference 0.18 gives `c = 7/125`, not the 40/10 value `2/25`. A dependent law with difference 0.18 and `c = 2/25` is feasible, so the equivalent smaller-difference environment can exist. It is not automatic for every smaller difference.

The four claims are distinct.

- At `q = 1/2`, ranking knowledge has zero incremental value and an even split is optimal.
- The dependent 40/10 table at `K = 3H/2` has an optimal interval from 25 to 50 on a one-unit grid. The even split is optimal. Not every split is optimal.
- Which resource binds is an outcome statement. It is not the same as a zero premium.

**Counterexample.** Take `K = 60`, `H = 100`, full deployment, every cash unit back early and no beneficiary paid early. The next balances are cash 60 and exposure 40. Exposure binds, although `K/H = 3/5` is below `2/3`. The sentence “cash is always the blocker” is false.

Replacement wording: Outside `2/3 ≤ K/H ≤ 3/2`, the information premium is zero. That range does not say which resource binds in a realised window.

**The hedge is the gap** holds only when `δ ≥ c` and `σ < 1/2`, and only as one optimal allocation. If `δ = c` and `σ < 1/3`, a whole interval can be optimal. If `δ < c` and `σ < 1/3`, the weaker path receives `(m−s)/2`, not the gap. If `σ ≥ 1/2` or `δ = 0`, the even split is optimal. Ties remain possible when a coefficient vanishes.

## Theorem 2

**Proved analytically for the stated domain, and checked on the independent 40/10 law.** The uninformed funding formula is the Version 6.1 expression with `κ − p = 2r + d`. On `H ≤ K ≤ 3H/2` its slope is `κ = 1 − a − b − c − p`. The denominator is positive because `κ − p ≥ d > 0`. The solution of equation (4) does not exceed `3H/2`, because `d − c ≤ κ`. The informed value is strictly increasing below `H`, so the target `(1+a)H` is not reached with less than `H`.

At `d = c` the same algebra returns `K_U* = H`. The printed theorem assumes `d > c`, because otherwise the informed desk need not prefer concentration at balance. The formula uses the same coupling quantities as Theorem 1, so it is not limited to independent paths. The numerical maxima below are limited to independent 40/10 paths.

Independent 40/10 results:

- At `Q = 140`, `H = 100`, `K_I* = 100` and `K_U* = 49/38 × 100 = 128.947368…`. The uninformed desk needs 28.95% more cash. Starting from the uninformed requirement, the saving is `11/49 = 22.45%`.
- At `Q = 129`, the requirements are `109/120 × 100 = 90.833…` and 100. The saving is 9.17%.
- The largest absolute saving is `11/38 H` and the largest proportional saving is `11/49`, both at `Q = 7H/5`. These maxima were checked on the independent 40/10 knots and a denser target grid. They are not claimed for other release laws.

The abstract’s 128.9 is a rounded form of 128.95. Table 1 and the surrounding text use 128.95.

## Theorem 3

**Proved analytically for exogenous two-window records, with the cash formula checked by inversion.** The record is observed before the current batch. The ranking may switch between batches. A longer record refines a shorter one, so its value cannot fall. The result assumes the recorded path was fixed in advance. It does not cover observations selected by routing.

Parts (a) to (d) follow from the gain formula, the switching bound `|2P−1| ≤ |1−2λ|`, and the forgetting argument under `0 < b < a < 1/2`. Every single-path outcome then has positive probability under both types. The printed forgetting bound uses the correct factor for `|2P−1|`. The prose sentence that a belief moves at most a quarter as fast as its log-odds is looser than the bound that is actually used.

Part (e) is correct whenever the candidate is at most `4H/3`. On that interval the funding increment is `κs + [δ̄ s + η̄(H − 3s)]/2`. Setting it equal to the informed balance premium gives the printed formula. Every Table 1 value lies below `4H/3`, and inversion matches the closed form.

The candidate can be completed on the next interval. For `4H/3 ≤ K ≤ 3H/2`,

```
K_h*/H = 1 + (Q/H − V_U(H)/H − δ̄/2) / (κ − δ̄),
```

provided `κ > δ̄` and the solution lies in that interval. For the informed balance target `Q = (1+a)H`, this is

```
K_h*/H = 1 + (d − c − δ̄) / (2(κ − δ̄)).
```

The two pieces agree at `4H/3`. Beyond `3H/2` the information premium is zero, so any remaining gap is the uninformed gap. In the independent 40/10 case the uninformed desk reaches 1.44 only at `K/H = 53/38`, and the second piece matches direct inversion. The same second piece also matches a record: at switching probability `0.4` and target `36/25`, one observation requires `119/86`, above `4/3`, while the first-piece formula returns `274/199`. Table 1 itself does not need the extension.

A test at balance can miss value. At `λ = 0.4`, balance information is worthless, while the cash requirement for 140 is 127.64. That comparison reproduced.

One stable observation lowers cash from 128.947368… to 118.75. It captures `35.23%` of the cash advantage of perfect information. The cash reduction relative to the uninformed requirement is `7.91%`. Those are different fractions.

## Table 1 and rounding

**Independently verified numerical result.** The finite-history entries reproduced: 118.75, 116.76, 110.27 and 103.81 for a stable ranking, and the printed switching rows.

The archive’s 12-event bracket at `λ = 0.05` is 115.9835506905478 to 115.98841990905494. The endpoints round to 115.98 and 115.99. A width below 0.01 does not certify the printed 115.99.

The 16-event bracket is 115.98543549549294 to 115.98574039890272. Both endpoints round to 115.99. Adaptive certification stops when both rational endpoints round to the same displayed hundredth. It certifies 115.99 after 14 observations, 120.22 after 8, 124.09 after 4, and 127.64 after 1. Exact endpoints are stored in `math.json`.

The printed two-decimal unlimited values are the correctly rounded values. The archive’s width test did not establish that fact at `λ = 0.05`.

## Theorem 4

**The cumulative bound is supported under the stated learner, with gaps in the written proof.** The learner follows one non-anticipating rule: each window, use the informed policy for the ranking that is currently more likely. The bound `R_T ≤ m / (2(1−β))` is a bound on that policy’s cumulative shortfall, counted over deployments. Empty windows add neither funding nor information. `β = 0.8` at 40/10, so the coefficient is 2.5.

The written proof is incomplete in four places.

- Lemma 1 gives full deployment when the ranking is known. The learner uses that rule for the more likely ranking, which is the intended policy. The lemma does not cover a desk whose routing changes future observations under switching.
- The one-step loss is bounded by `m` only after the continuation is shown to be 1-Lipschitz. The printed induction is a sketch.
- The overlap argument uses the marginal law of the observed path. Dependence between paths does not raise the overlap of a larger observation set, but the manuscript does not say that the paths are conditionally independent.
- Bounded cumulative shortfall makes the learner’s long-run average equal the informed average at the same cash, when those averages exist. Equality of minimum cash requirements also needs the informed rate to be the best rate at that cash, and a criterion that covers processes whose averages are defined by a limit. The manuscript states the cash conclusion without that definition.

The theorem constructs one infinite-horizon learner. It does not merely compare finite-horizon optimal values. It also does not prove that this learner is optimal among learning policies.

The exact two-unit limit remains `(9765 − 1925√17)/12192 ≈ 0.149936160653`. The concentrating learner’s limit is `25/96`. These are different numbers. The supplement recursions were rechecked at the closed form.

## Figure 3

Correction. The both-path crossing is the reviewer-grid estimate. That grid does not represent an empty window. The follow-up note withdraws it as a replacement for Figure 3. The published curve remains the full-deployment estimate.

**The published curve reproduces as a numerical estimate. It is not a certificate, and it is not the lowest feasible capital.**

The archive solver converges on the published coarse point: 47 iterations, residual span below `2×10^−7`, average-reward estimate 0.625009 at `K = 1.1298` and `λ = 0.10`. The default archive check reruns only two switching rates. The independent coarse frontier matches the printed coarse column to about `0.0001`. The independent fine grid reproduces the published fine crossings at `λ = 0.10`, `0.20` and `0.50`: `1.129609`, `1.165190` and `1.198721`, which round to `1.1296`, `1.1652` and `1.1987`. Every recorded solve reached the residual tolerance before the iteration cap.

The reviewer’s residuals reproduce exactly on the stated grid. At `λ = 0.10`, `K = 1.127`, the residual range is 0.6250806834 to 0.6250810415. At `K = 1.128` it is 0.6252139247 to 0.6252142896.

The modified policy is feasible as a physical rule: it never sends more than the free balance, and both paths receive a positive allocation when it deploys. The restricted state grid is not closed. In simulation the free balance falls below `ε = 10^−5` while remaining positive. Mapping those states back to `ε` is a numerical change, not a property of the model.

Paired simulation at `K = 1.127` and `λ = 0.10` separates the mechanisms.

- The original solver and the same solver with zero probes forbidden have the same Bellman estimate, 0.624625. Vanishing probes are already available, and the original optimiser already uses them on almost every deployed window.
- The reviewer policy and the exogenous both-path policy have Bellman estimates 0.625081 and 0.625082. In twelve paired simulations their throughputs differ by about `0.000004`. Both exceed the original policy by about `0.00044`.
- The reviewer policy idles only about `10^−6` per window. Larger deliberate reserves reduced throughput in the fixed-allocation diagnostic. The gain is continued observation, including windows in which the original policy hits a zero free balance, rather than material idling.
- Exogenous observation during an empty window is stronger than the payment model. A zero send produces no paired outcome. In these runs the exogenous and reviewer throughputs nevertheless agree, so empty-window observation is not the measured source of the gap.

At `λ = 0.10`, the original Bellman crossing is 1.1298 and the exogenous or reviewer crossing is 1.1264. At `λ = 0.20` the corresponding estimates are 1.1653 and 1.1636. At `λ = 0.50` the estimates coincide at 1.1987. These are numerical estimates. Simulation means sit within a few ten-thousandths of 0.625 and do not certify the crossing.

The coarse unrestricted programme, which allowed partial deployment, produced throughput estimates near 0.621 at `K = 1.13`. That grid is too coarse to identify an optimum. It is recorded as an unsuccessful coarse estimate, not as evidence that idling raises throughput.

A whole-unit desk with `K = H = 2`, switching probability `0.10` and horizon 6 gives a different check. Allowing idle units did not raise the unknown-ranking value, `7.561`. Knowing the ranking raised it to `7.947`. Seeing both paths exogenously raised it to `7.621`. On that indivisible desk, a one-unit probe is not a vanishing probe.

## Costless observation

**Conjecture, partly supported and partly limited.** If every positive send reveals the path outcome, a desk that keeps a strictly positive free balance and places a vanishing probe on both paths can obtain the same paired observations as a policy that is guaranteed both outcomes whenever it deploys. The funding loss of a vanishing probe can be made small. The original Figure 3 solver does not attain that observation rate, because it sometimes reaches a zero free balance and then observes nothing.

The supremum of the endogenous problem can approach the value of a model that observes both paths on every deployed window. It need not equal a model that reveals both outcomes even when nothing is sent. An optimal policy may fail to exist if the action set requires a strictly positive probe, because the probe size can be driven to zero. Closing the action set at zero changes the observation kernel, which is discontinuous at a zero allocation.

This does not by itself produce a certified Figure 3. It does explain why a both-path estimate can lie slightly below the published full-deployment estimate.

## Positive observation threshold

**Independently verified numerical diagnostic.** Payments at or below `τ` were permitted and uninformative. The infeasible-small-payment experiment was not separately optimised.

At fixed `K = 1.15`, raising `τ/H` from 0 to 0.05 reduced the two-path observation frequency, from about 0.96 to 0.92 at `λ = 0.05`, while throughput changed by less than 0.001. This fixed-capital diagnostic does not show that the minimum cash requirement is unchanged.

At the published capital `K = 1.1298` and `λ = 0.10`, the same forced-probe policy simulated throughput `0.62504` with no threshold and `0.62435` at `τ/H = 0.05`. Two-path observation fell from `0.959` to `0.802`. The reviewer reserve policy at that capital still simulated `0.62532` with no threshold. A positive observation threshold therefore reduces the both-path advantage. The capital crossing under the threshold was not reoptimised. A production minimum payment was not assumed.

## Theorem 5

**Computer-assisted certificate, independent of Figure 3.** The archive certificate still gives rate at most 0.624999769 at `K = 1.19867` and at least 0.625001567 at `K = 1.19868`. The fair-redraw enclosure `1.19867 < K* ≤ 1.19868` and the 16.57% saving do not use the switching solver.

The lower bound `K* ≥ 1` uses knowledge of today’s ranking. The upper bound uses an even split, whose law does not depend on the ranking under the symmetric margins. The fair-redraw lower bound applies when only the past is known.

“An unstable ranking costs cash in every window” is too strong. At `λ = 1` the ranking reverses every window and is perfectly predictable once it has been identified. A simulation of the known-ranking policy at `K = 1` and `λ = 1` produced throughput 0.6249 over 20,000 windows. Instability is not the same as unpredictability.

**Proved analytically, with the stated qualification.** Among exogenous ranking processes, and for a desk that does not observe today’s ranking before routing, independent fair redrawing is a worst case for the long-run target `5/8` on independent 40/10 paths. Any such desk can ignore the past and split evenly, attaining the even-split rate. Fair redrawing makes the past useless, and the manuscript’s concavity argument makes the even split optimal there. The qualification is minimum cash for that target, not every target, and not a desk that sees today’s ranking.

For a ranking process whose average reward does not converge, the capital requirement should be stated with a lower limiting average, `liminf`.

## Commercial claims

The model prices information inside a synthetic two-clock desk. It does not show that PAGA has an empirical advantage.

Claims that survive in narrowed form:

- Average payment and recovery times do not identify the ranking when the separate clocks are identical.
- A rival can copy the routing rule.
- Extra cash can replace missing information, up to the point where the premium is zero.
- A head start from a short record fades when the same outcomes can be observed later.

Claims that need narrowing:

- Exclusive paired records are not the only way to obtain current evidence if a rival can route a small informative payment.
- Divisible costless experimentation weakens a durable historical advantage. A positive observation threshold can restore a cost of experimentation, but that threshold is not estimated here.
- Fresh paired observation can be worth more than a long one-path record. The manuscript already gives both orders.
- The two-window zero-information region does not automatically describe the circulating switching desk.
- One observation per shared bank event is the right unit only when the shared-shock assumption holds.
- Whether banks treat account-rail paths differently, and whether a desk can see both outcomes, are empirical questions.

## Literature

The accessed record does not contain the cash formulae or the Figure 3 capital curve. Priority against unread assemble-to-order texts remains open. Details are in the literature note.

## What Version 7.1 should change

Retain the structure, the 40/10 cash figures, the certified fair-redraw enclosure, and the distinction between copied rules and observed pairs.

Change the blocker sentence, the hedge sentence, the abstract’s 118.8, the unlimited-history certification, the Figure 3 caption and curve, the unstable-ranking sentence, and the exclusivity claims.

Remove any implication that the switching curve is certified, and any implication that historical exclusivity is durable when a rival can probe.

There is a substantive reason to correct Figure 3 and the rounding certificate before treating Version 7.0 as ready. The two-window cash theorems can be retained after the wording corrections. Drafting can proceed once those corrections are accepted. The manuscript itself was not revised in this checkpoint.

## Twenty answers

1. The two-window cash figures, Table 1 finite-history values, and the fair-redraw enclosure reproduce. The headline Figure 3 curve reproduces as an estimate. The earlier claim that it overstates a both-path capital requirement is withdrawn in the follow-up note. The abstract’s 118.8 does not match Table 1.
2. Theorem 1 holds for arbitrary posterior beliefs under sign symmetry, identical separate clocks and a ranking reversal that transposes the path law. The blocker sentence does not.
3. Equation (4) is correct on its stated domain for the independent and dependent couplings used in Theorem 1.
4. Yes. On `4H/3 ≤ K ≤ 3H/2`, `K_h*/H = 1 + (Q/H − V_U(H)/H − δ̄/2)/(κ − δ̄)` when `κ > δ̄`. For the informed balance target this is `1 + (d − c − δ̄)/(2(κ − δ̄))`.
5. The printed unlimited-history values are the correctly rounded values. The archive width test does not certify 115.99 at `λ = 0.05`. Adaptive certification does.
6. The cumulative bound is supported for the stated learner. The follow-up note completes the passage with a liminf capital requirement. The proof constructs one infinite-horizon learner and does not merely compare finite-horizon values.
7. Exact full deployment is not established as a certificate when routing determines future observations. The follow-up note finds that a physical reserve does not raise the unit-grid estimate, and that the earlier reserve gain came from a grid that omits the empty window. Material idling was not shown to help.
8. The reviewer residual band reproduces above `0.625`. The last printed digit does not. The physical policy is feasible. The restricted grid is not closed, and it estimates the strong observation benchmark.
9. Not on the payment-model benchmark. The published curve remains an estimate of the full-deployment solver. The both-path grid overstates the information a payment can reveal.
10. Keep the published full-deployment estimates, including about 1.1296 at `λ = 0.10` and 1.1652 at `λ = 0.20`, with endpoints 1 and the certified even-split enclosure. These are estimates, not certificates. Do not replace them with 1.1264 or 1.1636.
11. On each finite horizon, vanishing probes attain the value of observing both paths on every deployed window. They do not equal a model that reveals both paths when nothing is sent. The average-reward agreement is a grid result, not a certificate.
12. A threshold of `0.05H` reduces two-path observation and lowers simulated throughput at the published capital. The capital crossing under that threshold was not reoptimised. The advantage shrinks; it is not shown to disappear.
13. Yes. 16.57% and 22.45% do not use the Figure 3 solver.
14. Yes, for a desk that does not see today’s ranking, for the long-run target `5/8` on independent 40/10 paths. Not for every target, and not for a desk that sees today’s ranking.
15. Copied rules, uninformative averages, cash as a substitute up to the zero-premium region, and a fading head start when rivals can observe the same pairs.
16. Durable exclusivity, the claim that an unstable ranking costs cash in every window, and any reading of Figure 3 as a certified minimum.
17. The record-to-cash formula, including the second piece, is the strongest new mathematical contribution that survives verification. The costless-observation comparison is a limited approximation, not a completed theorem.
18. Feldman’s posterior-leader rule, bounded regret with known permuted laws, experimentation in a changing environment, and intraday liquidity timing are prior literature. The cash formulae were not found in the accessed texts. Unread assemble-to-order texts remain open.
19. Yes. Figure 3 and the unlimited-history certificate should be corrected before Version 7.1 is treated as ready. The manuscript was not revised here.
20. Retain the two-window structure and the 40/10 cash figures. Change the blocker, hedge, abstract, rounding, Figure 3, instability and exclusivity wording. Remove any claim that the switching curve is certified.
