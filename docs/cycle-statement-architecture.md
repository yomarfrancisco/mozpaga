# Cycle statement architecture

This note holds the publication detail that sits behind [Check your statement](https://docs.mozpaga.xyz/concepts/cycle-statement-verification). The public demonstration runs on Solana mainnet with synthetic capital.

## What is published

One Memo transaction per cycle revision:

```text
paga.cycle.v1|<network>|<cycleDay>|<revision>|<merkleRoot>|<previousRoot or ->
```

The memo uses Solana’s Memo program `MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr`. It does not contain provider identity, wallet association, bank account, invoice, payment amount, statement amounts, or the binding secret.

A correction is a new revision. The earlier transaction stays on Solana.

## Publishing key, Squads, and the treasury

The demonstration publishing authority is `4H9Jd6Qe3SnELV1pu5r1piqS552tZLA5g98e4JkonwWN`. It is used only for the public demonstration. It is not the treasury wallet, and it is not the key for real statements.

This release does not put the publishing key in a Squads vault. Squads custody is a later control for the real publishing key. The demonstration key cannot move treasury funds.

The browser asks Solana directly. It does not send the check through a PAGA server. The page uses `https://solana-rpc.publicnode.com`, and if that provider does not answer it tries `https://moltnode.ag/solana`. You can choose your own Solana RPC.

## Solana program

This release does not add a custom Solana program. Publication is a signed Memo transaction. A dedicated program is not required for the independent check: the verifier reads the finalized memo, the Merkle root, and later revisions from Solana.

## Cost

Each cycle revision is one Memo transaction paid by the publishing key. There is no per-provider on-chain write. The two public demonstration revisions cost 0.00001 SOL in Solana fees.

## What a match does not prove

A match shows the statement has not changed since publication, and that it belongs to the holder of the retained secret. It does not prove the amounts were right, that the bank payments arrived, or that every provider was included.

## Public files

These files work without GitHub access:

- https://www.mozpaga.xyz/cycle-commitment/verify-cycle-statement.mjs
- https://www.mozpaga.xyz/cycle-commitment/provider-partial-proof-r2.json
- https://www.mozpaga.xyz/cycle-commitment/provider-partial-proof-r1.json
- https://www.mozpaga.xyz/cycle-commitment/provider-partial-binding.json
- https://www.mozpaga.xyz/cycle-commitment/publisher-public.json

Authenticated production tools named `register_cycle_binding` and `get_cycle_statement_proof` are not in the current production catalog. Until those APIs are released, use the public demonstration and the standalone verifier.
