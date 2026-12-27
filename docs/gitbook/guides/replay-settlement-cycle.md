# Replay a settlement cycle

`pnpm replay:cycle` runs one deterministic settlement cycle on synthetic data. It is a local simulation. It is not live settlement evidence.

The Solana Pay transfer, Phantom signature, bank settlement and bank-evidence file are simulated. The replay exercises the live matcher, SIWS verification, capital ledger, desk-shortfall bridge, funding tags and realised-margin accounting. It does not call Solana or a bank.

## Prerequisites

- Node.js 22
- pnpm 10.16.0

```bash
pnpm install
pnpm --dir functions install
pnpm replay:cycle
```

The command needs no Firebase project, API keys or network access beyond dependency installation.

## What a successful replay shows

A successful replay shows that deposit recognition, mandate checks, residual USDC commitment, evidence matching, margin attribution and the 40% provider reward reconcile on one synthetic cycle.

## Expected output

The figures below are synthetic and stay the same on every run.

```text
PAGA capital cycle replay
Made-up data. Same numbers every run. No Firebase project, keys, or network.

Step 1. A provider deposits USDC through Phantom.
Simulated: the Solana Pay transfer. This replay does not call Solana.
Provider wallet 7v54NWdBtkjuAFJrLGsS2SXnuk8nKam81mZJeeYxVFi9
Unique transaction reference 2VDW9dFE1ZXz4zWAbaBDQFynNVdRpQ73HyfSHMzBSL6Z
Deposit 2,000 USDC to the PAGA treasury.
Made-up signature replay-usdc-deposit-not-a-real-solana-transaction

Step 2. The deposit is recognised and reconciled.
The live matcher found 2,000 USDC on reference 2VDW9dFE1ZXz4zWAbaBDQFynNVdRpQ73HyfSHMzBSL6Z from 7v54NWdBtkjuAFJrLGsS2SXnuk8nKam81mZJeeYxVFi9.
Ledger credit: supplied 2,000 USDC, offered 2,000 USDC, idle 0 USDC.

Step 3. An agent receives its owner's mandate.
Simulated: Phantom signed the SIWS challenge locally with a made-up key. No wallet app ran.
Owner signature verified for 7v54NWdBtkjuAFJrLGsS2SXnuk8nKam81mZJeeYxVFi9.
Mandate: max 5,000 USDC, corridor MZN_ZAR, min return 0%, max commitment 48h.

Step 4. A settlement request arrives that is larger than the desk float.
Request R136,200.00. Desk float ceiling R100,000.00.
Desk can book R100,000.00. Shortfall R36,200.00 = 2,000 USDC at 18.1 ZAR per USD.

Step 5. Residual vault USDC is committed to it.
FIFO fill committed 2,000 USDC against demand 2,000 USDC for cycle 2026-12-20.
That commitment backs R36,200.00 of residual settlement.
Position: used 2,000 USDC, offered 0 USDC.

Step 6. The banks settle and the evidence is matched.
Simulated: bank settlement and the bank evidence file. This replay does not call a bank.
Matched one reserve settlement of R136,200.00 at sell 4.4 / cost 4.0 MZN per ZAR.
Leg funding: mixed. Desk R100,000.00. Vault R36,200.00 on cycle 2026-12-20.

Step 7. Realised margin is attributed to the vault-funded legs.
Spread 54,480.00 MZN = 851.25 USDC at 64 MZN per USD.
Desk margin 625 USDC stays with PAGA. Vault margin 226.25 USDC.
Evidence complete: true. Reward decision: realised.

Step 8. The provider's reward and principal are reconciled.
Provider pool is 40% of vault margin: 90.50 USDC.
Principal returned 2,000 USDC. Reward 90.50 USDC.
Idle after settle 2,090.50 USDC. Used 0 USDC. Earned today 90.50 USDC.

Replay complete.
```

## Live operations

Live settlement still depends on bank evidence, compliance holds and the desk operating state. Use [Build a settlement capital agent](build-capital-agent.md) against the live corridor. Do not treat this replay as proof of a live payment.
