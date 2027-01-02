# Colosseum demonstration sequence

Synthetic devnet capital only. This is not a live money cycle.

## Sequence

1. Open `/proofs/cycle` and load the demo statement. The provider committed 8,000 USDC, 3,000 USDC was deployed, and provider earnings are the calculated share of realised margin.
2. Choose an independent Solana RPC and select **Verify independently**. The browser checks the statement locally. It does not ask PAGA whether the statement is valid.
3. Select **Change closing balance by 1 micro-USDC**, then verify again. The result is invalid.
4. Load the original revision 1 bundle after the correction has been published. Verification discovers revision 2 from Solana and reports the original statement as superseded.
5. Load another provider’s valid statement while retaining the original provider’s binding secret. Verification fails.
6. Point the RPC at an unavailable endpoint. Verification is inconclusive, not current.
7. Publication failure leaves the sealed snapshot in place. Settlement and withdrawals are not blocked. Reconciliation later publishes the commitment.

## Screenshots

Desktop and mobile captures of the principal states are in `demo/cycle-commitment/screenshots/`. The corrected statement captures are `07-corrected-desktop.png` and `07-corrected-mobile.png`.

## Independent commands

```bash
node scripts/verify-cycle-statement.mjs \
  --bundle demo/cycle-commitment/provider-partial-proof-r1.json \
  --rpc https://api.devnet.solana.com \
  --publisher PUBLISHER_AUTHORITY \
  --network devnet \
  --binding-secret RETAINED_SECRET_HEX
```

Revision 1 is superseded after the correction. Revision 2 is current. The original provider’s secret rejects the idle provider’s statement.
