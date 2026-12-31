<p align="center">
  <img src="docs/readme/paga-header.webp" alt="PAGA. AI agents that deliver dollars where banks and stablecoins can't." width="100%" />
</p>

<p align="center">
  <a href="https://www.mozpaga.xyz">Live product</a> · <a href="https://docs.mozpaga.xyz">Developer documentation</a> · <a href="https://zenodo.org/records/24773733">Research paper</a> · <a href="ENGINEERING.md">Engineering history</a>
</p>

<p align="center">
  <a href="https://github.com/yomarfrancisco/mozpaga/actions/workflows/test.yml"><img src="https://github.com/yomarfrancisco/mozpaga/actions/workflows/test.yml/badge.svg" alt="Test" height="18" /></a>
</p>

PAGA is settlement infrastructure for closed-currency markets. It learns hidden bank liquidity from settlement outcomes, routes payments across competing banks, and sources additional capital through Solana when demand exceeds available float. The live corridor is Mozambique–South Africa.

<p align="center">
  <img src="docs/readme/paga-product.webp" alt="The PAGA app: home, routing desk and vault." width="100%" />
</p>

## The problem

In Mozambique, an importer can have sufficient funds, a confirmed FX quote and an approved invoice, yet wait months for a supplier to be paid.

A quote tells you the price of dollars. It tells you nothing about whether a bank can actually deliver them.

Bank liquidity is hidden, fragmented, time-varying and correlated. Stablecoins can move dollars across borders, but converting them into compliant local bank settlement remains difficult.

PAGA learns which banks can deliver, how much and when.

## How settlement works

Licensed FX operators submit funded, invoice-backed payment obligations. Three cooperating AI systems manage settlement.

**Bayesian routing.** The router infers hidden bank capacity from successful, partial and failed settlement attempts. It splits payments across routes and reallocates outstanding amounts as new evidence arrives.

**Reinforcement learning.** A Soft Actor-Critic controller determines where to deploy capital, how much liquidity to reserve and when to replenish it.

**Bank-liaison agents.** LLM agents prepare payment instructions through existing banking workflows, without requiring bank APIs. Amounts and beneficiaries stay ledger-fixed. Settlement is confirmed against authenticated bank evidence.

Every settlement generates new information that improves subsequent routing decisions.

## Production performance

*August–November 2026*

| Metric | Result |
|---|---:|
| Cross-border payments delivered | US$1.5m |
| Revenue | US$153k |
| Proprietary working float | ~US$10k |
| Operators | 5 |
| Customer payments settled within 18 hours | 100% |

These figures are reported commercial operations on the Mozambique–South Africa corridor. Simulation benchmarks are presented separately below.

## Architecture

<p align="center">
  <img src="docs/readme/paga-architecture.png" alt="Operators and funded obligations enter. The Bayesian router and multi-path allocation send instructions through bank-liaison agents to 15 banks. The beneficiary is paid, and authenticated bank evidence returns to the router. The SAC controller allocates proprietary float, with the Solana USDC vault as residual capital." width="100%" />
</p>

## The engine

The live settlement engine lives in `functions/src/engine/`. Firebase adapters stay outside that folder.

Across 15 banks, the engine addresses 12,902,400 potential EFT account-rail combinations, comprising 3,360 Mozambican and 3,840 South African settlement accounts.

The sandbox scores at least 22,400 candidate paths on both banks, the rail, remaining room and past record, then shortlists eight paths for the allocator. A factored representation allows allocation across the wider network without materialising every combination. Live payments still use the desk’s eligible bank pairs.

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

Approved providers and their agents can commit USDC under owner-defined mandates. Providers receive 40% of net realised settlement margin attributable to deployed vault capital. Idle capital earns nothing. Returns depend on actual settlement outcomes.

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

## Research and evaluation

The published paper record is [Settlement Under Hidden Liquidity](https://zenodo.org/records/24773733). The current research package is in [`research/`](research/README.md).

Production operating metrics, the production engine, experimental simulators, shadow-only components and synthetic results are distinct.

The historical simulator comparison on scarce operating float remains reproducible:

| Policy | On-time settlement value per unit of capital |
|---|---:|
| Policy B | 0.902 |
| Trained Soft Actor-Critic | 1.088 |
| **Relative improvement** | **20.7%** |

This 20.7% figure is a historical simulator result. Policy B is a threshold heuristic that sets reserves, replenishment and route budgets from the current capacity belief. The historical comparison used one shared random stream, so later demand could diverge across policies, and the capital denominator added opening balances in different currencies as raw units. Policy 0 was omitted from that published table. Reproduce the historical table with `pnpm compare`.

The paired re-evaluation is `pnpm compare:paired`. It keeps demand, bank shocks and message draws independent of policy choice, and it reports capital sources separately. On that paired working-capital metric, Soft Actor-Critic remains ahead of Policy B. Sequential Policy 0 is also reported. These are synthetic results.

The broader research programme studies hidden liquidity, within-bank path information, shared bank constraints, customer delivery time, capital recovery, admission and commercially reliable throughput. Current findings are exploratory and use development seeds. Evaluation seeds 7000–7099 stay closed.

The production engine uses frozen Soft Actor-Critic weights. Production does not train on live money. Experimental residual modes, hybrid allocation and shadow mapping do not change live payment assignment.

Live settlement still depends on bank evidence, compliance holds, and the desk operating state.

## Reproduce the results

```bash
pnpm install
pnpm --dir functions install
pnpm test
pnpm compare
pnpm compare:paired
pnpm research:demo
pnpm replay:cycle
```

`pnpm test` runs every `*.test.ts` file and the capital-cycle replay. The two Firestore emulator files need Java 21 or newer locally; GitHub Actions uses Java 25. `pnpm compare` prints the historical held-out policy table on scarce operating float. `pnpm compare:paired` prints the paired comparison. `pnpm research:demo` runs a short synthetic demonstration. Longer research commands are listed in [`research/README.md`](research/README.md). `pnpm replay:cycle` replays one made-up capital cycle locally. In that replay, the Solana Pay transfer and the bank settlement are simulated.

These commands inspect and evaluate this repository. [LICENSE](LICENSE) makes the software available for inspection only. Viewing or running the published checks does not grant a right to use, copy, modify, or operate the software beyond that inspection.

## Engineering history

See the [engineering history](ENGINEERING.md) for implementation milestones, source commits and reproducible experiments.

## The app

This repository is the Next.js app and Firebase Functions backend for PAGA.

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
