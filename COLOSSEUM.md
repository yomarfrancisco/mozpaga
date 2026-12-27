# Colosseum

Sprint dates: 26 November 2026 to 29 December 2026.

First commit of the sprint: [`5602ef60`](https://github.com/yomarfrancisco/mozpaga/commit/5602ef60644027d712a2852208e5480aee115ebe) — 26 November 2026, Add Vault Earn home card and desk mode.

First onchain commit: [`3cc1ebfd`](https://github.com/yomarfrancisco/mozpaga/commit/3cc1ebfdefb021f5880f4630a5a4b2defc9ab4ec) — 26 November 2026, Add Phantom Solana Pay USDC supply for Earn vault.

Last commit recorded here: [`db318973`](https://github.com/yomarfrancisco/mozpaga/commit/db3189738e325d2547e33b8f900be8e01d676730) — 27 December 2026, Put the Solana capital story, Colosseum notes, and full vault OpenAPI in the repo. The sprint window runs through 29 December 2026.

## Before the sprint

The Bayesian router and the bank network were already live.

- Route beliefs and desk routing: [`functions/src/routing/`](functions/src/routing/), [`functions/src/belief/`](functions/src/belief/)
- Bank evidence and residual EFT: [`functions/src/inbound/`](functions/src/inbound/), [`functions/src/treasury/`](functions/src/treasury/)
- Last commit before the sprint: [`c6603022`](https://github.com/yomarfrancisco/mozpaga/commit/c6603022c3b06b7c90853034e82211341c575162) — 25 November 2026

No vault onchain files existed before 26 November 2026.

## Built during the sprint

Onchain and vault capital work landed in this window.

| Date | Commit | What |
|---|---|---|
| 26 Nov | [`3cc1ebfd`](https://github.com/yomarfrancisco/mozpaga/commit/3cc1ebfdefb021f5880f4630a5a4b2defc9ab4ec) | Phantom Solana Pay USDC supply — [`functions/src/vault/solanaUsdcSupply.ts`](functions/src/vault/solanaUsdcSupply.ts) |
| 30 Nov | [`69ce863a`](https://github.com/yomarfrancisco/mozpaga/commit/69ce863ae347b3ff146988bde43a214eea966306) | Capital ledger offer / commit / settle — [`functions/src/vault/capitalLedger.ts`](functions/src/vault/capitalLedger.ts) |
| 30 Nov | [`c9a5f1a9`](https://github.com/yomarfrancisco/mozpaga/commit/c9a5f1a9ec3d59d24d76c51db9c8d7b3a9a213e7) | Desk shortfall wired into vault demand — [`functions/src/vault/capitalDeskBridge.ts`](functions/src/vault/capitalDeskBridge.ts) |
| 1 Dec | [`5ef13c5e`](https://github.com/yomarfrancisco/mozpaga/commit/5ef13c5e557b823d4fe4d78be767c7b48258d18e) | Corridor margin booking for vault settle — [`functions/src/vault/capitalMarginBook.ts`](functions/src/vault/capitalMarginBook.ts) |
| 2 Dec | [`d71d03d7`](https://github.com/yomarfrancisco/mozpaga/commit/d71d03d739d3bb6910787786d9edd0bb5466fe5c) | Agent wallet registration and SIWS — [`functions/src/vault/siws.ts`](functions/src/vault/siws.ts) |
| 2 Dec | [`d888f582`](https://github.com/yomarfrancisco/mozpaga/commit/d888f58250f71bd3f4557bead3573c14f2ff2138) | USDC withdrawal pipeline — [`functions/src/vault/usdcWithdrawal.ts`](functions/src/vault/usdcWithdrawal.ts) |
| 6 Dec | [`ff0bb35f`](https://github.com/yomarfrancisco/mozpaga/commit/ff0bb35f5917de1aa91732da787bab225c0295cb) | MCP and REST facades — [`src/lib/vault/vaultAgentTransport.ts`](src/lib/vault/vaultAgentTransport.ts) |
| 27 Dec | [`7897bc3c`](https://github.com/yomarfrancisco/mozpaga/commit/7897bc3c67a62747e5ee3df1bba126f39d32ba46) | Rewards from realised vault-leg margin — [`functions/src/vault/settlementFunding.ts`](functions/src/vault/settlementFunding.ts) |
| 27 Dec | [`74ead64d`](https://github.com/yomarfrancisco/mozpaga/commit/74ead64dd4fd4cf0809fd6121997da2e2a7f0004) | Local capital-cycle replay — [`functions/src/vault/replayCapitalCycle.ts`](functions/src/vault/replayCapitalCycle.ts) |
| 27 Dec | [`db318973`](https://github.com/yomarfrancisco/mozpaga/commit/db3189738e325d2547e33b8f900be8e01d676730) | README Solana section, Colosseum notes, vault OpenAPI for all 19 REST operations — [`src/lib/vault/vaultAgentTransport.ts`](src/lib/vault/vaultAgentTransport.ts) |

Cycle jobs: [`functions/src/vault/capitalCycleJobs.ts`](functions/src/vault/capitalCycleJobs.ts). Agent permissions and mandates: [`functions/src/vault/earnAgent.ts`](functions/src/vault/earnAgent.ts).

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

Space for one real, redacted mainnet USDC transaction. To be supplied. Do not invent one.

```text
signature:
slot:
amount:
reference:
note:
```
