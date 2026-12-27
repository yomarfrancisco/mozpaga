# PAGA

[![Test](https://github.com/yomarfrancisco/mozpaga/actions/workflows/test.yml/badge.svg)](https://github.com/yomarfrancisco/mozpaga/actions/workflows/test.yml)

Settlement infrastructure for licensed FX operators on corridors where bank liquidity is hidden.

## The problem

Banks ration dollars and local currency through queues, limits, and internal policy, so a payment can fail even when demand and accounts exist. PAGA has to infer that hidden capacity, split the obligation across legal routes, and keep enough float in place for settlement to continue.

## The paper

The mathematics is in [*Settlement Under Hidden Liquidity*](https://zenodo.org/records/24773733).

## The engine

The live settlement engine lives in `functions/src/engine/`. Firebase adapters stay outside that folder.

The corridor capacity is 12,902,400 EFT account-rail paths: 3,360 Mozambique settlement accounts by 3,840 South African settlement accounts across 15 banks. The engine scores at least 22,400 of those paths and can concurrently split one obligation across the full universe when required. That split is factored. The repo does not materialise 12,902,400 path objects.

| Paper section | Code | Test |
|---|---|---|
| §2.1–§2.2 capacity belief | `functions/src/engine/belief/` | `capacityBelief.test.ts`, `declineCause.test.ts` |
| §2.3 allocation | `functions/src/engine/allocation/` | `correlatedRouter.test.ts`, `surrogate.test.ts`, `pathUniverse.test.ts` |
| §3 control | `functions/src/engine/control/` | `sac.test.ts`, `ledgers.test.ts` |
| Execution and the US$5,000 gate | `functions/src/engine/execution/` | `bankLiaison.test.ts` |
| Simulator, replay, Appendix A | `functions/src/engine/simulator/` | `corridorSim.test.ts`, `replay.test.ts`, `appendixA.test.ts` |
| Live desk entry | `functions/src/engine/liveEngine.ts` | `liveEngine.test.ts` |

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
```

`pnpm test` runs every `*.test.ts` file. The two Firestore emulator files need Java 21 or newer locally; GitHub Actions uses Java 25. `pnpm compare` prints the held-out policy table.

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

The controller treats vault USDC as a funding source. That part is early.

## The app

This repository is the Next.js app and Firebase Functions backend for PAGA. The live corridor today is Mozambique ↔ South Africa. Developer docs are at [docs.mozpaga.xyz](https://docs.mozpaga.xyz).

```bash
pnpm dev
```

Open [http://localhost:5173](http://localhost:5173).

## Licence

Proprietary. Copyright Econometrica (Pty) Ltd. All rights reserved. See [LICENSE](LICENSE).

## Security

Report a vulnerability to [info@mozpaga.xyz](mailto:info@mozpaga.xyz). See [SECURITY.md](SECURITY.md).

## Contact

- Product / privacy: [info@mozpaga.xyz](mailto:info@mozpaga.xyz)
- Connectors: [hello@mozpaga.xyz](mailto:hello@mozpaga.xyz)
