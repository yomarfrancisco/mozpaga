---
description: "How a capital provider verifies a closed-cycle statement against Solana without trusting PAGA."
---

# Cycle statement verification

When a vault settlement cycle is fully settled, PAGA writes an immutable snapshot of each provider’s capital statement and publishes a Merkle root to Solana. The provider, or their agent, can later reconstruct that commitment and check inclusion against the finalised transaction.

Solana is the public integrity layer. Bank evidence and off-chain capital accounting remain PAGA records. The commitment proves that a statement was fixed at publication time. It does not independently prove that a bank paid.

{% hint style="info" %}
This review implementation publishes to Solana **devnet** with synthetic capital only. It does not change custody, allocation, withdrawals, or the 40% provider share of vault-attributable margin.
{% endhint %}

## What a statement contains

Each provider statement records, in integer micro-USDC:

| Field | Meaning |
|---|---|
| Opening capital | `suppliedUsdc` recorded when the cycle is filled |
| USDC committed | Amount offered into the cycle, including capital that was not deployed |
| USDC actually deployed | Amount filled / used |
| Capital returned | Principal released back to idle at settle |
| Realised margin | Vault-attributable margin, pro-rata to deployed capital |
| Provider contractual share | Existing 40% share of that vault margin |
| Fees and deductions | Zero. The vault ledger has no such provider charge |
| Withdrawals | Withdrawals paid in this cycle window, plus principal released by a queued redemption at settle |
| Closing capital | `suppliedUsdc` at the sealed snapshot |
| Outstanding obligations or adjustments | Pending withdrawals, or the share delta from a later correction |

Idle or undeployed capital earns nothing. That is the existing vault rule.

## What Solana stores

One Memo transaction per cycle revision:

```text
paga.cycle.v1|<network>|<cycleDay>|<revision>|<merkleRoot>|<previousRoot or ->
```

The memo does not contain provider identity, customer identity, wallet association, bank account, invoice, payment amount, or statement amounts. Each statement is hashed with an independent 32-byte blinding value before it enters the tree.

The publishing authority is a dedicated fee-payer. It has no authority over provider funds or treasury withdrawals. The same interface can later be held by a Squads vault. This review does not introduce Squads.

## How to verify

{% stepper %}
{% step %}
### Download your bundle

After pairing, call `get_cycle_statement_proof` or `GET /api/vault/rest/v1/cycles/{cycleDay}/proof`. The response is scoped to the paired provider.
{% endstep %}
{% step %}
### Choose your own RPC

Use a Solana RPC you trust, for example `https://api.devnet.solana.com` for this demonstration. Do not treat a PAGA API field as the verification result.
{% endstep %}
{% step %}
### Run the standalone verifier

```bash
node scripts/verify-cycle-statement.mjs \
  --bundle demo/cycle-commitment/provider-partial-proof-r1.json \
  --rpc https://api.devnet.solana.com \
  --publisher PUBLISHER_AUTHORITY \
  --network devnet
```

The verifier authenticates the expected publisher and network, checks transaction success and finality, reconstructs the blinded commitment, and checks Merkle inclusion.
{% endstep %}
{% step %}
### Read the status

| Status | Meaning |
|---|---|
| `valid` | The statement matches the finalised commitment |
| `invalid` | Amounts, proof, publisher, network, or transaction failed |
| `pending` | Snapshot exists, or the transaction is not yet finalised |
| `superseded` | A later revision references this commitment. The historical statement still verifies |
{% endstep %}
{% endstepper %}

The same check is on the [proofs page](https://www.mozpaga.xyz/proofs/cycle). That page runs in the browser and calls only the RPC you enter.

## Corrections

A finalised commitment is never overwritten. A correction is a new revision whose memo names the previous Merkle root. Revision history is listed by `get_cycle_commitments`.

Without a trusted indexer, an observer can still:

- watch the publishing authority for `paga.cycle.v1` memos
- see a later revision that names the previous root
- see two finalised memos for the same cycle and revision with different roots

An observer cannot, from the chain alone:

- learn any provider’s amounts
- know that a provider was omitted from the tree
- know that PAGA’s off-chain ledger matched bank evidence

## Privacy residue

The public memo hides statement amounts. Residual leakage remains:

- publication time follows the existing cycle clock
- the fee payer is the publishing authority
- a downloaded proof reveals Merkle-path length, which bounds the provider count to the next power of two
- existing public USDC deposits and withdrawals already show treasury transfers

## Reproduce the demonstration

```bash
pnpm demo:cycle-commitment
```

The command uses made-up providers, publishes to Solana devnet, writes sample files under `demo/cycle-commitment/`, and prints the transaction signatures.
