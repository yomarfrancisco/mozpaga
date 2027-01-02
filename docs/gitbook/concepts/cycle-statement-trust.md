---
description: "What a cycle-statement commitment proves, what the provider must retain, and what PAGA can still misreport."
---

# Cycle statement trust boundaries

A closed-cycle statement commitment lets a capital provider check what PAGA published for a settlement cycle. It is not proof of reserves, proof of bank settlement, or proof of accounting correctness.

## What Solana independently proves

If verification returns `current` or `superseded`, the chosen RPC showed that:

- the expected publishing authority paid for a successful, finalised transaction
- the transaction is on the expected network
- the memo names the cycle, revision, Merkle root, and previous root
- the provider’s opened statement is included in that root
- the opened statement matches the secret the provider retained for that cycle
- later revisions, if any, were discovered from the cycle lookup address when the publication includes that account, otherwise from the publishing authority’s history

`superseded` means a later finalised revision names the earlier root. `conflict` means the checked history contains incompatible publications. `inconclusive` means the evidence is incomplete.

## What the provider must retain

- the verification bundle for the statement being checked
- the binding secret generated before settlement
- the expected publishing authority and network
- an independently chosen Solana RPC

Without the binding secret, another provider’s otherwise valid statement cannot be distinguished as a substitution. Without a complete view of the relevant publication history, a statement must not be treated as current.

The cycle lookup address is derived from the public network and cycle day. It does not contain provider identity, wallet addresses, or amounts. A publication that includes that account can be found from that address. The verifier also reads publishing-authority signatures after the original transaction, so a later memo that omitted the lookup account is still found.

## What PAGA can still misreport or omit

PAGA still prepares the statement amounts from its own ledger. The commitment proves that those amounts, once published, were not silently rewritten. It does not prove that:

- the ledger matched bank evidence
- every provider was included
- omitted capital, fees, or off-ledger movements did not exist
- a later operational correction will never be needed

If PAGA never publishes a settled cycle, the provider sees a missing commitment, not a false current statement. Reconciliation retries publication. If the cycle-close record itself was never written, reconciliation recaptures it only while every provider position still reflects the settlement cutoff. A later capital movement leaves the statement unpublished rather than rebuilt from later balances. Publication failure does not reverse settlement or block withdrawals.

## Conflicting commitments

An observer of the publishing authority can detect two finalised memos for the same cycle and revision with different roots, a broken revision sequence, or a later revision that does not name the previous root. The verifier reports `conflict` in those cases.

The observer cannot learn omitted providers or statement amounts from the chain alone.

## What Squads multisig would add

A Squads vault could hold the publishing authority so that one operator key cannot publish or correct a commitment alone. That changes who can authorise publication. It does not make the statement a proof of reserves or bank settlement, and it does not put statement amounts on chain.

This review does not introduce Squads.

## What would require a Solana program

A Solana program would be required to enforce publication rules on chain, such as rejecting a revision that does not name the previous root, requiring the cycle lookup account, or requiring a multisig before a memo is accepted as a cycle commitment. Memo publication alone records what the publishing authority signed. It does not execute those rules.

Cycle lookup addresses make revision discovery efficient for publications that include the lookup account. They do not make an untagged memo impossible. The verifier therefore also reads publishing-authority signatures after the original transaction. A program would be required to make the lookup account mandatory, to keep canonical revision state, and to avoid reading later publishing-authority history as volume grows. This review does not introduce that program. Incomplete history still never produces a `current` result.

## Publication costs

The 2026-12-29 devnet demonstration paid **5,000 lamports** for the first publication and **5,000 lamports** for the correction. Each successful Memo transaction used the base fee only. A retry after an RPC failure sends another transaction if the first send never landed; a resumed signature is reused when the original transaction can still be found.

At that fee, one cycle revision costs 0.000005 SOL. Ten corrections or retries would cost 0.00005 SOL, plus any priority fee a future mainnet publisher chooses to add. Provider funds are not used. These figures are publication fees, not settlement costs.
