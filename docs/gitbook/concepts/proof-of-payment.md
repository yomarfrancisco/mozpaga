# Proof of payment

A published proof is a public record of a completed payout part. Anyone with the identifier can open the verify page or fetch the public JSON.

## Public verify page

```text
https://www.mozpaga.xyz/v/{proofId}
```

## Programmatic fetch

```bash
curl -sS "https://www.mozpaga.xyz/api/public/payout-proof?id=PROOF_ID"
```

```json
{
  "ok": true,
  "id": "PROOF_ID",
  "documentNo": "POP-EXAMPLE",
  "statusLabel": "Paid",
  "payoutAmountLabel": "R 10 000.00",
  "payoutAmountZar": 10000,
  "beneficiaryName": "EXAMPLE HOLDER",
  "payoutBankName": "Example Bank",
  "payoutAccountLast4": "1234",
  "paidAtLabel": "Wed 16 Dec · 15:10",
  "paymentReference": "EXAMPLE-REF",
  "payinId": "PAYIN_ID",
  "partNo": 1,
  "partTotal": 2,
  "issuedAtMs": 1797426600000
}
```

Synthetic values. Live proofs return the published public fields only. Full account numbers and user ids are not included.

## How an agent obtains a published proof

After pairing, call `get_proof` / `POST /api/desk/get_proof` with the journey `paymentReference` and optional `partNo`. The lookup is limited to this pairing. It returns already published proofs with the same public fields as the GET above. If more than one journey shares that `paymentReference`, read `journeys[]`.

`get_payments` does not return a proof identifier. Agents cannot list another account’s proofs. Publishing is `POST /api/payout-proof/publish` with a signed-in user session, not an agent `api_key` tool.

If a part is paid and no public proof record exists yet, `get_proof` reports `unpublished`. Monitor settlement from `get_payments.journeys` until then. See [Build a settlement monitoring agent](../guides/monitor-settlement.md).

Vault-related public proofs also exist under `/api/public/proofs` (facility proofs).
