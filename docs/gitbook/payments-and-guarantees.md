# Payments and guarantees

## Commitment

Product goal: settle customer corridor payments with proof on the operating schedule. The research paper reports empirical settlement **within 18 hours** on authenticated records for the live corridor. App / vault copy also references **24h** windows for some withdrawals and UI cycles — **read live tools** for the case at hand; do not collapse all clocks into one number.

## On time

Plans expose expected land times and late/on-time chips in the app. Agents should quote **`get_payments`** and the live plan.

## Cut-offs and holidays

- Conversion / same-day vault notes: **15:00 SAST**
- Delivery reference: **09:00 SAST**
- Bank holidays: `get_calendar` publishes the committed ZA and MZ holiday lists and the payout release times. A listed holiday does not by itself move a slot. Landing times remain on `get_payments.journeys`. If a slot is moved, quote the current `atLabel`.

## Reroutes, failures, refunds

Desk may reroute parts when a window fails. There is no public failure-and-refund matrix. Read in-app status and `get_payments`, or contact [support](support.md).

## Limits

- Per-user desk float ceiling referenced in terms: **R100k/day** (desk float layer)
- There is no static per-payment or per-day customer limit table. Read live `get_rates` and `get_payments`.
- Vault: live `get_capacity` / `get_terms`

## Banks

Supported Moz pay-in and SA payout institutions are **live** in `get_rates` / `get_linked_banks` / app linking. Unsupported beneficiary banks cannot be paid via agent tools — owner links a supported SA account.

## Proof

[Proof of payment](concepts/proof-of-payment.md).
