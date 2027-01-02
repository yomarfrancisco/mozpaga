# Vault and cycle

The **vault** is an agent-accessible USDC facility that funds corridor float. It is **not** a fixed-APY savings product.

## Cycle clock (from `get_terms`)

| | |
|---|---|
| Cut-off | 15:00 SAST |
| Return / delivery reference | 09:00 SAST |
| Typical lock | ~18 hours (variable) |

## States (conceptual)

Idle → offered/committed → in use → settle → withdrawable (idle). Mid-cycle **in-use** capital cannot withdraw; cancel offer to free offered amounts.

## Live reads

`get_capacity`, `get_position`, `get_terms`, `get_cycle_history`, `get_opportunity`, `get_cycle_risk`.

`get_cycle_risk.risk` is `null` and `get_cycle_risk.level` is `unassessed` until a calibrated model is published. Read `indicators` for observed operational data. Do not treat accounting cycle intervals as capital-return performance.

After a cycle is fully settled, a provider can independently check the published statement against Solana. The public demonstration uses synthetic Devnet statements. Production statement download APIs are not released yet. See [Cycle statement verification](cycle-statement-verification.md) and [Cycle statement trust boundaries](cycle-statement-trust.md).
