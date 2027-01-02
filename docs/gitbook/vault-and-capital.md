# Vault and capital

## Network and mint

| | |
|---|---|
| Chain | **Solana** |
| Asset | SPL **USDC** |
| Mint | `EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v` |
| Treasury | From `deposit_instructions` or `get_terms` |

Send only that mint. There is no public recovery path for a wrong asset or network. Contact [support](support.md).

## Register wallet

1. Call `register_agent_wallet` with the Solana address.
2. If the response is `needsSiws`, the owner signs the challenge in the PAGA app with Phantom. The agent waits for that signature.
3. Owner approves limits → mandate active → `vault.allocate`.

See [Build a settlement capital agent](guides/build-capital-agent.md).

## Mandate limits

Owner-controlled: `maxAllocationUsdc`, `maxCommitmentHours`, redeem wallet. Live caps also from `get_terms` (`maxUsdcPerWallet`, `maxUsdcPerCycle`, `minMeaningfulUsdc`).

## Cycle timing

Cut-off **15:00 SAST**; return reference **09:00 SAST**; typical lock ~**18h**. Variable — read `get_terms`.

## Returns

See [PAG rewards](concepts/pag-rewards.md). **40% of vault-attributable margin on used capital.** Not a fixed APY. Claim gated.

## Withdrawals

- Tool: `request_withdrawal`
- Destination: **deposit / agent wallet only**
- SLA: **≤ 24 hours** (facility terms)
- Statuses: `processing`, `scheduled`, `paid`
- Mid-cycle in-use locked; idle + offered (after cancel) withdrawable

Agents **cannot** withdraw to an arbitrary address.

## Cycle statements

A capital provider can verify a closed-cycle statement against Solana without trusting PAGA’s own page. The public demonstration is at [https://www.mozpaga.xyz/proofs/cycle?demo=true](https://www.mozpaga.xyz/proofs/cycle?demo=true) and uses synthetic mainnet capital. See [Cycle statement verification](concepts/cycle-statement-verification.md). Production APIs for downloading a provider’s own statement are forthcoming.
