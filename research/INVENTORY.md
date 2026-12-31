# Research inventory

This inventory covers the research preserved for the milestone. Production behaviour is unchanged.

Status labels:

- **Committed previously**: already on `main` before this branch
- **Preserved here**: uncommitted research copied onto this branch
- **Canvas only**: local Cursor canvases used during exploration; not the source of truth
- **Missing**: not independently reproduced in this release, or not present as runnable code

Evaluation seeds 7000–7099 stayed closed. No customer records, credentials or live operational extracts are included.

## 1. Paired policy evaluation

| Item | Location | Status |
|---|---|---|
| Paired simulator flag | `functions/src/engine/simulator/corridorSim.ts` | Preserved here |
| Paired comparison command | `scripts/compare-policies-paired.ts` | Preserved here |
| Historical comparison | `scripts/compare-policies.ts` | Historical command retained; comments qualified |

## 2. Historical 20.7% benchmark and limitations

| Item | Location | Status |
|---|---|---|
| Historical table | `pnpm compare` | Reproduced on this branch |
| Published README claim | `README.md` on `main` | Corrected on this branch |
| Limitations | shared random stream, mixed-currency denominator, Policy B as threshold heuristic, Policy 0 omitted from the published table | Documented |

## 3. SAC path representation and shadow mapping

| Item | Location | Status |
|---|---|---|
| Shadow mapping | `functions/src/engine/control/shadowSacMapping.ts` | Preserved here; excluded from Functions compile |
| Tests | `shadowSacMapping.test.ts` | Preserved here |
| Live SAC weights | `functions/src/engine/control/sacLiveWeights.ts` | Unchanged production weights |

## 4. Allocation grid and remainder artefacts

| Item | Location | Status |
|---|---|---|
| Remainder diagnostic | `scripts/research-remainder-diagnostic.ts` | Preserved here; reproduced |
| Grid artefact scripts | `scripts/research-grid-artefact.ts`, `scripts/research-grid-diagnostic.ts` | Preserved here |
| Unequal remainder | `scripts/research-remainder-unequal.ts` | Preserved here |

## 5. Symmetric, remainder-split and hybrid allocation

| Item | Location | Status |
|---|---|---|
| Residual modes | `functions/src/engine/allocation/correlatedRouter.ts` | Preserved here; default remains `last` |
| Hybrid shadow | `functions/src/engine/allocation/hybridShadow.ts` | Preserved here; kill switch closed by default |
| Hybrid scripts | `scripts/research-hybrid-*.ts` | Preserved here |

## 6. Optimality certificate limitations

| Item | Location | Status |
|---|---|---|
| Versioned certificate | `correlatedRouter.ts` | Restricted candidate-set gap is not a Proposition 2 bound |
| Certificate scripts | `scripts/research-prop2-certificate.ts`, `scripts/research-prop2-bound.ts` | Preserved here |
| Compatibility test | `certificateCompat.test.ts` | Preserved here |

## 7. Separate customer and capital-recovery clocks

| Item | Location | Status |
|---|---|---|
| Corridor clock split | `corridorSim.ts` | Preserved here |
| Recovery clock scripts | `scripts/research-recovery-clocks.ts`, `scripts/research-customer-clock-recovery.ts` | Preserved here |
| Within-bank clocks | `withinBankWorld.ts` | Preserved here |

## 8. Continuous demand and admission experiments

| Item | Location | Status |
|---|---|---|
| Demand ledger | `demandLedger.ts` | Preserved here |
| Validated demand | `validatedDemand.ts` | Preserved here |
| Admission scripts | `scripts/research-admission-*.ts`, `scripts/research-demand-*.ts` | Preserved here |

## 9. Capital replenishment and exposure controls

| Item | Location | Status |
|---|---|---|
| Exposure cap and commitment-safe | `withinBankEpisode.ts` | Preserved here |
| Admission frontier scripts | `scripts/research-within-bank-admission-*.ts` | Preserved here |

## 10. Within-bank heterogeneous path environments

| Item | Location | Status |
|---|---|---|
| World, learner, episode, feasibility | `withinBankWorld.ts`, `withinBankLearn.ts`, `withinBankEpisode.ts`, `withinBankFeasibility.ts` | Preserved here |
| Path experiment | `scripts/research-within-bank-paths.ts` | Preserved here; reproduced |

## 11. Shared bank and account constraints

Shared bank pools, origin accounts, receiving accounts and rails are implemented in `withinBankWorld.ts`. Tests assert that two paths cannot spend the same pool or receiving account twice.

## 12. Independent and hierarchical path learning

`withinBankLearn.ts` implements none, bank, path, hierarchical and hierarchical-shared modes. The path experiment records both gains and cases where hierarchical borrowing does not beat bank learning.

## 13. Non-stationary treatment and memory

Favouritism switch, bank contraction, gradual deterioration, sibling switch and bank shock are world conditions. Recent-memory comparison is in `research-within-bank-paths.ts`.

## 14. Path diversity and cloned-path controls

Conditions `path-diversity-3`, `path-clone-3` and `bank-diversity-3` are in `withinBankWorld.ts`. `pnpm research:within-bank` now records the clone control, the diversity control and the added-bank comparison separately.

## 15. Recovery-aware allocation and exploration

Allocators `customer-first`, `recovery-aware` and `state-recovery` are in `withinBankEpisode.ts`. Recovery-aware ranking with cold-start exploration is recorded in the path experiment.

## 16. Capital recycling and commercial reliability

`scripts/research-within-bank-capital-recycling.ts` audits the coverage rule, exposure versus obligations, one-turn structure, capital-70 gap, adaptive admission and unrounded reliability.

## 17. Physical feasibility references and limitations

`withinBankFeasibility.ts` and `solveExactDay` provide exact small-day and relaxed bounds. Offline-day and clairvoyant-current are information references, not live policies. The earlier one-reuse physical ceiling is treated as a historical limitation.

## Canvas-only artefacts

Local canvases recorded intermediate reviews. They are not committed. The source of truth is the runnable code and `research/results/`.

Covered reviews included allocator readiness, continuous demand, admission frontiers, within-bank path experiments, commercial feasibility, reliable settlement and capital recycling.

## Inconsistencies preserved rather than rewritten

- `main` still describes Policy B as a two-cycle look-ahead controller. This branch corrects that description.
- Some earlier canvases rounded reliability to 99%. The register uses unrounded aggregate metrics.
- The earlier capital-70 comparison used unequal exposure-cap grids. The recycling experiment uses a comparable grid.
- Historical corridor results and paired results use different capital denominators.

## Production boundary

`correlatedRouter.ts` is compiled into Functions. It contains last, symmetric, split and hybrid residual modes, and it defaults to last-path remainder. `runLiveDeskEngine` and the live desk caller do not pass `residualMode`. Research simulators, hybrid shadow and shadow SAC mapping are excluded from `functions/tsconfig.json`. Hybrid shadow and shadow SAC mapping are not imported by the live desk. Representative live assignments on this branch matched `main` at `f629594e`.
