# PAG rewards

## What PAG is

Off-chain **reward unit** accrued when vault USDC **funds deliveries** (capital in use). Stored as `pagAccrued` until claim.

## How USDC rewards are calculated (facility)

Per cycle (code / facility definition):

```text
marginVaultUsdc  = net realised margin on vault-funded settlement legs
providerPoolUsdc = marginVaultUsdc × 0.40
reward_i         = providerPoolUsdc × (used_i / totalVaultUsedUsdc)
```

Vault profit and vault loss on the same cycle are netted before the 40% share. Mixed desk/vault legs contribute only the vault ZAR share. `cycleReturnPct` is an opportunity quote only. It is not used as realised settle margin. Missing or partial settlement evidence leaves rewards pending. Confirmed zero margin, realised loss, or undeployed USDC pays zero.

Idle capital earns **nothing**. Desk-float margin under the daily ceiling is **not** shared with suppliers.

**Not a promised APY.** Utilisation and corridor margin vary — read live `get_terms` / charts.

## Claim

`claim_rewards` is **feature-gated / not enabled** for agents in current code. Do not instruct agents to claim until the gate is lifted.
