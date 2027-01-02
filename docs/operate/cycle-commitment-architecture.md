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
- the standing provider binding key registered once, or an unbound hash if that provider never registered

A missing secret does not block the cycle. The unbound hash cannot be matched by any secret. A replacement key applies only from its future cycle day. Demo statements keep the earlier per-cycle secret hash.

A filled cycle also needs the commit, sale, payment, return, and rates evidence rows. One missing row keeps the cycle open. Margin is the USDC that came back minus the USDC that was sold, using the recorded bank and USDC rates and costs. Quoted ticket rates are not used. The 40% provider share is paid in USDC. A cycle settled with the manual margin setting cannot publish a statement.

Missing opening, margin, or returned capital leaves the cycle in reconciliation. The snapshot does not invent zeros or later live balances.

If settlement finishes and the process exits before the close record is written, reconciliation retries that capture only while every provider position still carries the settlement timestamp and no later withdrawal exists. A later deposit or withdrawal leaves the cycle unpublished. It does not reconstruct a statement from later balances.

A later withdrawal after the sealed cutoff belongs to later balances. The sealed statement is not rewritten.

## Corrections

A finalised revision is never overwritten. An admin correction writes revision `n+1` from the sealed statements, records the share delta in the committed `adjustmentsUnits` field, and publishes a new memo that names the previous root. Revised provider earnings and closing capital already include that change. The proof page and API presentation label it **Change from previous statement**. A provider holding only the original bundle discovers that correction from Solana.

## Independent revision discovery

A verifier that only scans the publishing authority’s history must read every later publication by that authority. That is acceptable for the current devnet demonstration and becomes slower as publication volume grows.

The chosen Memo-compatible approach is a cycle lookup address:

```text
base58(SHA-256("paga.cycle.lookup.v1|<network>|<cycleDay>"))
```

New publications include that address as a readonly unsigned account. The address contains only the public network and cycle day. It does not contain provider identity, wallets, or amounts. A verifier holding the original bundle can then:

1. Confirm the original transaction.
2. Read signatures for the cycle lookup address.
3. Read publishing-authority signatures after the original transaction, so a later memo that omitted the lookup account is still found.
4. Report `inconclusive` if either history is incomplete.

Legacy publications that do not include the lookup account, including the 2026-12-29 demonstration proofs, still scan the publishing authority’s history.

| Approach | Verification cost | Trust | Privacy | Conflict detection | Scale |
|---|---|---|---|---|---|
| Publishing-authority history scan | Grows with every publication by that authority | Only the chosen RPC | Cycle day is already public in the memo | Finds tagged and untagged memos in the scanned window | Weak once history exceeds the scan limit |
| Cycle lookup address plus later publisher scan | Lookup cost grows with revisions of that cycle. Later publisher signatures are still read so an untagged correction cannot hide | Only the chosen RPC | Lookup address reveals only network and cycle day | Finds lookup-tagged revisions and later untagged memos | Strong for a recent statement. An old statement still reads later publisher signatures |
| PAGA-operated indexer | Low | Requires trusting PAGA or that indexer | Depends on the indexer | Only as complete as the indexer | Easy, but not independent |
| Independent third-party indexer | Low if the indexer is available | Requires trusting that indexer unless the client rechecks every cited transaction | Depends on the indexer | Same as the indexer | Useful as a hint, not as the source of truth |
| Minimal Solana program holding canonical revision state | One or a few account reads | Program rules, plus the chosen RPC | Can store only cycle, revision, and root | Can reject a second root for the same revision | Strongest long-term authority |

A PAGA database or PAGA indexer is not used for verification.

A Solana program is not required for the current Memo demonstration. It would become necessary if publication volume makes the later publishing-authority scan too expensive, or if lookup inclusion must be mandatory so an untagged memo cannot exist. The minimal program for later review would store, per network and cycle day, the latest revision, Merkle root, and previous root; accept an update only from the publishing authority; reject a revision that does not name the previous root; and require the cycle lookup account. This review does not introduce that program.

Incomplete lookup history, incomplete later publisher history, an unavailable RPC, or a scan that hits the page limit never produces `current`.

## Publication safety

`capitalSettleCycle` and pending-reward payment write a durable settle intent, await the cycle-close record, then start snapshotting without awaiting Solana. Failures are logged and do not fail settlement. The publisher retries queued and failed jobs, reclaims a job left `running` after a worker restart, and walks settled cycles in pages of 40 with a durable cursor. Successfully published cycles are skipped. Missing snapshots, unresolved accounting inputs, failed publications, stale pending commitments, and unrecoverable closes are written to `vaultCycleCommitmentOps/status`.
