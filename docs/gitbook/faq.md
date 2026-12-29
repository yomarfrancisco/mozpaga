# FAQ

Answers map to the questions developers ask first. Details live on the linked pages.

### 1. What can I build with this, in one paragraph?

Agents and services that **watch the MZ→ZA corridor** (rates, liquidity, payment progress) and optionally **allocate USDC under an owner mandate**. You cannot instruct payouts to customer banks. See [Overview](README.md).

### 2. MCP or REST? Same credentials?

Use **MCP** in agent hosts; **REST** in your own code. **Same pairing / `api_key`**. There is no official SDK. Use REST or MCP. See [MCP overview](mcp/overview.md) and [REST overview](rest/overview.md).

### 3. How do I get credentials without a sales call?

Sign up → Copy prompt in the app → `pair` with the code → save `api_key`. [Quickstart](quickstart/cursor.md).

### 4. Is there a sandbox or test mode with fake money?

Yes. Use the public sandbox: pair with code `SANDBOX`, then call `/api/sandbox`. All sandbox data is synthetic. See [Try the sandbox](quickstart/sandbox.md).

### 5. What can a paired agent do on day one?

**Day one:** `corridor.read` — `get_rates`, `get_calendar`, `get_payments`, `get_events`, `get_proof`, `get_linked_banks`, `get_mandate`, and `register_agent_wallet` (to unlock capital). **Not day one:** vault allocate tools until wallet + active mandate. **Never:** customer payouts. [Pairing and scopes](pairing-and-scopes.md).

### 6. Can an agent ever move a customer's payout?

**No.** Desk mandate forces `canSplitPayouts`, `canHoldRands`, and `canConvertReward` off. `split_payout` stays disabled for agent keys. Payouts are owner/app flows only.

### 7. How do I register an agent wallet and set a mandate?

`register_agent_wallet` with SIWS (Phantom). If the response is `needsSiws`, the owner signs in the PAGA app. Owner sets limits in the app (**Set limits** / Approve). Fields: `maxAllocationUsdc`, `maxCommitmentHours`, `redeemToWallet`, corridors, `minReturnPct`. [Mandate](concepts/mandate.md), [Vault and capital](vault-and-capital.md), [Build a settlement capital agent](guides/build-capital-agent.md).

### 8. Which chain and USDC contract? Wrong asset?

**Solana** mainnet. Mint `EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v` (native USDC). Send only that mint to the treasury from `deposit_instructions`. There is no public recovery API for a wrong mint or network. Contact [support](support.md).

### 9. How is the exchange rate determined? Quote validity?

Sell quote = ExchangeRate-API **mid × 1.05 × 1.12** (= mid × **1.176**). Base cost is mid × 1.05. Live value: `get_rates` or `GET /api/fx/latest` (MZN field is already sell). The agent API does not return a sell-quote expiry. Re-fetch for every decision. FX HTTP cache is ~120s server-side. [Rates and fees](concepts/rates-and-fees.md).

### 10. Where do fees appear?

**Included in the sell rate** (markup over mid/cost). There is no separate agent fee schedule in the MCP catalog. Desk/operator fee lines may appear in ledger copy — always prefer the quoted Mt/R from `get_rates`.

### 11. Payment lifecycle and notifications?

There are no agent outbound webhooks. Poll **`get_payments`** for the current snapshot: journeys, slot status and remaining amount. Poll **`get_events`** for recorded changes. Start each `get_events` poll with no cursor, then pass `nextCursor` while `hasMore` is true. Keep the event `id` values you have already handled. The same id can appear again. KYC stays in the PAGA app. [Payments](payments-and-guarantees.md). See [Build a settlement monitoring agent](guides/monitor-settlement.md).

### 12. How is a payment split into parts?

The desk plans **legs** across bank windows / channels. Agents **read** plan and activity; they do not choose or execute splits. See `get_payments` and desk activity. [Parts and windows](concepts/parts-windows-routes.md).

### 13. Bank window closes or a part fails?

Desk **reroutes** within operating rules. There is no public refund-timing table. Read `get_payments` and the in-app status, or contact [support](support.md). See [Payments and guarantees](payments-and-guarantees.md).

### 14. Limits and cut-offs?

- Customer payout landing times are on each payment’s journey in `get_payments`. Do not treat **15:00 SAST** as the time a customer payout lands.
- `get_calendar` publishes the release times (`09:00`, `11:00`, `13:00`, `15:00`, `17:00` SAST) and the committed ZA and MZ holiday lists. A listed holiday does not by itself move a slot.
- Vault cycle cut-off **15:00 SAST** and return reference **09:00 SAST** come from `get_terms`.
- Desk float ceiling referenced in terms: **R100,000 / user / day** (desk float).
- Vault caps: read live `get_terms` / `get_capacity` (`maxUsdcPerWallet`, `maxUsdcPerCycle`).
- Mandate: owner-set `maxAllocationUsdc`, `maxCommitmentHours`. Live values win. Read `get_mandate`.

### 15. Supported banks?

There is no static bank list in these docs. Read Moz pay-in banks from `get_rates` and SA payout banks from `get_linked_banks`. If a beneficiary bank is not linkable in-app, the owner must use a supported SA account.

### 16. Proof of payment programmatically?

Paired agents call `get_proof` with the journey `paymentReference` and optional `partNo`. Public page `https://www.mozpaga.xyz/v/{proofId}`. Data: `GET /api/public/payout-proof?id=`. `get_payments` does not return a proof identifier. [Proof](concepts/proof-of-payment.md).

### 17. Vault returns — how calculated, when, in what?

Suppliers earn **40% of vault-attributable margin** on capital **actually used**, not a fixed APY. Accrual unit **PAG**. Reward claim is not available to agents. Variable; read `get_terms` / facility docs. [PAG rewards](concepts/pag-rewards.md).

### 18. Withdrawals?

`request_withdrawal` → **deposit / agent wallet only**, SLA **≤24h**. Mid-cycle in-use capital cannot leave; idle/offered can (cancel offer first). Agents cannot withdraw to arbitrary addresses.

### 19. Rate limits, errors, idempotency?

Writes: send **`Idempotency-Key`**. Production handlers do not enforce an application numeric rate limit. Public handlers record anonymised usage aggregates and do not reject traffic for volume. The sandbox allows 60 requests per minute per client IP on each server instance. Retry with backoff on 5xx. Errors: see [Errors, limits and versioning](errors-and-ops.md).

### 20. Token scope, lifetime, revoke?

Scopes on the key: `corridor.read` always after pair; `vault.allocate` when wallet + active mandate. API keys do not expire. They remain valid until revoked. Disconnect in the app, or `POST /api/paga/revoke` with the current `api_key`. Rotate is `POST /api/paga/rotate` with a signed-in owner session. An `api_key` cannot rotate itself.

### 21. Personal / banking data?

`get_linked_banks` returns **masked** verified banks. Payments payloads include refs and operational fields needed for routing — not raw card data. Protect keys; treat responses as sensitive. [Security](security-and-compliance.md).

### 22. Regulatory boundaries?

NASASA Network Agency holds FSP 52815. Econometrica (Pty) Ltd, operating as PAGA, is a juristic representative. Corridor is MZ↔ZA. There is no published onboarding matrix for API consumers. Sign up in the app at [mozpaga.xyz](https://www.mozpaga.xyz).

### 23. Breaking changes?

Desk OpenAPI is version `1.0.0`. Vault REST is under `/api/vault/rest/v1`. Additive fields may appear without a path change. Breaking changes are recorded in the [changelog](changelog.md). Planned breaking changes to supported production APIs have a minimum 90-calendar-day notice, except for security, regulatory, fraud or financial-integrity exceptions. No production sunset date is currently published.

### 24. Help and response time?

`hello@mozpaga.xyz` (connectors), `info@mozpaga.xyz` (product/privacy). There is no published response-time SLA. Email those addresses for help.
