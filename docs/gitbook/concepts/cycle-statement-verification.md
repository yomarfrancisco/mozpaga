---
description: "How a capital provider verifies a closed-cycle statement against Solana without trusting PAGA."
---

# Cycle statement verification

A capital provider needs to know what happened to committed USDC after a settlement cycle closes. PAGA can show that statement in an app or API. Independent verification lets the provider, or an autonomous agent, check the published commitment against Solana without treating PAGA’s own page as the result.

{% hint style="info" %}
The public demonstration uses synthetic capital on Solana Devnet. Production statement download APIs are not released yet. This page does not change custody, allocation, withdrawals, or the 40% provider share of vault-attributable margin.
{% endhint %}

## Commercial purpose

Once capital is committed, the provider should be able to check the closed-cycle statement later, including after a correction. The commitment records what PAGA published. Solana shows whether that commitment is still the latest finalized revision. That is useful to investors, developers, and agents that allocate capital without a person watching every cycle.

This is not proof of reserves, proof of bank settlement, or proof of accounting correctness. See [Cycle statement trust boundaries](cycle-statement-trust.md).

## Architecture

```mermaid
flowchart LR
  A[Off-chain settlement] --> B[Capital accounting]
  B --> C[Private provider statements]
  C --> D[Merkle commitment]
  D --> E[Solana publication]
  E --> F[Independent verification]
```

Settlement happens off-chain. PAGA accounts the cycle, prepares a private statement for each provider, blinds those statements into a Merkle tree, and publishes one root. Anyone with the opened statement can recompute the leaf and check the root on Solana.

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
| Closing capital | Opening capital plus provider earnings, minus withdrawals |

Idle or undeployed capital earns nothing. That is the existing vault rule.

## What Solana stores

One Memo transaction per cycle revision:

```text
paga.cycle.v1|<network>|<cycleDay>|<revision>|<merkleRoot>|<previousRoot or ->
```

The memo does not contain provider identity, wallet association, bank account, invoice, payment amount, statement amounts, or the binding secret.

## Provider and agent lifecycle

1. Before settlement, the provider retains a 32-byte binding secret and keeps only its cycle-scoped hash.
2. After the cycle is fully settled, PAGA publishes the commitment. In this public release, the live demonstration uses already published synthetic Devnet statements.
3. The provider or agent opens the retained statement and checks it against a Solana RPC of their choice.
4. If a later revision exists, the verifier discovers it from Solana. A statement is never reported as current when the available history is incomplete.

Authenticated production endpoints for downloading a provider’s own statement are forthcoming. Until those APIs are released, use the public demonstration and the standalone verifier.

## Public demonstration

Open [the synthetic statement](https://www.mozpaga.xyz/proofs/cycle?demo=true). The page loads a populated Devnet example with no sign-in and no wallet.

Download the standalone verifier and bundles from PAGA, without GitHub access:

- [Standalone verifier](https://www.mozpaga.xyz/cycle-commitment/verify-cycle-statement.mjs)
- [Corrected statement bundle](https://www.mozpaga.xyz/cycle-commitment/provider-partial-proof-r2.json)
- [Original statement bundle](https://www.mozpaga.xyz/cycle-commitment/provider-partial-proof-r1.json)
- [Synthetic binding retention file](https://www.mozpaga.xyz/cycle-commitment/provider-partial-binding.json)
- [Public publishing authority](https://www.mozpaga.xyz/cycle-commitment/publisher-public.json)

The binding file is synthetic demonstration retention material. A real provider keeps that secret privately.

## Working example

```bash
curl -sS -o verify-cycle-statement.mjs https://www.mozpaga.xyz/cycle-commitment/verify-cycle-statement.mjs
curl -sS -o proof.json https://www.mozpaga.xyz/cycle-commitment/provider-partial-proof-r2.json
curl -sS -o binding.json https://www.mozpaga.xyz/cycle-commitment/provider-partial-binding.json
curl -sS -o publisher.json https://www.mozpaga.xyz/cycle-commitment/publisher-public.json

node verify-cycle-statement.mjs \
  --bundle proof.json \
  --rpc https://api.devnet.solana.com \
  --publisher 3Rv4hEhdsn92vjstUw7cBkBAKY87bb7qUAC5VtXzjzcY \
  --network devnet \
  --binding-secret "$(node -e "process.stdout.write(JSON.parse(require('fs').readFileSync('binding.json','utf8')).bindingSecretHex)")"
```

The verifier checks the publishing authority, network, successful finalization, Merkle inclusion, provider binding, and later revisions. It calls only the RPC you pass.

## Devnet transactions

- [Revision 1](https://explorer.solana.com/tx/4fcc5j6p4T2PAkbyLnvxC49eSJgck7uUoCbaWzP6mhiaskvVRxK58DXs8b5pQiCEMgF5gnpa1kcz5VCc1jkiaxmx?cluster=devnet)
- [Revision 2](https://explorer.solana.com/tx/2eTRJcKiPG7SFNgAkWRQKUcmPQETf7f13NXAPqWKUTUcTsnPh1Q3VNSXvg2zifqx612EBHHBfwcf5Wsvzgn1wo8r?cluster=devnet)

Publishing authority: `3Rv4hEhdsn92vjstUw7cBkBAKY87bb7qUAC5VtXzjzcY`

## Corrections

A finalized commitment is never overwritten. A correction is a new revision whose memo names the previous Merkle root. A provider holding only the original bundle can discover that later publication from Solana.

The corrected statement shows the revised provider earnings and closing capital. The difference from the previous statement is labelled **Change from previous statement**. That change is already included in the revised earnings. It is not added again.

On the demonstration cycle `2026-12-29`, revision 1 reports provider earnings of 17.142857 USDC and closing capital of 8017.142857 USDC. Revision 2 reports earnings of 20.571429 USDC and closing capital of 8020.571429 USDC. The change is 3.428572 USDC.

## Verification statuses

| Status | Meaning |
|---|---|
| `current` | Valid and current as of the checked chain history |
| `superseded` | Valid, but a later finalized revision names this commitment |
| `invalid` | Amounts, proof, publisher, network, binding, or transaction failed |
| `conflict` | Conflicting publications for the same cycle |
| `inconclusive` | RPC failure, incomplete history, unpublished transaction, or missing binding secret |

A statement is never reported as current when the available evidence is insufficient.
