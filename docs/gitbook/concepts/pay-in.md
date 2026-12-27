# Pay-in and reference

A **pay-in** is the customer sending **MZN** to PAGA’s Mozambique operator account so the desk can convert and pay **ZAR**.

## Reference

Each payment carries an **operator reference** (ref). The customer must include it on the bank transfer so the desk can match funds.

Live pay-in accounts and helper amounts come from **`get_rates`** and the app.

## What agents see

- `get_rates` — pay-in helpers, sell rate and payout rules
- `get_payments` — reference, journeys, balances and recent activity. More than one journey can share a `paymentReference`; use `journeyId` to tell them apart

Agents **do not** create pay-ins for customers; they observe and advise.
