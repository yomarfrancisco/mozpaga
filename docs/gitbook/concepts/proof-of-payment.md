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

## How an agent obtains the identifier

The identifier is issued on the supported customer journey: the paid notification and the proof link in the PAGA app. Once that identifier is known, the agent can open `/v/{proofId}` or call the public GET above.

`get_payments` does not return a proof identifier. Agents cannot list proofs. Publishing is `POST /api/payout-proof/publish` with a signed-in user session, not an agent `api_key` tool.

Until a published identifier is available, monitor settlement from `get_payments.journeys`. See [Build a settlement monitoring agent](../guides/monitor-settlement.md).

Vault-related public proofs also exist under `/api/public/proofs` (facility proofs).
