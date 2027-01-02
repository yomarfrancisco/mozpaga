---
description: "After each cycle, PAGA puts a fingerprint of your statement on Solana. If the statement ever changes, the fingerprint won’t match."
---

# Check your statement

After each cycle, PAGA puts a fingerprint of your statement on Solana. If the statement ever changes, the fingerprint won’t match.

Running on Solana mainnet with demo figures.

## Only the fingerprint is public

Banks hold the payments. PAGA holds the accounts. You hold your statement, privately. Solana holds its fingerprint, publicly.

No names, bank accounts or amounts go on Solana.

## Three steps

1. **Once,** make a secret and keep it. Register the public key with `register_cycle_binding`. That registration covers every later cycle. The public demonstration still uses its own demo secret.
2. **After it settles,** download your proof with `get_cycle_statement_proof`.
3. **Check it** on the [proofs page](https://www.mozpaga.xyz/proofs/cycle?demo=true). Your browser asks Solana directly.

No account needed. [Try the demo](https://www.mozpaga.xyz/proofs/cycle?demo=true).

Or run it yourself:

```bash
node scripts/verify-cycle-statement.mjs \
  --bundle proof.json \
  --rpc https://solana-rpc.publicnode.com \
  --publisher PUBLISHER_AUTHORITY \
  --network mainnet-beta \
  --binding-secret YOUR_SECRET
```

You can choose your own Solana RPC. The checker calls only the address you pass.

The public demonstration files and standalone verifier are available without GitHub access:

- [Standalone verifier](https://www.mozpaga.xyz/cycle-commitment/verify-cycle-statement.mjs)
- [Corrected statement bundle](https://www.mozpaga.xyz/cycle-commitment/provider-partial-proof-r2.json)
- [Original statement bundle](https://www.mozpaga.xyz/cycle-commitment/provider-partial-proof-r1.json)
- [Synthetic binding retention file](https://www.mozpaga.xyz/cycle-commitment/provider-partial-binding.json)
- [Public publishing authority](https://www.mozpaga.xyz/cycle-commitment/publisher-public.json)

## What you’ll see

| Result | What it means |
|---|---|
| **Matches Solana** `current` | Nothing has changed, and there’s no newer version. |
| **Replaced** `superseded` | It’s genuine, but PAGA published a correction. |
| **Doesn’t match** `invalid` | Something changed, or the statement isn’t yours. |
| **Two versions** `conflict` | PAGA published conflicting versions. Don’t rely on either. |
| **Couldn’t finish** `inconclusive` | Solana didn’t return enough to be sure. Try again. |

## What a match proves

| Question | Answer |
|---|---|
| Has it changed since it was published? | No |
| Is it yours? | Yes, when checked with your secret |
| Were the amounts right? | Not proven |
| Did the bank payments arrive? | Not proven. [Check a payment](proof-of-payment.md) |
| Is every provider included? | Not proven |

The full design is in the [architecture note](https://github.com/yomarfrancisco/mozpaga/blob/main/docs/cycle-statement-architecture.md).
