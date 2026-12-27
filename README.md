# PAGA

[![Test](https://github.com/yomarfrancisco/mozpaga/actions/workflows/test.yml/badge.svg)](https://github.com/yomarfrancisco/mozpaga/actions/workflows/test.yml)

Settlement infrastructure for licensed FX operators on corridors where bank liquidity is hidden.

## The problem

Banks ration dollars and local currency through queues, limits, and internal policy, so a payment can fail even when demand and accounts exist. PAGA has to infer that hidden capacity, split the obligation across legal routes, and keep enough float in place for settlement to continue.

## How settlement works

The Bayesian router discovers executable bank capacity and decides how a payment can be delivered. The Soft Actor-Critic controller allocates capital: where float should sit, and how much to hold back, so settlement can continue. Solana supplies programmable residual settlement capacity. Approved providers can supply USDC when demand exceeds available desk capacity.

See the [engineering history](ENGINEERING.md) for implementation milestones, source commits and reproducible experiments.

## The paper

The mathematics is in [*Settlement Under Hidden Liquidity*](https://zenodo.org/records/24773733).

## The engine

The live settlement engine lives in `functions/src/engine/`. Firebase adapters stay outside that folder.

The live corridor holds 12,902,400 EFT account-rail combinations: 3,360 Mozambique settlement accounts by 3,840 South African settlement accounts across 15 banks. Those combinations are addressable today: `livePathAt` can open any index, score it, and include it in a factored split. Each cycle the engine scores at least 22,400 of those combinations. Production execution still places money on the desk’s current legal settlement pairs. The repo does not materialise 12,902,400 path objects. Historical use of every combination is a separate record.

| Paper section | Code | Test |
|---|---|---|
| §2.1–§2.2 capacity belief | `functions/src/engine/belief/` | `capacityBelief.test.ts`, `declineCause.test.ts` |
| §2.3 allocation | `functions/src/engine/allocation/` | `correlatedRouter.test.ts`, `surrogate.test.ts`, `pathUniverse.test.ts` |
| §3 control | `functions/src/engine/control/` | `sac.test.ts`, `ledgers.test.ts` |
| Execution and the US$5,000 gate | `functions/src/engine/execution/` | `bankLiaison.test.ts` |
| Simulator, replay, Appendix A | `functions/src/engine/simulator/` | `corridorSim.test.ts`, `replay.test.ts`, `appendixA.test.ts` |
| Live desk entry | `functions/src/engine/liveEngine.ts` | `liveEngine.test.ts` |

## Solana and programmable settlement capital

PAGA connects programmable USDC capital on Solana to existing cross-border trade settlement.

Banks supply the underlying liquidity. PAGA's proprietary float supports concurrent settlement commitments. Approved capital providers can supply additional USDC when settlement demand exceeds available desk capacity.

The integration includes:

- Phantom wallet authentication and Solana Pay deposits.
- Unique transaction references and automatic USDC reconciliation.
- Agent-accessible capital allocation through MCP and REST.
- Owner-defined wallet permissions and allocation mandates.
- Settlement-cycle commitments against residual capital demand.
- Provider-level capital accounting and redemption workflows.

USDC transfers occur on Solana. Bank settlement, evidence reconciliation and capital accounting occur offchain.

The Bayesian routing engine determines how payments can be delivered. The capital facility expands how many payments PAGA can accept concurrently.

### Where to inspect the implementation

| Part | File |
|---|---|
| Deposits | [`functions/src/vault/solanaUsdcSupply.ts`](functions/src/vault/solanaUsdcSupply.ts) |
| Wallet sign-in | [`functions/src/vault/siws.ts`](functions/src/vault/siws.ts) |
| Agent permissions | [`functions/src/vault/earnAgent.ts`](functions/src/vault/earnAgent.ts) |
| Capital ledger | [`functions/src/vault/capitalLedger.ts`](functions/src/vault/capitalLedger.ts) |
| Settlement demand | [`functions/src/vault/capitalDeskBridge.ts`](functions/src/vault/capitalDeskBridge.ts) |
| Cycle management | [`functions/src/vault/capitalCycleJobs.ts`](functions/src/vault/capitalCycleJobs.ts) |
| Margin attribution | [`functions/src/vault/settlementFunding.ts`](functions/src/vault/settlementFunding.ts) |
| Withdrawals | [`functions/src/vault/usdcWithdrawal.ts`](functions/src/vault/usdcWithdrawal.ts) |

## Results

Held-out simulator comparison: [paper record](https://zenodo.org/records/24773733). Reproduce the current table with `pnpm compare`.

On those held-out seeds, frozen Soft Actor-Critic (`sac-live-3`) settled 0.449 on-time value per unit of capital. Policy B settled 0.386. That comparison is simulation. The live desk uses the same frozen weights. Production does not train on live money.

The live product is [www.mozpaga.xyz](https://www.mozpaga.xyz). Live settlement still depends on bank evidence, compliance holds, and the desk operating state.

## Run the tests and the comparison

```bash
pnpm install
pnpm --dir functions install
pnpm test
pnpm compare
pnpm replay:cycle
```

`pnpm test` runs every `*.test.ts` file and the capital-cycle replay. The two Firestore emulator files need Java 21 or newer locally; GitHub Actions uses Java 25. `pnpm compare` prints the held-out policy table. That comparison is simulation. `pnpm replay:cycle` replays one made-up capital cycle locally. In that replay, the Solana Pay transfer and the bank settlement are simulated.

These commands inspect and evaluate this repository. [LICENSE](LICENSE) makes the software available for inspection only. Viewing or running the published checks does not grant a right to use, copy, modify, or operate the software beyond that inspection.

## Architecture

```mermaid
flowchart LR
  evidence[Bank evidence] --> belief[Capacity belief]
  belief --> allocation[Path allocation]
  belief --> control[SAC control]
  control --> allocation
  allocation --> execution[Bank liaison]
  execution --> evidence
  vault[Vault USDC] -.-> control
```

## The app

This repository is the Next.js app and Firebase Functions backend for PAGA. The live corridor today is Mozambique ↔ South Africa. Developer docs are at [docs.mozpaga.xyz](https://docs.mozpaga.xyz).

```bash
pnpm dev
```

Open [http://localhost:5173](http://localhost:5173).

## Licence

Proprietary. Copyright Econometrica (Pty) Ltd. All rights reserved. The software is available for inspection only. See [LICENSE](LICENSE).

## Security

Report a vulnerability to [info@mozpaga.xyz](mailto:info@mozpaga.xyz). See [SECURITY.md](SECURITY.md).

## Contact

- Product / privacy: [info@mozpaga.xyz](mailto:info@mozpaga.xyz)
- Connectors: [hello@mozpaga.xyz](mailto:hello@mozpaga.xyz)
