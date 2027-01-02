---
description: "What a cycle-statement commitment proves, what the provider must retain, and what PAGA can still misreport."
---

# Cycle statement trust boundaries

A closed-cycle statement commitment lets a capital provider check what PAGA published for a settlement cycle. It is not proof of reserves, proof of bank settlement, or proof of accounting correctness.

The public demonstration uses synthetic capital on Solana Devnet. It does not publish live provider statements.

## What Solana independently proves

If verification returns `current` or `superseded`, the chosen RPC showed that:

- the expected publishing authority paid for a successful, finalized transaction
- the transaction is on the expected network
- the memo names the cycle, revision, Merkle root, and previous root
- the provider’s opened statement is included in that root
- the opened statement matches the secret the provider retained for that cycle
- later revisions, if any, were discovered from Solana

`superseded` means a later finalized revision names the earlier root. `conflict` means the checked history contains incompatible publications. `inconclusive` means the evidence is incomplete.

## What the provider must retain

- the verification bundle for the statement being checked
- the binding secret generated before settlement
- the expected publishing authority and network
- an independently chosen Solana RPC

Without the binding secret, another provider’s otherwise valid statement cannot be distinguished as a substitution. Without a complete view of the relevant publication history, a statement must not be treated as current.

The synthetic demonstration publishes a clearly labelled retention file so the public example can be checked. A real provider does not publish that secret.

## What PAGA can still misreport or omit

PAGA still prepares the statement amounts from its own ledger. The commitment proves that those amounts, once published, were not silently rewritten. It does not prove that:

- the ledger matched bank evidence
- every provider was included
- omitted capital, fees, or off-ledger movements did not exist
- a later operational correction will never be needed

## Trust boundary

| Check | Who performs it | What it relies on |
|---|---|---|
| Statement display | PAGA page or a downloaded bundle | PAGA prepared the amounts |
| Independent verification | Provider, agent, or this browser page | Solana RPC, publishing authority, opened statement, retained secret |
| Payment settlement evidence | Public payment proof | Bank settlement evidence for a paid part |
| Treasury aggregates | Public proofs page | Live aggregate treasury and vault totals |

A PAGA API field is not a verification result. The standalone verifier and the [proofs demonstration](https://www.mozpaga.xyz/proofs/cycle?demo=true) call Solana directly.

## What this release does not do

- It does not publish real provider statements.
- It does not enable mainnet cycle commitments.
- It does not add a Solana program.
- It does not change custody, allocation, routing, or payouts.
- Authenticated statement download APIs remain forthcoming and are not production endpoints today.
