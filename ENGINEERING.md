# Engineering history

This file is the permanent record of PAGA implementation milestones, source commits, and reproducible experiments. It is updated as the product develops.

## Recorded window: 26 November 2026 to 29 December 2026

The dates below identify work landed in this window. They are implementation dates, not a product release calendar.

First commit of the window: [`5602ef60`](https://github.com/yomarfrancisco/mozpaga/commit/5602ef60644027d712a2852208e5480aee115ebe) — 26 November 2026, Add Vault Earn home card and desk mode.

First onchain commit: [`3cc1ebfd`](https://github.com/yomarfrancisco/mozpaga/commit/3cc1ebfdefb021f5880f4630a5a4b2defc9ab4ec) — 26 November 2026, Add Phantom Solana Pay USDC supply for Earn vault.

Last commit recorded here: [`d729a466`](https://github.com/yomarfrancisco/mozpaga/commit/d729a4661d09c6f9c1a1da6113e413cb0a21ed74) — 27 December 2026, Remove the leftover Vercel redeploy trigger file. The recorded window runs through 29 December 2026.

## Before 26 November 2026

The Bayesian router and the bank network were already live.

- Route beliefs and desk routing: [`functions/src/routing/`](functions/src/routing/), [`functions/src/belief/`](functions/src/belief/)
- Bank evidence and residual EFT: [`functions/src/inbound/`](functions/src/inbound/), [`functions/src/treasury/`](functions/src/treasury/)
- Last commit before this window: [`c6603022`](https://github.com/yomarfrancisco/mozpaga/commit/c6603022c3b06b7c90853034e82211341c575162) — 25 November 2026

No vault onchain files existed before 26 November 2026.

Settlement proofs already existed before this window as bank POP PDFs. Soft Actor-Critic, the 22,400-path scored slice, the desktop routing window, payout-journey automation, and vault Goal proofs were built or first published during the window.

## Milestones from 26 November 2026

Onchain and vault capital work landed in this window.

| Date | Commit | What |
|---|---|---|
| 26 Nov | [`3cc1ebfd`](https://github.com/yomarfrancisco/mozpaga/commit/3cc1ebfdefb021f5880f4630a5a4b2defc9ab4ec) | Phantom Solana Pay USDC supply — [`functions/src/vault/solanaUsdcSupply.ts`](functions/src/vault/solanaUsdcSupply.ts) |
| 30 Nov | [`69ce863a`](https://github.com/yomarfrancisco/mozpaga/commit/69ce863ae347b3ff146988bde43a214eea966306) | Capital ledger offer / commit / settle — [`functions/src/vault/capitalLedger.ts`](functions/src/vault/capitalLedger.ts) |
| 30 Nov | [`c9a5f1a9`](https://github.com/yomarfrancisco/mozpaga/commit/c9a5f1a9ec3d59d24d76c51db9c8d7b3a9a213e7) | Desk shortfall wired into vault demand — [`functions/src/vault/capitalDeskBridge.ts`](functions/src/vault/capitalDeskBridge.ts) |
| 1 Dec | [`5ef13c5e`](https://github.com/yomarfrancisco/mozpaga/commit/5ef13c5e557b823d4fe4d78be767c7b48258d18e) | Corridor margin booking for vault settle — [`functions/src/vault/capitalMarginBook.ts`](functions/src/vault/capitalMarginBook.ts) |
| 2 Dec | [`d71d03d7`](https://github.com/yomarfrancisco/mozpaga/commit/d71d03d739d3bb6910787786d9edd0bb5466fe5c) | Agent wallet registration and SIWS — [`functions/src/vault/siws.ts`](functions/src/vault/siws.ts) |
| 2 Dec | [`d888f582`](https://github.com/yomarfrancisco/mozpaga/commit/d888f58250f71bd3f4557bead3573c14f2ff2138) | USDC withdrawal pipeline — [`functions/src/vault/usdcWithdrawal.ts`](functions/src/vault/usdcWithdrawal.ts) |
| 1 Dec | [`4f6bee6a`](https://github.com/yomarfrancisco/mozpaga/commit/4f6bee6a795e624f6cac14dd4ceef58c65a9d9ad) | Vault Goal proofs — [`functions/src/vault/goalProofs.ts`](functions/src/vault/goalProofs.ts) |
| 6 Dec | [`ff0bb35f`](https://github.com/yomarfrancisco/mozpaga/commit/ff0bb35f5917de1aa91732da787bab225c0295cb) | MCP and REST facades — [`src/lib/vault/vaultAgentTransport.ts`](src/lib/vault/vaultAgentTransport.ts) |
| 16 Dec | [`6514da2d`](https://github.com/yomarfrancisco/mozpaga/commit/6514da2d0cfbc2c9c73f0de298c40cf07467f029) | Payout journey automation — [`functions/src/treasury/payoutJourneyLive.ts`](functions/src/treasury/payoutJourneyLive.ts) |
| 23 Dec | [`6d1761b1`](https://github.com/yomarfrancisco/mozpaga/commit/6d1761b15d2ebcc99e4f0106d5924e27a629ce2d) | Desktop routing window from 1200px — [`src/lib/desk/useDesktopLayout.ts`](src/lib/desk/useDesktopLayout.ts) |
| 26 Dec | [`e06a2ba9`](https://github.com/yomarfrancisco/mozpaga/commit/e06a2ba97976dc01260f093a6db0b6ff1184cefc) | Trained SAC budgets on the live desk — [`functions/src/engine/control/`](functions/src/engine/control/) |
| 27 Dec | [`7897bc3c`](https://github.com/yomarfrancisco/mozpaga/commit/7897bc3c67a62747e5ee3df1bba126f39d32ba46) | Rewards from realised vault-leg margin — [`functions/src/vault/settlementFunding.ts`](functions/src/vault/settlementFunding.ts) |
| 27 Dec | [`74ead64d`](https://github.com/yomarfrancisco/mozpaga/commit/74ead64dd4fd4cf0809fd6121997da2e2a7f0004) | Local capital-cycle replay — [`functions/src/vault/replayCapitalCycle.ts`](functions/src/vault/replayCapitalCycle.ts) |
| 27 Dec | [`db318973`](https://github.com/yomarfrancisco/mozpaga/commit/db3189738e325d2547e33b8f900be8e01d676730) | README Solana section, engineering history, vault OpenAPI for all 19 REST operations — [`src/lib/vault/vaultAgentTransport.ts`](src/lib/vault/vaultAgentTransport.ts) |
| 27 Dec | [`6b5568a5`](https://github.com/yomarfrancisco/mozpaga/commit/6b5568a5f8dc265c3b4e1052034defe1a47d977a) | Cycle-scoped realised vault margin, addressable 12,902,400 corridor combinations, live 12% on-cost quote — [`functions/src/vault/settlementFunding.ts`](functions/src/vault/settlementFunding.ts), [`functions/src/engine/allocation/pathUniverse.ts`](functions/src/engine/allocation/pathUniverse.ts) |
| 27 Dec | [`7af889a7`](https://github.com/yomarfrancisco/mozpaga/commit/7af889a78e5165df10efa675af3798a16ab4c05d) | Net vault-cycle margin, pending rewards on partial vault evidence — [`functions/src/vault/settlementFunding.ts`](functions/src/vault/settlementFunding.ts) |
| 27 Dec | [`e2c72ded`](https://github.com/yomarfrancisco/mozpaga/commit/e2c72dedaf6a808d9c305206327212e0bcab73f9) | Permanent engineering history and README ordered from the settlement problem — [`ENGINEERING.md`](ENGINEERING.md), [`README.md`](README.md) |
| 27 Dec | [`7aedbbb6`](https://github.com/yomarfrancisco/mozpaga/commit/7aedbbb6779c62b20e3e1b4e0bf3520b706e1337) | README leads with the settlement outcome and published commercial evidence — [`README.md`](README.md), [`ENGINEERING.md`](ENGINEERING.md) |
| 27 Dec | [`e043e09d`](https://github.com/yomarfrancisco/mozpaga/commit/e043e09dd20db79c69201a98426a7d3bbd4cf76c) | README visual identity from the deck and product images — [`README.md`](README.md), [`docs/readme/`](docs/readme/) |
| 27 Dec | [`d729a466`](https://github.com/yomarfrancisco/mozpaga/commit/d729a4661d09c6f9c1a1da6113e413cb0a21ed74) | Remove the leftover Vercel redeploy trigger file |

Cycle jobs: [`functions/src/vault/capitalCycleJobs.ts`](functions/src/vault/capitalCycleJobs.ts). Agent permissions and mandates: [`functions/src/vault/earnAgent.ts`](functions/src/vault/earnAgent.ts).

## Path universe

The live corridor holds 12,902,400 EFT account-rail combinations: 3,360 Mozambique settlement accounts by 3,840 South African settlement accounts across 15 banks. Those combinations are addressable: `livePathAt` can open any index, score it, and include it in a factored split. The sandbox scores at least 22,400 of those combinations on both banks, the rail, remaining room and past record, then shortlists eight paths for the existing allocator. The 22,400 identities are structural account combinations. They are not verified operational accounts. Live payments still place money on the desk’s current legal settlement pairs, and the live engine records the generated shortlist beside each decision. Unknown remaining room, past record or South African bank is recorded as unknown. Parallel evaluation scores evidenced desk pairs from existing route evidence and leaves generated account room and record unknown. That evaluation does not change assignments, amounts, capital commitments or compliance decisions. The repo does not materialise 12,902,400 path objects. Historical use of every combination is a separate record.

## How to run

```bash
pnpm install
pnpm --dir functions install
pnpm test
pnpm compare
pnpm replay:cycle
```

`pnpm test` runs every `*.test.ts` file and the capital-cycle replay. `pnpm compare` prints the held-out policy table. That comparison is simulation. `pnpm replay:cycle` replays one made-up capital cycle locally, with no Firebase project, keys, or network.

## Mainnet USDC transaction

This repository does not publish a mainnet USDC transaction signature. The capital-cycle replay uses a made-up signature and does not call Solana.
