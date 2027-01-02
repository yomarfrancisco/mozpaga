---
description: "How a capital provider verifies a closed-cycle statement against Solana without trusting PAGA."
---

# Cycle statement verification

When a vault settlement cycle is fully settled, PAGA writes a sealed snapshot of each provider’s capital statement and publishes one Merkle root to Solana. The provider, or an autonomous agent, can reconstruct that commitment, check it against a Solana RPC of their choice, and discover later corrections from Solana.

This is not proof of reserves, proof of bank settlement, or proof of accounting correctness. Solana shows what PAGA committed to, and whether a later correction superseded that commitment. See [Cycle statement trust boundaries](cycle-statement-trust.md).

{% hint style="info" %}
This review implementation publishes to Solana **devnet** with synthetic capital only. It does not change custody, allocation, withdrawals, or the 40% provider share of vault-attributable margin.
{% endhint %}

## What a statement contains

Each provider statement records, in integer micro-USDC:

| Field | Meaning |
|---|---|
| Capital committed | Amount offered into the cycle, including capital that was not deployed |
| Capital deployed | Amount filled / used |
| Capital unused | Committed minus deployed |
| Capital returned | Principal released back at settle |
| Realised margin | Vault-attributable margin, pro-rata to deployed capital |
| Provider earnings | Existing 40% share of that vault margin |
| Withdrawals | Withdrawals paid in the sealed cycle window, plus principal released by a queued redemption at settle |
| Closing capital | Opening capital plus provider earnings, minus withdrawals, at the cycle-close cutoff. On a correction this already includes the revised earnings |
| Outstanding capital | Pending withdrawals or redemption still open at the cutoff |

Idle or undeployed capital earns nothing. That is the existing vault rule. Fees and deductions are zero because the vault ledger has no such provider charge.

The statement also contains a cycle-scoped binding commitment. The provider retains the matching secret. The secret is not published.

## What Solana stores

One Memo transaction per cycle revision:

```text
paga.cycle.v1|<network>|<cycleDay>|<revision>|<merkleRoot>|<previousRoot or ->
```

The memo does not contain provider identity, wallet association, bank account, invoice, payment amount, statement amounts, or the binding secret. Each statement is hashed with an independent 32-byte blinding value before it enters the tree.

## Provider binding

Before settlement, the provider generates a cryptographically random 32-byte secret and retains it. The provider submits only the cycle-scoped hash:

```text
SHA-256(paga.cycle.binding.v1 || 0x00 || cycleDay || secret)
```

`POST /api/vault/rest/v1/cycle-binding` or `register_cycle_binding` stores that hash. A later statement whose binding commitment does not match the retained secret is rejected, even if the other statement is otherwise valid.

The binding establishes that the opened statement belongs to the secret holder for that cycle. It does not prove the amounts are economically correct. Because the commitment includes the cycle day, opening one statement does not link another cycle.

## How to verify

{% stepper %}
{% step %}
### Download your bundle

After pairing, call `get_cycle_statement_proof` or `GET /api/vault/rest/v1/cycles/{cycleDay}/proof`. The response is a PAGA record, not a verification result.
{% endstep %}
{% step %}
### Choose your own RPC

Use a Solana RPC you trust. Do not treat a PAGA API field as the verification result.
{% endstep %}
{% step %}
### Run the standalone verifier

```bash
node scripts/verify-cycle-statement.mjs \
  --bundle demo/cycle-commitment/provider-partial-proof-r1.json \
  --rpc https://api.devnet.solana.com \
  --publisher PUBLISHER_AUTHORITY \
  --network devnet \
  --binding-secret RETAINED_SECRET_HEX
```

The verifier checks the publishing authority, network, successful finalization, Merkle inclusion, provider binding, and later revisions. If the publication includes the cycle lookup account, the verifier reads that cycle-specific address and also reads publishing-authority signatures after the original transaction. Earlier publications without that account are discovered from the publishing authority’s history. It does not need a later bundle from PAGA.
{% endstep %}
{% step %}
### Read the status

| Status | Meaning |
|---|---|
| `current` | Valid and current as of the checked chain history |
| `superseded` | Valid, but a later finalized revision names this commitment |
| `invalid` | Amounts, proof, publisher, network, binding, or transaction failed |
| `conflict` | Conflicting publications for the same cycle |
| `inconclusive` | RPC failure, incomplete history, unpublished transaction, or missing binding secret |

A statement is never reported as current when the available evidence is insufficient.
{% endstep %}
{% endstepper %}

The same check is on the [proofs page](https://www.mozpaga.xyz/proofs/cycle). That page runs in the browser and calls only the RPC you enter.

## Corrections

A finalised commitment is never overwritten. A correction is a new revision whose memo names the previous Merkle root. A provider holding only the original bundle can discover that later publication from Solana.

The corrected statement shows the revised provider earnings and closing capital. The difference from the previous statement is labelled **Change from previous statement**. That change is already included in the revised earnings. It is not added again. The committed field `adjustmentsUnits` remains in the verification bundle so existing proofs stay valid.

## Reproduce the demonstration

```bash
pnpm demo:cycle-commitment
```

The command uses made-up providers, publishes to Solana devnet, and writes sample files under `demo/cycle-commitment/`.
