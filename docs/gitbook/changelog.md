# Changelog

## 2027-01-02

- Public proofs at `/proofs` distinguish payment settlement evidence, capital statement verification, and treasury aggregates.
- The synthetic demonstration at `/proofs/cycle?demo=true` lets anyone verify a cycle statement against Solana without signing in. It now runs on Solana mainnet.
- Cycle statement verification is published on one page. The old trust page redirects to “What a match proves”. Authenticated statement download APIs remain forthcoming.

## 2026-12-29

- Sandbox `GET /api/sandbox/scenario` publishes the allocator odds for every split of the synthetic R22 000 payment, including the reallocation before and after the declines.
- Sandbox `GET /api/sandbox/scenario?payment=SANDBOX-WIDE` records a synthetic R600 000 payment: 22,400 scored paths, an eight-path shortlist, and the allocator split. An unknown `payment` value returns 400.
- The routing replay page shows those recorded odds. Live payments still use the desk’s eligible bank pairs.

## 2026-12-28

- Supported production APIs have a formal deprecation policy: planned breaking changes have a minimum 90-calendar-day notice, except for security, regulatory, fraud or financial-integrity exceptions. No production sunset date is published.
- Production handlers still enforce no application numeric rate limit. Public handlers record anonymised usage aggregates for later review. Those aggregates are not yet an adequate sample for numeric limits.
- A public infrastructure status page is published at `status.mozpaga.xyz` and `/status`. It does not report bank liquidity or corridor constraints, and it publishes no uptime percentage.
- `get_calendar` publishes the payout release times and the committed ZA and MZ holiday lists. Landing times remain on `get_payments.journeys`. A listed holiday does not by itself move a slot.
- `get_events` is a cursor-based settlement feed derived from this pairing’s payout journeys. It is not a webhook. `get_payments` remains the current snapshot.
- Generated REST tables escape nullable types so `string | null` stays in one column.
- `get_proof` `partNo` is documented as a positive integer, matching the handler.
- Public sandbox at `/api/sandbox` with synthetic journeys, proofs and vault reads.
- Production rate-limit decision recorded: no application numeric production limit.
- Sandbox proofs now use the same part counts and `get_proof` statuses as production. `SANDBOX-PROOF-1` is part 1 of 3.
- Sandbox `GET /api/sandbox/scenario` records a deterministic synthetic routing replay of `SANDBOX-REF`.
- Sandbox MCP `tools/list` follows pairing scopes. Settlement-agent and capital-agent sandbox journeys are on [Try the sandbox](quickstart/sandbox.md).
- Sandbox rate limit is 60 requests per minute per client IP on each server instance.
- Sandbox routing replay now publishes the allocation that would have been made without the new evidence. The outstanding R12 000 stays on `ROUTE_NORTH` without that evidence, and splits R5 000 / R7 000 after the liquidity declines.

## 2026-12-27

- Developer documentation rewritten for agents and API consumers.
- Settlement, capital-agent and local replay guides added.
- Desk and vault OpenAPI documents now include request, response and error shapes.
- REST reference generated from those OpenAPI documents.
- REST operations now include complete synthetic JSON examples.
- MCP tools reference generated from the unified catalog, with JSON-RPC envelopes.
- Settlement monitoring tutorial added.
- `get_cycle_risk` now returns `assessment`, so agents can distinguish a default risk split from an empirical one.
- `get_cycle_risk` no longer publishes placeholder probabilities or a `low` risk level. `risk` is `null`, `level` is `unassessed`, and observed `indicators` are included. Cycle rows are accounting records, not capital-return performance.
- Pay-in recognition now matches the monitored `paymentReference` to a journey. `lastPayIn` is recent account activity only.
- Capital-agent tutorial includes a labelled illustrative provider-allocation example.
- `get_proof` reads already published payout proofs for the paired account by `paymentReference` and optional `partNo`.
- Desk REST `get_proof` request examples now include the required `paymentReference`. Published request examples are checked against their schemas.
- `get_proof` returns every journey that shares a `paymentReference`. Published proof fields keep the stored public `paymentReference`, including `null`.
- `get_payments.journeys[]` includes `journeyId`, so agents can distinguish journeys that share a `paymentReference`.
- `POST /api/paga/revoke` revokes the current pairing. `POST /api/paga/rotate` issues a replacement key from a signed-in owner session. An `api_key` cannot rotate itself.
- Error catalogue, versioning policy, and the absence of an application numeric rate limit are documented on the errors page.

## 2026-12-09

- Developer documentation published at docs.mozpaga.xyz.
- Corridor sell margin set to **12% above base cost** (sell = mid × 1.176).
- Agent connect sheets are Cursor-only. The header spark starts the pairing journey.

## Earlier (product)

- Unified MCP `/api/paga/mcp` + `/api/paga/pair` with `corridor.read` / `vault.allocate`.
- Vault facility return rule: 40% of vault-attributable margin on used capital (see facility definition).
