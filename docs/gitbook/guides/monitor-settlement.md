# Build a settlement monitoring agent

This tutorial builds a read-only agent that watches one operator payment from pay-in to payout. It uses live `corridor.read` tools. It does not move money, publish proofs, or treat a wallet balance change as confirmation of a particular payment. To try the same reads on synthetic data first, use [Try the sandbox](../quickstart/sandbox.md).

Agents cannot execute customer payouts. There are no agent webhooks. Poll `get_payments` for the current snapshot, and `get_events` for recorded changes. Start each `get_events` poll with no cursor, then pass `nextCursor` while `hasMore` is true. Keep the event ids you have already handled.

## What you need

1. A pairing from the PAGA app. See [Connect with Cursor](../quickstart/cursor.md).
2. The returned `api_key`.
3. The operator `paymentReference` for the payment you are watching. `get_rates` and `get_payments` both return the live pay-in accounts and the current reference.

```bash
curl -sS -X POST https://www.mozpaga.xyz/api/paga/pair \
  -H 'content-type: application/json' \
  -d '{"code":"ABCD-EFGH","name":"Cursor"}'
```

Save `api_key`. After pair the key has `corridor.read`. Vault tools stay hidden until the owner registers a wallet and activates a capital mandate. See [Pairing and scopes](../pairing-and-scopes.md).

## Evidence the agent can trust

Use the strongest transaction-specific field that is present. Stop at the first match. Do not promote a weaker signal.

| Rank | Evidence | Where | What it proves |
|---|---|---|---|
| 1 | Journey for this `paymentReference` | `get_payments.journeys[]` | Accepted amount, paid amount, remaining amount, slot times and slot status for that payment |
| 2 | Slot `status` and `paidZar` | `journeys[].slots[]` | Whether a planned part is `planned`, `due`, `paid`, `moved` or `failed`, including a partial `paidZar` |
| 3 | `lastPayout` | `get_payments.lastPayout` | The latest payout activity event. Match `amountValue`, `payoutBankTag` and time against the journey before treating it as this payment |
| 4 | `lastPayIn` | `get_payments.lastPayIn` | Recent MZN credit activity on the account. It has no `paymentReference` and does not confirm a particular payment |
| 5 | Published proof | `get_proof`, `/v/{id}` or `GET /api/public/payout-proof?id=` | A paid document for a part of this payment, after that proof has been published |

`yourWallet.zarBalance`, `zarBalance` and `liquidZar` are operator balances. They can change for reasons other than the payment you are watching. A balance change alone is not confirmation.

Confirm pay-in by matching the monitored `paymentReference` to a journey. If more than one journey has that reference, distinguish them by `journeyId`, `acceptedAtMs`, amounts and slots. `get_payments` does not return a proof identifier. After a part is paid, call `get_proof` with that `paymentReference`. Publishing remains an authenticated app path, not an agent tool.

## 1. Read the live quote and pay-in instructions

Re-fetch for every decision. The sell quote is live.

```bash
export PAGA_API_KEY='paga_…'

curl -sS -X POST https://www.mozpaga.xyz/api/desk/get_rates \
  -H 'content-type: application/json' \
  -H "authorization: Bearer $PAGA_API_KEY" \
  -d '{}'
```

Record:

- `sellRateMZNperZAR`
- `payInAccounts[]` (`bankShort`, `recipient`, `accountNumber`)
- `payoutRules.immediateCapZar` (R10 000)
- `payoutRules.releaseTimesSast` (`09:00`, `11:00`, `13:00`, `15:00`, `17:00`)
- `payoutRules.landingRule` — landing times live on the payment journey, not on a desk-wide cut-off

The same call over MCP:

```bash
curl -sS -X POST https://www.mozpaga.xyz/api/paga/mcp \
  -H "authorization: Bearer $PAGA_API_KEY" \
  -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"get_rates","arguments":{}}}'
```

MCP returns a JSON-RPC envelope. Read `result.structuredContent`, or parse `result.content[0].text`. REST returns the handler JSON directly. Full examples: [Desk REST](../rest/desk.md), [MCP tools](../mcp/tools.md).

## 2. Wait for the pay-in to be recognised

Poll `get_payments`. A customer PDF or screenshot is not recognition.

```bash
curl -sS -X POST https://www.mozpaga.xyz/api/desk/get_payments \
  -H 'content-type: application/json' \
  -H "authorization: Bearer $PAGA_API_KEY" \
  -d '{}'
```

Confirm pay-in by matching the monitored `paymentReference` to a journey in `get_payments.journeys`. `lastPayIn` is recent account activity only. It has no `paymentReference`. If no journey matches that reference, report recognition as unconfirmed. If more than one journey matches, use `journeyId`, `acceptedAtMs`, amounts and slots to identify the payment being watched.

The top-level `paymentReference` is the latest reference seen on activity. Confirm it against `journeys[].paymentReference`. A customer PDF or screenshot is not recognition.

## 3. Read the journey for this payment

Find the journey whose `paymentReference` matches the payment you are watching. `thisPayment` is the first incomplete journey, or the newest journey if every journey is complete. Prefer the explicit reference match.

On that journey:

- `totalZar` — ZAR owed for this pay-in
- `immediateZar` — the immediate part, capped at R10 000 when the total is above that
- `paidZar` / `remainingZar` / `complete`
- `nextLandingLabel` — next planned release for this payment
- `slots[]` — each part, with `kind`, `status`, `amountZar`, `paidZar`, `atLabel`

A payment of R10 000 or less is one immediate payout. A larger payment pays R10 000 immediately; the rest is planned onto later release times.

## 4. Partial settlement

Partial settlement is the normal case above R10 000.

Example shape, synthetic values:

- Immediate slot: `status: "paid"`, `amountZar: 10000`, `paidZar: 10000`
- Later slot: `status: "planned"`, `amountZar: 12000`, `paidZar: 0`
- Journey: `paidZar: 10000`, `remainingZar: 12000`, `complete: false`

A slot can also be partly paid: `paidZar` greater than 0 and less than `amountZar`. Report the paid amount on that slot. Do not mark the payment complete until `complete` is true and `remainingZar` is 0.

If `yourWallet.zarBalance` rose by 10 000 while two payments are open, that rise does not identify which payment moved. Use the journey for the reference you are watching.

## 5. Bank windows, delays and moved slots

Slots land on the release times in `payoutRules.releaseTimesSast`. `atLabel` is the planned time for that slot.

| Slot status | Meaning for the agent |
|---|---|
| `planned` | Scheduled. The release time has not been reached, or ops has not marked it due |
| `due` | The planned time has passed and the part is waiting to be released |
| `paid` | This part is fully paid. `paidAtLabel` is set |
| `moved` | The part was moved to a later release time. Quote the current `atLabel`, and keep the payment incomplete |
| `failed` | This part did not complete. Re-read the journey and activity. There is no public refund timetable |

If `nextLandingLabel` is later than the previous poll, or a slot is `due` or `moved`, report a delay against that payment. Do not invent a new cut-off. `get_calendar` publishes the release times and the committed ZA and MZ holiday lists. A listed holiday does not by itself move a slot. Re-read `get_payments` for the live plan.

`payoutBudget` is the 09:00–09:00 SAST cycle budget. It explains desk capacity. It is not proof that this payment was paid.

## 6. Decide that this payment is complete

Treat the payment as settled only when all of the following are true for the matching journey:

1. `complete` is `true`
2. `remainingZar` is `0`
3. every slot is `paid`, and each slot `paidZar` equals `amountZar`

Then you may cite `lastPayout` if its amount and bank tag agree with the last paid slot. If `lastPayout` belongs to a different amount or time, keep watching the journey.

## 7. Proof of payment

After a part is paid, look up already published proofs for this pairing:

```bash
curl -sS -X POST https://www.mozpaga.xyz/api/desk/get_proof \
  -H 'content-type: application/json' \
  -H "authorization: Bearer $PAGA_API_KEY" \
  -d '{"paymentReference":"EXAMPLE-REF"}'
```

Pass a positive integer `partNo` to read one payout part. Omit it to read every part of that payment. If `journeyCount` is greater than 1, `parts` is empty and each matching journey is in `journeys[]`.

| `status` | Meaning |
|---|---|
| `published` | Every requested part has a published proof |
| `partial` | Some parts are published, and others are unpaid or unpublished |
| `unpublished` | The requested part is paid, and no public proof record exists yet |
| `not_paid` | The requested part is not paid |
| `delayed` | The requested part is `due` or `moved` and is not paid |
| `not_found` | This pairing has no journey or published proof for that `paymentReference` |
| `unavailable` | The lookup failed. Re-read the journey and retry |

A published part returns the same public fields as `GET /api/public/payout-proof?id=`. Full account numbers and user ids are not included. `get_proof` does not publish a proof and does not list another account’s proofs.

When a proof identifier is already known, anyone can also open:

```text
https://www.mozpaga.xyz/v/PROOF_ID
```

```bash
curl -sS "https://www.mozpaga.xyz/api/public/payout-proof?id=PROOF_ID"
```

`get_payments` still does not return a proof identifier. See [Proof of payment](../concepts/proof-of-payment.md).

## 8. Read recorded settlement events

`get_events` returns journey events for this pairing, oldest first. Event types are `journey.accepted`, `slot.paid`, `slot.moved` and `journey.completed`. The feed is derived from the same journey records as `get_payments`. It does not include a proof identifier, and it is not a webhook.

```bash
curl -sS -X POST https://www.mozpaga.xyz/api/desk/get_events \
  -H 'content-type: application/json' \
  -H "authorization: Bearer $PAGA_API_KEY" \
  -d '{"paymentReference":"EXAMPLE-REF"}'
```

Page with `limit` from 1 to 50. When `hasMore` is true, call again with `cursor` set to `nextCursor`. Start each poll with no cursor, then pass `nextCursor` while `hasMore` is true. Keep the event ids you have already handled. The same id can appear again.

## 9. Polling loop

```text
pair → save api_key
loop:
  get_rates          # live quote and payout rules
  get_calendar       # release times and committed holiday lists
  get_payments       # journeys for this paymentReference
  get_events         # start with no cursor; follow nextCursor while hasMore
  if no journey matches this paymentReference: report recognition as unconfirmed
  if journey incomplete: report paidZar, remainingZar, nextLandingLabel, slot statuses
  if a slot is paid: get_proof for this paymentReference and part
  if journey complete: report settlement from the journey
```

Poll on the order of the release times, and again after a reported delay. Re-fetch; do not cache a plan across windows.

MCP clients call `tools/call` with `get_rates`, `get_calendar`, `get_payments`, `get_events` and `get_proof`. Authentication failures, missing scopes and owner-signature states are distinct. See [MCP overview](../mcp/overview.md).

## What this agent does not do

- It does not pay in, split, or approve customer payouts.
- It does not treat `zarBalance` as payment confirmation.
- It does not publish proofs, list another account’s proofs, or treat an unpublished paid part as a public proof.
- It does not allocate vault USDC. That is [Build a settlement capital agent](build-capital-agent.md).

## Next

- [How settlement works](../concepts/how-settlement-works.md)
- [Parts, windows and routes](../concepts/parts-windows-routes.md)
- [Desk REST](../rest/desk.md)
- [MCP tools](../mcp/tools.md)
