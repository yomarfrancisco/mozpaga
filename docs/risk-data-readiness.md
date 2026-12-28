# Financial risk data readiness

This is an implementation audit for a future calibrated model. It is not a published risk model.

Current public behaviour stays unchanged:

- `risk`: `null`
- `level`: `unassessed`
- `assessment.empirical`: `false`

Missing evidence is not treated as zero loss. Scheduled job times are not treated as economic outcomes.

## Risk classes

| Class | Meaning |
|---|---|
| Operational settlement risk | Whether an accepted corridor payment completes, and when each part is actually paid |
| Liquidity risk | Whether usable bank or vault liquidity is available when a part is due |
| Institutional counterparty risk | Bank, issuer or route failure, reversal or operational interruption |
| Sovereign tail risk | Mozambique or South Africa market stress that can impair convertibility or settlement |

## What already exists

| Evidence | Where it lives | Notes |
|---|---|---|
| Pay-in acceptance time | `payoutJourneys.acceptedAtMs` | Economic acceptance of the corridor payment |
| Planned slot times | `slots.plannedAtMs`, `slots.originalPlannedAtMs` | Schedule, not completion |
| Actual part payment time | `slots.paidAtMs`, `slots.payments[].paidAtMs` | Observed payout time |
| Journey completion time | `payoutJourneys.completedAtMs` | Set when the journey is complete |
| Partial settlement | `slots.paidAmountZar` versus `slots.plannedAmountZar` | Derivable |
| Delay versus schedule | `paidAtMs` after `originalPlannedAtMs`, or status `due` / `moved` | Derivable. `moved` is a recorded reschedule |
| Failed slot | `slots.status = failed` | Present in the journey schema |
| Vault commitment time | `vaultCycles.committedAtMs` | Accounting commitment |
| Vault cycle settlement time | `vaultCycles.settledAtMs` | Accounting interval, not capital-return time |
| Vault utilisation | float snapshots and `get_cycle_risk.indicators` | Observed when the snapshot is current |
| First-loss buffer amount | published config `250000` USDC | Amount only. Utilisation is not published |
| Sovereign indicator | `marketRisk/eurobond_mz` | Observed spread when the collector has a current value |
| USDC peg | `marketRisk/usdc_peg` | Observed price and deviation when current |
| Route reversal exposure | route belief `reversalExposure` | Internal routing evidence, not a public loss ledger |

## What can be derived without new financial writes

- Time from acceptance to each `paidAtMs`
- Time from `originalPlannedAtMs` to `paidAtMs`
- Whether a completed journey finished after its last original slot
- Partial versus full slot payment
- Count of `failed`, `moved` and still-open slots
- Vault accounting interval `committedAtMs` to `settledAtMs`, labelled as accounting only

## What is missing

| Gap | Why it matters |
|---|---|
| Bank-level exposure duration as a dedicated series | Current routing books are operational, not a published exposure-duration history |
| Actual capital-return timestamps distinct from `settledAtMs` | Cycle risk already refuses to treat accounting settlement as capital return |
| Recalls, reversals and chargebacks as a complete public or modelling ledger | Belief code can record reversal exposure on a route; there is no complete loss-and-recovery book |
| Realised principal losses and recoveries | No dedicated realised-loss collection was found |
| First-loss buffer utilisation over time | The buffer amount is configured. Draw and replenishment history is not a published series |
| Institutional counterparty default or recovery outcomes | Not stored as labelled outcomes |
| Proof that missing loss records mean zero loss | They do not |

## Instrumentation added in this pass

- The live settlement release tick and the vault float snapshot write `opsHeartbeats` timestamps. These measure engine freshness. They are not settlement outcomes. The record-mode due sweep is not used as live settlement health.
- No production financial storage, accounting, settlement execution or capital allocation was changed.

## Proposed later design, not implemented

A future modelling store should be additive and separate from live balances:

1. Append-only outcome rows keyed by journey or vault cycle, with acceptance, due, paid, failed, reversed and recovered timestamps.
2. Explicit `null` for missing outcomes. Never coerce missing to zero.
3. Separate tables or collections for operational settlement, liquidity, counterparty and sovereign features.
4. No change to payout amounts, destinations, vault accounting or allocation.

That store is a material production data change and needs review before it is built.

## Validation requirements before any model is published

- Outcomes must be observed economic events, not schedule times.
- Training and validation periods must be separated in time.
- Missing labels stay missing.
- Liquidity, counterparty and sovereign features must not be collapsed into one score without a stated definition.
- A model stays unpublished while `assessment.empirical` cannot be supported by held-out evidence.
- No fixed observation count automatically qualifies a model.
- Public `get_cycle_risk` stays `unassessed` until that review accepts a calibrated model.
