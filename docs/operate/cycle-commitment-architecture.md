# Cycle commitment architecture

```mermaid
flowchart TD
  close[Cycle settle on existing capital ledger]
  snap[Immutable statement snapshot]
  tree[Blinded Merkle tree]
  job[Durable publish job]
  memo[Solana Memo transaction]
  bundle[Provider verification bundle]
  rpc[Independently chosen Solana RPC]
  verifier[Standalone verifier]

  close --> snap
  snap --> tree
  tree --> job
  job --> memo
  snap --> bundle
  bundle --> verifier
  memo --> rpc
  rpc --> verifier
```

Settlement, capital recovery, and withdrawals finish before publication. A Solana or RPC failure leaves the snapshot in place and retries the job. The publishing key is a fee-payer only.

## Why Merkle plus Memo

The existing Solana integration already uses JSON-RPC and the Memo program. One versioned Merkle root per cycle revision keeps on-chain size and fee constant as the provider count grows. A per-provider transaction would publish one fee per statement and would make provider participation easier to correlate from transaction volume.

The public memo is:

```text
paga.cycle.v1|<network>|<cycleDay>|<revision>|<merkleRoot>|<previousRoot or ->
```

Each leaf is SHA-256 over a domain tag, the canonical statement encoding, and an independent 32-byte blinding value. The tree is padded to the next power of two. The public root does not include the exact provider count. A downloaded proof still reveals path length, which bounds the count to that power of two.

## Snapshot source

Statements are built from the existing vault ledger after the cycle is fully settled:

- opening buckets recorded when the cycle is filled
- offered capital at open, including capital that was offered and not deployed
- deployed capital from this cycle’s committed or settled offer slices
- principal returned at settle
- vault-attributable margin and the existing 40% provider share, pro-rata to deployed capital
- withdrawals paid in this cycle window, plus principal released by a queued redemption at settle
- closing `suppliedUsdc`

Fees and deductions are zero because the vault ledger has no such provider charge. Providers who never offered into the cycle are outside the existing offer book and are not added as a new accounting class.

A later withdrawal after the sealed snapshot belongs to the next cycle’s opening and closing balances. The sealed statement is not rewritten.

## Corrections

A finalised revision is never overwritten. An admin correction writes revision `n+1`, recomputes margin and share from the sealed statements, records the share delta as an adjustment, and publishes a new memo that names the previous root.

Without a trusted indexer, an observer of the publishing authority can see later revisions and conflicting roots for the same cycle and revision. The chain alone cannot show omitted providers or whether bank evidence matched the ledger.

## Residual privacy

The memo contains no provider identity, customer identity, wallet, bank account, invoice, or amount. Residual leakage remains:

- publication follows the existing cycle clock
- the fee payer is the publishing authority
- proof path length bounds provider count
- existing public USDC deposits and withdrawals already show treasury transfers

## Publication safety

`capitalSettleCycle` and pending-reward payment call `snapshotSettledCycleSafe` without awaiting Solana. Failures are logged. The five-minute publisher retries queued and failed jobs and reclaims a job left `running` after a worker restart. Settlement does not wait for that worker.
