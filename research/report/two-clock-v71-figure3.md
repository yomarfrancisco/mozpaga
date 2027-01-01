# Figure 3 diagnosis

Correction. The both-path column below is the reviewer-grid estimate. That grid never represents an empty window, and it matches a benchmark that observes both paths even when nothing is sent. It is not the payment-model minimum. The follow-up note withdraws the recommendation to replace Figure 3 with that column. The published curve remains the full-deployment estimate.

The published Figure 3 curve is a numerical estimate from a full-deployment grid. It is not a certificate.

## Reproduction

At `λ = 0.10`, the independent coarse solve at the published capital `1.1298` converged in 47 iterations. The average-reward estimate is 0.625009. The independent coarse crossings, rounded to four decimals, match the archive coarse column. The independent fine grid at `λ = 0.10`, `0.20` and `0.50` returns `1.129609`, `1.165190` and `1.198721`, matching the published fine column after rounding to four decimals. Every fine solve converged before the iteration cap.

| `λ` | Archive coarse | Independent original | Both-path estimate |
|---|---:|---:|---:|
| 0.01 | 1.0357 | 1.0358 | 1.0349 |
| 0.02 | 1.0619 | 1.0619 | 1.0606 |
| 0.05 | 1.0967 | 1.0968 | 1.0940 |
| 0.10 | 1.1298 | 1.1298 | 1.1264 |
| 0.15 | 1.1512 | 1.1512 | 1.1489 |
| 0.20 | 1.1652 | 1.1653 | 1.1636 |
| 0.25 | 1.1762 | 1.1762 | 1.1753 |
| 0.30 | 1.1835 | 1.1835 | 1.1830 |
| 0.40 | 1.1928 | 1.1928 | 1.1926 |
| 0.50 | 1.1987 | 1.1987 | 1.1987 |

The both-path column is the reviewer-style estimate. The exogenous both-path estimate agrees with it, except for a 0.0001 difference at `λ = 0.20`.

## Reviewer countercheck

The stated residuals reproduce. The policy can be executed. The reachable set of the modified grid is not closed, because the free balance can fall below `10^−5`.

Forcing a vanishing probe inside the original solver does not change the estimate. The original action set already contains a probe of `10^−9`, and the optimiser already uses a positive share on almost every deployed window.

The measured gain of the reviewer policy matches exogenous observation of both paths. At `K = 1.127` and `λ = 0.10`, twelve paired simulations put that gain near 0.00044 in throughput. The reviewer policy also avoided a zero free balance in the recorded runs, which kept both paths observable. A reserve of a few percent reduced throughput. The useful mechanism is continued observation, not a material cash reserve.

## Corrected frontier

Withdrawn. Do not use the both-path column as the corrected numerical frontier. Keep the published full-deployment estimates, and describe every interior point as an estimate. Keep the endpoints `K = 1` at `λ = 0` and the certified even-split enclosure at `λ = 0.5`. The earlier both-path recommendation is recorded only as the reviewer-grid calculation.

The research figure shows the original and both-path curves separately. Latin Modern was not installed for Matplotlib, so the research plot uses Times New Roman. A manuscript figure should return to the Latin Modern layout, show one estimated curve, and state in the caption that interior points are numerical estimates without a certified error bound.

## Unrestricted control

A coarse programme over deployment and allocation converged to throughput estimates near 0.621 at `K = 1.13`. That value is below the finer full-deployment estimates, so the coarse grid does not identify the unrestricted optimum. No certified unrestricted optimum is claimed.

On a whole-unit desk with `K = H = 2`, horizon 6 and switching probability `0.10`, allowing idle units did not raise the unknown-ranking value. Exogenous observation of both paths did. That comparison uses whole units, so it does not settle the continuum question of a vanishing probe.
