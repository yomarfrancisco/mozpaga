# Parts, windows and routes

Large ZAR deliveries are often **split into parts** that land across **bank windows** (channels / cut times), not as a single wire.

## Route / plan

The desk builds a payout journey for each accepted pay-in: immediate part, later slots, amounts and planned land times. Agents read that journey from **`get_payments`**.

## Agent role

- **Read** journey progress, slot status and remaining amount.
- **Never** choose payout banks or execute `split_payout` — disabled for agent keys.

## Live values

Window availability and slot times change through the day. Re-call `get_payments`, `get_calendar` and `get_rates` rather than caching a journey.
