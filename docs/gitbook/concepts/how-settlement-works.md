# How settlement works

A quote tells you the price of dollars. It does not establish settlement capacity.

Bank liquidity is hidden, fragmented, time-varying and correlated. PAGA learns which banks can deliver, how much and when, from settlement outcomes.

Licensed FX operators submit funded, invoice-backed payment obligations. Three cooperating systems manage settlement.

![How PAGA settles a payment: licensed FX operators submit funded payment obligations. The Bayesian router infers hidden bank capacity and allocates each payment across scored paths. Bank-liaison agents instruct 15 banks without APIs, and the beneficiary is paid. Authenticated bank evidence returns to the router. The SAC controller allocates proprietary float, with the Solana USDC vault as residual capital when demand exceeds float.](../paga-architecture.png)

## Bayesian routing

The router infers hidden bank capacity from successful, partial and failed settlement attempts. It splits payments across routes and reallocates outstanding amounts as new evidence arrives.

Payments are allocated across correlated routes. A route that fails, or fills only in part, updates the capacity belief used by later decisions.

## Reinforcement learning

A Soft Actor-Critic controller determines where to deploy capital, how much liquidity to reserve and when to replenish it.

Banks supply the underlying liquidity. PAGA's proprietary float supports concurrent settlement commitments.

## Bank-liaison agents

LLM agents prepare payment instructions through existing banking workflows, without requiring bank APIs. The ledger fixes payment amounts and beneficiaries before execution.

Settlement is confirmed against authenticated bank evidence. That evidence updates the capacity beliefs used by subsequent routing decisions.

## Residual USDC capital

When settlement demand exceeds available desk capacity, approved capital providers and their agents can supply additional USDC through Solana.

USDC transfers occur on Solana. Bank settlement, evidence reconciliation and capital accounting occur off-chain.

The routing engine determines how payments can be delivered. The capital facility expands how many payments PAGA can accept concurrently.

See [Build a settlement capital agent](../guides/build-capital-agent.md) and [Vault and capital](../vault-and-capital.md).

## Research and implementation

[Settlement Under Hidden Liquidity](https://zenodo.org/records/24773733) sets out the original mathematics. Current experimental work is summarised in [Research overview](../research/README.md).

The settlement engine is implemented in [`functions/src/engine/`](https://github.com/yomarfrancisco/mozpaga/tree/main/functions/src/engine/). Reproduce a synthetic capital cycle with [Replay a settlement cycle](../guides/replay-settlement-cycle.md).
