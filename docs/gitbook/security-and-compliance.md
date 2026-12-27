# Security and compliance

## Licence

NASASA Network Agency holds FSP 52815. Econometrica (Pty) Ltd, operating as PAGA, is a juristic representative.

## KYC

End users complete KYC in the PAGA app. Agents do **not** perform KYC over MCP.

## What the API exposes

- Masked bank metadata (`get_linked_banks`)
- Payment refs and operational corridor fields (`get_payments`)
- Published payout-proof public fields for this pairing (`get_proof`)
- Vault positions and mandates for the paired owner

Treat all responses as **personal / financial data**. Store keys in a secret manager; never embed in client-side public repos.

## Key handling

- Pairing codes: 15 minutes, one-time
- API keys: bearer secret, revoke on disconnect or `POST /api/paga/revoke`
- Rotate: signed-in owner session only. An `api_key` cannot mint a replacement
- Vault writes: **SIWS** (Phantom) — PAGA does not hold agent private keys

## What an agent can never do

- Move customer **payouts** / call `split_payout` successfully under agent mandate
- Withdraw USDC to any wallet other than the registered redeem/deposit wallet
- Bypass scope checks (`vault.allocate` tools rejected without scope)

## Audit trail

Facility and desk activity are recorded in PAGA systems (activity feed, vault ledger). There is no public audit-log export API. Read `get_payments` and the vault history tools for the paired account.
