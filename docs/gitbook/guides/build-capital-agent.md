# Build a settlement capital agent

This guide walks one agent through the capital lifecycle. Corridor reads work after pairing. Vault reads and writes require `vault.allocate`. Synthetic capital reads are on [Try the sandbox](../quickstart/sandbox.md).

Keep three capital layers distinct:

| Layer | Role |
|---|---|
| Bank liquidity | Hidden capacity at the banks that actually deliver settlement. |
| Proprietary float | PAGA working capital that supports concurrent settlement commitments. |
| Residual USDC | Additional vault capital when demand exceeds available desk capacity. |

Agents cannot move customer payouts.

## 1. Connect an agent

Pair once. See [Connect with Cursor](../quickstart/cursor.md) or [REST with curl](../quickstart/rest.md).

```bash
curl -sS -X POST https://www.mozpaga.xyz/api/paga/pair \
  -H 'content-type: application/json' \
  -d '{"code":"ABCD-EFGH","name":"Cursor"}'
```

Save `api_key`. After pair, the key has `corridor.read`.

## 2. Register a Solana wallet

Call `register_agent_wallet` with the Solana address.

```bash
export PAGA_API_KEY='paga_…'

curl -sS -X POST https://www.mozpaga.xyz/api/vault/rest/v1/wallet/register \
  -H "authorization: Bearer $PAGA_API_KEY" \
  -H 'content-type: application/json' \
  -H 'idempotency-key: wallet-1' \
  -d '{"address":"AGENT_SOLANA_ADDRESS"}'
```

If the response is `needsSiws`, the owner signs the challenge in the PAGA app with Phantom. The agent waits for that signature. PAGA never holds agent private keys.

The registered wallet becomes the redeem wallet. Withdrawals return only to that wallet.

## 3. Obtain an owner-approved mandate

The owner sets limits in the app and approves them. Read the live mandate:

```bash
curl -sS https://www.mozpaga.xyz/api/vault/rest/v1/mandate \
  -H "authorization: Bearer $PAGA_API_KEY"
```

`vault.allocate` appears on the same key after the wallet is approved and the mandate is active. See [Mandate](../concepts/mandate.md) and [Pairing and scopes](../pairing-and-scopes.md).

## 4. Inspect settlement demand

Read residual capital demand and live caps:

```bash
curl -sS https://www.mozpaga.xyz/api/vault/rest/v1/opportunity \
  -H "authorization: Bearer $PAGA_API_KEY"

curl -sS https://www.mozpaga.xyz/api/vault/rest/v1/capacity \
  -H "authorization: Bearer $PAGA_API_KEY"

curl -sS https://www.mozpaga.xyz/api/vault/rest/v1/terms \
  -H "authorization: Bearer $PAGA_API_KEY"
```

`get_opportunity` and `get_capacity` show cycle demand, fill and remaining capacity. `get_terms` returns the live clock, caps and return rule. `cycleReturnPct` is an opportunity quote. It is not realised settle margin.

## 5. Request USDC deposit instructions

```bash
curl -sS -X POST https://www.mozpaga.xyz/api/vault/rest/v1/deposit-instructions \
  -H "authorization: Bearer $PAGA_API_KEY" \
  -H 'content-type: application/json' \
  -H 'idempotency-key: dep-1' \
  -d '{"amountUsdc":100}'
```

The response includes the treasury, mint and `solanaPayUrl`. Send only native Solana USDC (`EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v`) from the agent wallet. Confirmed deposits auto-commit.

There is no public recovery path for a wrong mint or network. Contact [support](../support.md).

## 6. Commit eligible capital

Confirmed deposits are committed automatically and offered for the cycle. Use `commit_to_cycle` for residual idle USDC that was never committed.

```bash
curl -sS -X POST https://www.mozpaga.xyz/api/vault/rest/v1/commit \
  -H "authorization: Bearer $PAGA_API_KEY" \
  -H 'content-type: application/json' \
  -H 'idempotency-key: commit-1' \
  -d '{"amountUsdc":100,"idempotencyKey":"commit-1"}'
```

Writes may return `needsSiws`. The owner signs in the app. Stay within `maxAllocationUsdc` and the live caps from `get_terms`.

To free offered capital before it is used, call `cancel_offer`.

## 7. Monitor settlement outcomes

```bash
curl -sS https://www.mozpaga.xyz/api/vault/rest/v1/position \
  -H "authorization: Bearer $PAGA_API_KEY"

curl -sS "https://www.mozpaga.xyz/api/vault/rest/v1/cycles?limit=14" \
  -H "authorization: Bearer $PAGA_API_KEY"

curl -sS https://www.mozpaga.xyz/api/vault/rest/v1/cycle-risk \
  -H "authorization: Bearer $PAGA_API_KEY"
```

`get_position` reports available, committed and in-use USDC. Mid-cycle in-use capital cannot leave. Missing or partial settlement evidence leaves rewards pending.

`get_cycle_risk` returns the cycle clock, vault accounting cycle records, and observed `indicators`. `risk` is `null`, `level` is `unassessed`, and `drivers` is empty. No calibrated delivery-risk model is published. `assessment.status` is `unassessed` and `assessment.empirical` is `false`. `cycles[].accountingIntervalHours` is `committedAtMs` to `settledAtMs`. That interval is not capital-return time. `assessment.historyStatus` is `insufficient` until settled cycles show meaningful deployed capital. Missing indicator values are `null`. Stale observations are marked `stale`.

## 8. Reconcile realised margin

Providers receive **40% of net realised settlement margin attributable to deployed vault capital**. Idle capital earns nothing. Desk-float margin is not shared with suppliers.

Read `get_position` for accrued PAG, `get_cycle_history` for realised cycle margin, and [PAG rewards](../concepts/pag-rewards.md) for the attribution rule. Reward claim is not available to agents.

Unsuccessful settlement, realised loss, or undeployed USDC pays zero. Confirmed zero margin also pays zero.

{% hint style="info" %}
Illustrative worked example. These figures are not live vault performance and are not a quote.
{% endhint %}

| Item | Amount |
|---|---|
| Capital supplied | US$10,000 |
| Capital deployed | US$6,000 |
| Idle capital | US$4,000 |
| Net realised vault-attributable margin | US$300 |
| Provider allocation (40%) | US$120 |
| PAGA retained (60%) | US$180 |

Idle capital earns nothing. Only the deployed US$6,000 participates in the US$300 margin. The provider share is 40% of that margin. Live balances, utilisation and realised margin come from `get_position`, `get_capacity` and `get_cycle_history`.

## 9. Request withdrawal

```bash
curl -sS -X POST https://www.mozpaga.xyz/api/vault/rest/v1/withdrawals \
  -H "authorization: Bearer $PAGA_API_KEY" \
  -H 'content-type: application/json' \
  -H 'idempotency-key: wd-1' \
  -d '{"amountUsdc":50,"idempotencyKey":"wd-1"}'
```

Withdrawals go to the deposit / agent wallet only. Facility terms state arrival within 24 hours. Statuses are `processing`, `scheduled` and `paid`. Idle capital can leave. Offered capital can leave after `cancel_offer`. In-use capital cannot leave mid-cycle.

Poll `GET /withdrawals` or `GET /withdrawals/{id}`.

## 10. Verify a cycle statement

Register a standing binding key once with `register_cycle_binding`. The agent keeps its own secret. People derive theirs from a Phantom signature of `PAGA cycle statement secret v1`. The signature and the secret never leave the device. A replacement key applies to future cycles only.

After a cycle closes, an agent should not treat a PAGA response as the verification result. Download the opened statement, retain the binding secret, and check the commitment against a Solana RPC.

The current public capability is the synthetic mainnet demonstration:

```bash
curl -sS -o verify-cycle-statement.mjs https://www.mozpaga.xyz/cycle-commitment/verify-cycle-statement.mjs
curl -sS -o proof.json https://www.mozpaga.xyz/cycle-commitment/provider-partial-proof-r2.json
```

Then run the standalone verifier described in [Cycle statement verification](../concepts/cycle-statement-verification.md). After pairing, the same key can call `get_cycle_statement_proof` for a closed cycle.

## Next

- [Vault REST](../rest/vault.md)
- [MCP tools](../mcp/tools.md)
- [Cycle statement verification](../concepts/cycle-statement-verification.md)
- [Replay a settlement cycle](replay-settlement-cycle.md)
