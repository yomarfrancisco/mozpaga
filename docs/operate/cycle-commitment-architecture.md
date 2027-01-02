# Cycle commitment architecture

```mermaid
flowchart TD
  close[Cycle settle on existing capital ledger]
  cutoff[Sealed cycle-close record]
  snap[Immutable statement snapshot]
  tree[Blinded Merkle tree]
  job[Durable publish job]
  memo[Solana Memo transaction]
  bundle[Provider verification bundle]
  rpc[Independently chosen Solana RPC]
  verifier[Standalone verifier]

  close --> cutoff
  cutoff --> snap
  snap --> tree
  tree --> job
  job --> memo
  snap --> bundle
  bundle --> verifier
  memo --> rpc
  rpc --> verifier
```

Settlement records the cycle-close cutoff before publication. A Solana or RPC failure leaves that sealed record and the snapshot in place. The five-minute worker reconciles settled cycles that still lack a commitment and retries publication. Settlement does not wait for Solana.

## Why Merkle plus Memo

The existing Solana integration already uses JSON-RPC and the Memo program. One versioned Merkle root per cycle revision keeps on-chain size and fee constant as the provider count grows.

The public memo is:

```text
paga.cycle.v1|<network>|<cycleDay>|<revision>|<merkleRoot>|<previousRoot or ->
```

Each leaf is SHA-256 over a domain tag, the canonical statement encoding, a cycle-scoped provider binding commitment, and an independent 32-byte blinding value. The binding secret stays with the provider.

## Snapshot source

Statements are built only from the sealed cycle-close record:

- opening buckets recorded when the cycle is filled
- offered capital at open
- deployed capital from this cycle’s committed or settled offer slices
- principal returned at settle
- vault-attributable margin and the existing 40% provider share
- withdrawals paid through the settlement cutoff
- closing `suppliedUsdc` at that cutoff
- the provider binding commitment registered before settlement

Missing opening, margin, returned capital, or binding inputs leave the cycle in reconciliation. The snapshot does not invent zeros or later live balances.

If settlement finishes and the process exits before the close record is written, reconciliation retries that capture only while every provider position still carries the settlement timestamp and no later withdrawal exists. A later deposit or withdrawal leaves the cycle unpublished. It does not reconstruct a statement from later balances.

A later withdrawal after the sealed cutoff belongs to later balances. The sealed statement is not rewritten.

## Corrections

A finalised revision is never overwritten. An admin correction writes revision `n+1` from the sealed statements, records the share delta as an adjustment, and publishes a new memo that names the previous root. A provider holding only the original bundle discovers that correction from Solana.

## Publication safety

`capitalSettleCycle` and pending-reward payment await the cycle-close record, then start snapshotting without awaiting Solana. Failures are logged and do not fail settlement. The publisher retries queued and failed jobs, reclaims a job left `running` after a worker restart, and reconciles settled cycles whose commitment was never written.
