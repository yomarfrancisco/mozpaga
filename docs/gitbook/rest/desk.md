# Desk REST

Base: `https://www.mozpaga.xyz/api/desk`  
OpenAPI: `https://www.mozpaga.xyz/api/desk/openapi`

All desk tools are **POST**. Prefer `Authorization: Bearer`. ChatGPT Actions may pass `api_key` in the JSON body.

REST returns the handler JSON directly. MCP wraps the same JSON in a JSON-RPC result. See [MCP tools](../mcp/tools.md).

Planned breaking changes to supported production APIs have a minimum 90-calendar-day notice, except where security, regulatory compliance, fraud prevention or financial integrity requires a faster change. No production sunset date is currently published. See [Errors, limits and versioning](../errors-and-ops.md#deprecation-and-sunset).

| Method | Path | Scope | Notes |
|---|---|---|---|
| POST | `/pair` | none | Pair with a pairing code and receive an api_key |
| POST | `/get_rates` | corridor.read | Live sell rate, payout rules, pay-in accounts and conversion helpers |
| POST | `/get_calendar` | corridor.read | Published payout release times and committed ZA and MZ holiday lists |
| POST | `/get_payments` | corridor.read | Operator reference, balances, payout journeys and recent activity |
| POST | `/get_events` | corridor.read | Cursor-based settlement events derived from this pairing’s journeys |
| POST | `/get_proof` | corridor.read | Read already published payout proofs for this pairing |
| POST | `/get_linked_banks` | corridor.read | Verified payout bank accounts, masked |
| POST | `/get_mandate` | corridor.read | Scopes and desk or vault mandates for this pairing |
| POST | `/split_payout` | unavailable | Split a ZAR payout across verified linked banks |


## POST /pair

Pair with a pairing code and receive an api_key

- **Method and URL:** `POST https://www.mozpaga.xyz/api/desk/pair`
- **Scope:** `none`
- **Authentication:** none

Exchange the 15-minute pairing code from the PAGA app. Save api_key for later tools.

#### Request

| Field | Type | Required | Description |
|---|---|---|---|
| `code` | string | required | Pairing code, for example ABCD-EFGH |
| `name` | string | optional | Cursor, OpenClaw, Claude or ChatGPT |

#### Example request

```bash
export PAGA_API_KEY='paga_…'

curl -sS -X POST https://www.mozpaga.xyz/api/desk/pair \
  -H 'content-type: application/json' \
  -d '{"code":"ABCD-EFGH","name":"Cursor"}'
```

#### Example request body

```json
{
  "code": "ABCD-EFGH",
  "name": "Cursor"
}
```

#### Example response

Synthetic values. Live amounts, rates, account numbers and wallets come from the authenticated call.

```json
{
  "ok": true,
  "api_key": "paga_…",
  "agent_name": "Cursor",
  "scopes": [
    "corridor.read"
  ],
  "desk_mandate": {
    "canReadRates": true,
    "canReadPayments": true,
    "canSplitPayouts": false,
    "canHoldRands": false,
    "canConvertReward": false,
    "maxSplitLegs": 5
  },
  "vault_mandate": null,
  "mcp_server": "https://www.mozpaga.xyz/api/paga/mcp",
  "desk_rest": "https://www.mozpaga.xyz/api/desk",
  "vault_rest": "https://www.mozpaga.xyz/api/vault/rest/v1",
  "openapi_desk": "https://www.mozpaga.xyz/api/desk/openapi",
  "openapi_vault": "https://www.mozpaga.xyz/api/vault/rest/v1/openapi.json",
  "note": "Store api_key. One key for corridor + vault (when scoped). Authorization: Bearer <api_key>. Payouts disabled."
}
```

#### Response fields

| Field | Type | Required | Description |
|---|---|---|---|
| `ok` | boolean | optional | True when the call succeeded. |
| `api_key` | string | optional | Bearer key for later REST and MCP calls. Store it. It is shown once. |
| `agent_name` | string | optional | Name sent with the pairing code. |
| `scopes` | array | optional | Access granted to this key. corridor.read is always present after pairing. vault.allocate appears after wallet approval and an active mandate. |
| `desk_mandate` | object | optional | Desk permissions on this key. |
| `vault_mandate` | object \| null | optional | Vault limits set by the owner. Null until a mandate is active. |
| `mcp_server` | string | optional | MCP URL for this environment. |
| `desk_rest` | string | optional | Desk REST base URL. |
| `vault_rest` | string | optional | Vault REST base URL. |
| `openapi_desk` | string | optional | Desk OpenAPI document. |
| `openapi_vault` | string | optional | Vault OpenAPI document. |
| `note` | string | optional | Handler note for this response. Read it with the payload. |

#### Errors

| Status | Meaning |
|---|---|
| 400 | Validation failed |

##### 400

```json
{
  "error": "Validation failed"
}
```

## POST /get_rates

Live sell rate, payout rules, pay-in accounts and conversion helpers

- **Method and URL:** `POST https://www.mozpaga.xyz/api/desk/get_rates`
- **Scope:** `corridor.read`
- **Authentication:** Bearer `api_key`

#### Request

| Field | Type | Required | Description |
|---|---|---|---|
| `api_key` | string | optional | api_key returned by pair. REST clients should send Authorization: Bearer. ChatGPT Actions may pass api_key in the JSON body. |

#### Example request

```bash
export PAGA_API_KEY='paga_…'

curl -sS -X POST https://www.mozpaga.xyz/api/desk/get_rates \
  -H "authorization: Bearer $PAGA_API_KEY" \
  -H 'content-type: application/json' \
  -d '{}'
```

#### Example request body

```json
{}
```

#### Example response

Synthetic values. Live amounts, rates, account numbers and wallets come from the authenticated call.

```json
{
  "ok": true,
  "corridor": "MZN_ZAR",
  "sellRateMZNperZAR": 4.25,
  "sellRateDisplay": "4.25 Mt/R",
  "payoutRules": {
    "immediateCapZar": 10000,
    "immediateRule": "Up to and including R10 000 in one payout is paid immediately. Amounts above that pay R10 000 immediately; the rest is paid in parts at the release times.",
    "releaseTimesSast": [
      "09:00",
      "11:00",
      "13:00",
      "15:00",
      "17:00"
    ],
    "dailyBudgetZar": 10000000,
    "cycle": "09:00–09:00 SAST",
    "budgetRule": "R10m per 09:00–09:00 SAST cycle, committed when a pay-in is accepted, first come first served. Any overflow rolls to the next cycle.",
    "landingRule": "When a payment lands is on that payment’s journey (get_payments.journeys / slots), not a desk-wide cut-off."
  },
  "payByBanks": "BIM or Moza (also FNB / Standard — same reference)",
  "payInAccounts": [
    {
      "id": "EXAMPLE",
      "bankShort": "BANK",
      "bankFull": "Example Bank",
      "recipient": "EXAMPLE RECIPIENT",
      "accountNumber": "ACCOUNT_FROM_GET_RATES"
    }
  ],
  "convert": {
    "zarToMzn": {
      "1000": 4250,
      "95000": 403750
    },
    "mznToZar": {
      "100000": 23529.41,
      "300000": 70588.24
    },
    "rule": "ZAR→MZN and MZN→ZAR use live sell rate with 2 decimal (cent) rounding."
  },
  "howToAnswerLanding": "Do not quote a 15:00 cut-off or a next-morning 09:00 as when money lands. Landing times are on each payment in get_payments.journeys.",
  "note": "Live sell quote only — re-fetch for every question. Not a fixed APY. No future/discount prices."
}
```

#### Response fields

| Field | Type | Required | Description |
|---|---|---|---|
| `ok` | boolean | optional | True when the call succeeded. |
| `corridor` | string | optional | Corridor code. MZN_ZAR is Mozambique to South Africa. |
| `sellRateMZNperZAR` | number | optional | Sell rate in meticais per rand. |
| `sellRateDisplay` | string | optional | Same sell rate, formatted for display, for example 4.25 Mt/R. |
| `payoutRules` | object | optional | Published payout rules for this desk. |
| `payByBanks` | string | optional | Banks the customer can pay into. The payment reference stays the same. |
| `payInAccounts` | array | optional | Pay-in accounts to quote to the customer. |
| `convert` | object | optional | Worked conversions at the current sell rate. |
| `howToAnswerLanding` | string | optional | Instruction for quoting when money lands. Use the payment journey, not a 15:00 cut-off. |
| `note` | string | optional | Handler note for this response. Read it with the payload. |

##### `payoutRules`

| Field | Type | Description |
|---|---|---|
| `immediateCapZar` | number | Rand amount paid immediately. Amounts at or below this are paid in one payout. Unit: ZAR. |
| `immediateRule` | string | Plain-language rule for the immediate payout. |
| `releaseTimesSast` | array | Clock times in South African Standard Time when later payout parts are released. |
| `dailyBudgetZar` | number | Desk payout budget for one 09:00–09:00 SAST cycle. Unit: ZAR. |
| `cycle` | string | Desk cycle window, 09:00–09:00 SAST. |
| `budgetRule` | string | How the cycle budget is committed and how overflow rolls forward. |
| `landingRule` | string | Landing times live on each payment journey, not on a desk-wide cut-off. |

##### `payInAccounts`

| Field | Type | Description |
|---|---|---|
| `id` | string | Pay-in account id. |
| `bankShort` | string | Short bank code. |
| `bankFull` | string | Full bank name. |
| `recipient` | string | Pay-in recipient name. |
| `accountNumber` | string | Pay-in account number. |

#### Errors

| Status | Meaning |
|---|---|
| 400 | Validation failed |
| 401 | Missing, invalid or revoked api_key |
| 403 | Mandate does not allow this tool |

##### 400

```json
{
  "error": "Validation failed"
}
```

##### 401

```json
{
  "error": "Missing Bearer token"
}
```

##### 403

```json
{
  "error": "Mandate does not allow reading rates"
}
```

## POST /get_calendar

Published payout release times and committed ZA and MZ holiday lists

- **Method and URL:** `POST https://www.mozpaga.xyz/api/desk/get_calendar`
- **Scope:** `corridor.read`
- **Authentication:** Bearer `api_key`

Read-only operating calendar. Returns timezone Africa/Johannesburg, the 09:00–09:00 SAST cycle, the published release times, and the committed ZA and MZ holiday lists. Optional year filters to one published year. Landing times remain on get_payments.journeys. The live payout planner does not skip a date solely because it is a weekend or a listed holiday.

#### Request

| Field | Type | Required | Description |
|---|---|---|---|
| `api_key` | string | optional | api_key returned by pair. REST clients should send Authorization: Bearer. ChatGPT Actions may pass api_key in the JSON body. |
| `year` | integer | optional | Optional published calendar year, for example 2026 |

#### Example request

```bash
export PAGA_API_KEY='paga_…'

curl -sS -X POST https://www.mozpaga.xyz/api/desk/get_calendar \
  -H "authorization: Bearer $PAGA_API_KEY" \
  -H 'content-type: application/json' \
  -d '{}'
```

#### Example request body

```json
{}
```

#### Example response

Synthetic values. Live amounts, rates, account numbers and wallets come from the authenticated call.

```json
{
  "ok": true,
  "timezone": "Africa/Johannesburg",
  "cycle": "09:00–09:00 SAST",
  "releaseTimesSast": [
    "09:00",
    "11:00",
    "13:00",
    "15:00",
    "17:00"
  ],
  "years": [
    "2026"
  ],
  "holidays": {
    "2026": {
      "ZA": [
        {
          "date": "2026-01-01",
          "name": "New Year's Day"
        },
        {
          "date": "2026-03-21",
          "name": "Human Rights Day"
        },
        {
          "date": "2026-04-03",
          "name": "Good Friday"
        },
        {
          "date": "2026-04-06",
          "name": "Family Day"
        },
        {
          "date": "2026-04-27",
          "name": "Freedom Day"
        },
        {
          "date": "2026-05-01",
          "name": "Workers' Day"
        },
        {
          "date": "2026-06-16",
          "name": "Youth Day"
        },
        {
          "date": "2026-08-09",
          "name": "National Women's Day"
        },
        {
          "date": "2026-08-10",
          "name": "National Women's Day (observed)"
        },
        {
          "date": "2026-09-24",
          "name": "Heritage Day"
        },
        {
          "date": "2026-12-16",
          "name": "Day of Reconciliation"
        },
        {
          "date": "2026-12-25",
          "name": "Christmas Day"
        },
        {
          "date": "2026-12-26",
          "name": "Day of Goodwill"
        }
      ],
      "MZ": [
        {
          "date": "2026-01-01",
          "name": "New Year's Day"
        },
        {
          "date": "2026-02-03",
          "name": "Heroes' Day"
        },
        {
          "date": "2026-04-07",
          "name": "Women's Day"
        },
        {
          "date": "2026-05-01",
          "name": "Workers' Day"
        },
        {
          "date": "2026-06-25",
          "name": "Independence Day"
        },
        {
          "date": "2026-09-07",
          "name": "Victory Day"
        },
        {
          "date": "2026-09-25",
          "name": "Armed Forces Day"
        },
        {
          "date": "2026-10-04",
          "name": "Peace and Reconciliation Day"
        },
        {
          "date": "2026-12-25",
          "name": "Christmas Day"
        }
      ]
    }
  },
  "landingRule": "When a payment lands is on that payment’s journey (get_payments.journeys / slots), not a desk-wide cut-off.",
  "note": "These are the published release times and the committed ZA and MZ holiday lists. A payment’s landing times remain on get_payments.journeys. The live payout planner places slots on the release times and does not skip a date solely because it is a weekend or a listed holiday. If a slot is moved, quote the current atLabel."
}
```

#### Response fields

| Field | Type | Required | Description |
|---|---|---|---|
| `ok` | boolean | optional | True when the call succeeded. |
| `timezone` | string | optional | Timezone used for calendar times. Africa/Johannesburg. |
| `cycle` | string | optional | Cycle window. |
| `releaseTimesSast` | array | optional | Clock times in South African Standard Time when later payout parts are released. |
| `years` | array | optional | Years covered by the holiday lists. |
| `holidays` | object | optional | Committed holiday lists by year, then by country. |
| `landingRule` | string | optional | Landing times live on each payment journey, not on a desk-wide cut-off. |
| `note` | string | optional | Handler note for this response. Read it with the payload. |

#### Errors

| Status | Meaning |
|---|---|
| 400 | Validation failed |
| 401 | Missing, invalid or revoked api_key |
| 403 | Mandate does not allow this tool |

##### 400

```json
{
  "error": "Validation failed"
}
```

##### 401

```json
{
  "error": "Missing Bearer token"
}
```

##### 403

```json
{
  "error": "Mandate does not allow reading rates"
}
```

## POST /get_payments

Operator reference, balances, payout journeys and recent activity

- **Method and URL:** `POST https://www.mozpaga.xyz/api/desk/get_payments`
- **Scope:** `corridor.read`
- **Authentication:** Bearer `api_key`

Journeys are the transaction-specific settlement record. journeys lists every payment for this pairing. A wallet balance change alone does not confirm a particular payment. This payload does not include a proof identifier.

#### Request

| Field | Type | Required | Description |
|---|---|---|---|
| `api_key` | string | optional | api_key returned by pair. REST clients should send Authorization: Bearer. ChatGPT Actions may pass api_key in the JSON body. |

#### Example request

```bash
export PAGA_API_KEY='paga_…'

curl -sS -X POST https://www.mozpaga.xyz/api/desk/get_payments \
  -H "authorization: Bearer $PAGA_API_KEY" \
  -H 'content-type: application/json' \
  -d '{}'
```

#### Example request body

```json
{}
```

#### Example response

Synthetic values. Live amounts, rates, account numbers and wallets come from the authenticated call.

```json
{
  "ok": true,
  "paymentReference": "EXAMPLE-REF",
  "fundAccountNumber": "ACCOUNT_FROM_GET_RATES",
  "fundBankShort": "BANK",
  "payInAccounts": [
    {
      "id": "EXAMPLE",
      "bankShort": "BANK",
      "bankFull": "Example Bank",
      "recipient": "EXAMPLE RECIPIENT",
      "accountNumber": "ACCOUNT_FROM_GET_RATES"
    }
  ],
  "yourWallet": {
    "mznBalance": 0,
    "zarBalance": 12000,
    "liquidZar": 0,
    "meaning": "THIS operator's balances in PAGA."
  },
  "payoutRules": {
    "immediateCapZar": 10000,
    "immediateRule": "Up to and including R10 000 in one payout is paid immediately. Amounts above that pay R10 000 immediately; the rest is paid in parts at the release times.",
    "releaseTimesSast": [
      "09:00",
      "11:00",
      "13:00",
      "15:00",
      "17:00"
    ],
    "dailyBudgetZar": 10000000,
    "cycle": "09:00–09:00 SAST",
    "budgetRule": "R10m per 09:00–09:00 SAST cycle, committed when a pay-in is accepted, first come first served. Any overflow rolls to the next cycle.",
    "landingRule": "When a payment lands is on that payment’s journey (get_payments.journeys / slots), not a desk-wide cut-off."
  },
  "payoutBudget": {
    "cycleKey": "2026-12-16",
    "cycleStartAtMs": 1797404400000,
    "cycleEndAtMs": 1797490800000,
    "cycleStartLabel": "Wed 16 Dec 09:00 SAST",
    "cycleEndLabel": "Thu 17 Dec 09:00 SAST",
    "budgetZar": 10000000,
    "committedZar": 22000,
    "remainingZar": 9978000,
    "meaning": "R10m per 09:00–09:00 SAST cycle, committed at acceptance, first come first served. Overflow rolls to the next cycle."
  },
  "journeys": [
    {
      "journeyId": "EXAMPLE-REF",
      "paymentReference": "EXAMPLE-REF",
      "acceptedAtMs": 1797422400000,
      "acceptedAtLabel": "Wed 16 Dec 14:00 SAST",
      "mznAccepted": 93500,
      "sellRate": 4.25,
      "totalZar": 22000,
      "immediateZar": 10000,
      "paidZar": 10000,
      "remainingZar": 12000,
      "complete": false,
      "nextLandingAtMs": 1797498000000,
      "nextLandingLabel": "Thu 17 Dec 11:00 SAST",
      "payoutBankTag": "ABSA",
      "slots": [
        {
          "id": "example-journey-imm",
          "kind": "immediate",
          "status": "paid",
          "amountZar": 10000,
          "paidZar": 10000,
          "atMs": 1797426000000,
          "atLabel": "Wed 16 Dec 15:00 SAST",
          "paidAtMs": 1797426600000,
          "paidAtLabel": "Wed 16 Dec 15:10 SAST"
        },
        {
          "id": "example-journey-s1",
          "kind": "slot",
          "status": "planned",
          "amountZar": 12000,
          "paidZar": 0,
          "atMs": 1797498000000,
          "atLabel": "Thu 17 Dec 11:00 SAST",
          "paidAtMs": null,
          "paidAtLabel": null
        }
      ]
    }
  ],
  "thisPayment": {
    "journeyId": "EXAMPLE-REF",
    "paymentReference": "EXAMPLE-REF",
    "acceptedAtMs": 1797422400000,
    "acceptedAtLabel": "Wed 16 Dec 14:00 SAST",
    "mznAccepted": 93500,
    "sellRate": 4.25,
    "totalZar": 22000,
    "immediateZar": 10000,
    "paidZar": 10000,
    "remainingZar": 12000,
    "complete": false,
    "nextLandingAtMs": 1797498000000,
    "nextLandingLabel": "Thu 17 Dec 11:00 SAST",
    "payoutBankTag": "ABSA",
    "slots": [
      {
        "id": "example-journey-imm",
        "kind": "immediate",
        "status": "paid",
        "amountZar": 10000,
        "paidZar": 10000,
        "atMs": 1797426000000,
        "atLabel": "Wed 16 Dec 15:00 SAST",
        "paidAtMs": 1797426600000,
        "paidAtLabel": "Wed 16 Dec 15:10 SAST"
      },
      {
        "id": "example-journey-s1",
        "kind": "slot",
        "status": "planned",
        "amountZar": 12000,
        "paidZar": 0,
        "atMs": 1797498000000,
        "atLabel": "Thu 17 Dec 11:00 SAST",
        "paidAtMs": null,
        "paidAtLabel": null
      }
    ]
  },
  "mznBalance": 0,
  "zarBalance": 12000,
  "liquidZar": 0,
  "firstPayoutStatus": null,
  "lastPayIn": {
    "routingAction": "mzn_received",
    "amountValue": 93500,
    "amountCurrency": "MZN",
    "createdAtMs": 1797422400000,
    "title": "Pay-in received",
    "body": null
  },
  "lastPayout": {
    "routingAction": "payout_confirmed",
    "amountValue": 10000,
    "amountCurrency": "ZAR",
    "payoutBankTag": "ABSA",
    "createdAtMs": 1797426600000,
    "title": "Payout confirmed",
    "body": null
  },
  "payments": [
    {
      "id": "example-activity",
      "kind": "payout",
      "routingAction": "payout_confirmed",
      "title": "Payout confirmed",
      "body": null,
      "amountValue": 10000,
      "amountCurrency": "ZAR",
      "paymentReference": "EXAMPLE-REF",
      "payoutBankTag": "ABSA",
      "createdAtMs": 1797426600000
    }
  ],
  "howToAnswerLanding": "Quote journeys[].nextLandingLabel and journeys[].slots for THIS payment. Never quote a 15:00 cut-off, a next-morning 09:00, or an R100 000 instant cap.",
  "note": "Confirm pay-in by matching the monitored paymentReference to a journey. lastPayIn is recent account activity only and has no paymentReference. If no journey matches, report recognition as unconfirmed. If more than one journey shares that paymentReference, distinguish them by journeyId, acceptedAtMs, amounts and slots. A customer PDF or screenshot is not recognition."
}
```

#### Response fields

| Field | Type | Required | Description |
|---|---|---|---|
| `ok` | boolean | optional | True when the call succeeded. |
| `paymentReference` | string \| null | optional | Customer payment reference used to match a pay-in to a journey. |
| `fundAccountNumber` | string \| null | optional | Pay-in account number for this pairing, when one is set. |
| `fundBankShort` | string \| null | optional | Short bank code for that pay-in account. |
| `payInAccounts` | array | optional | Pay-in accounts to quote to the customer. |
| `yourWallet` | object | optional | This operator’s balances in PAGA. |
| `payoutRules` | object | optional | Published payout rules for this desk. |
| `payoutBudget` | object | optional | Current 09:00–09:00 SAST payout budget. |
| `journeys` | array | optional | Payout journeys for this pairing. This is the settlement record for each payment. |
| `thisPayment` | object \| null | optional | The open journey, or the first journey if none is open. Null when there is no journey. |
| `mznBalance` | number | optional | Metical balance. Unit: MZN. |
| `zarBalance` | number | optional | Rand balance. Unit: ZAR. |
| `liquidZar` | number | optional | Liquid rand balance on the rand wallet. Unit: ZAR. |
| `firstPayoutStatus` | string \| null | optional | First-payout hold on the rand wallet. awaiting_details: payout details are still needed. awaiting_payout: details are in and the payout is waiting. done: the first payout finished. Null when this hold is not in use. |
| `lastPayIn` | object \| null | optional | Most recent pay-in activity. This is account activity, not proof that a named payment was recognised. |
| `lastPayout` | object \| null | optional | Most recent payout activity. |
| `payments` | array | optional | Recent account activity. A wallet change here does not confirm a named payment. |
| `howToAnswerLanding` | string | optional | Instruction for quoting when money lands. Use the payment journey, not a 15:00 cut-off. |
| `note` | string | optional | Handler note for this response. Read it with the payload. |

##### `payInAccounts`

| Field | Type | Description |
|---|---|---|
| `id` | string | Pay-in account id. |
| `bankShort` | string | Short bank code. |
| `bankFull` | string | Full bank name. |
| `recipient` | string | Pay-in recipient name. |
| `accountNumber` | string | Pay-in account number. |

##### `yourWallet`

| Field | Type | Description |
|---|---|---|
| `mznBalance` | number | Metical balance. Unit: MZN. |
| `zarBalance` | number | Rand balance. Unit: ZAR. |
| `liquidZar` | number | Liquid rand balance on the rand wallet. Unit: ZAR. |
| `meaning` | string | Plain-language meaning of this object. |

##### `payoutRules`

| Field | Type | Description |
|---|---|---|
| `immediateCapZar` | number | Rand amount paid immediately. Amounts at or below this are paid in one payout. Unit: ZAR. |
| `immediateRule` | string | Plain-language rule for the immediate payout. |
| `releaseTimesSast` | array | Clock times in South African Standard Time when later payout parts are released. |
| `dailyBudgetZar` | number | Desk payout budget for one 09:00–09:00 SAST cycle. Unit: ZAR. |
| `cycle` | string | Desk cycle window, 09:00–09:00 SAST. |
| `budgetRule` | string | How the cycle budget is committed and how overflow rolls forward. |
| `landingRule` | string | Landing times live on each payment journey, not on a desk-wide cut-off. |

##### `payoutBudget`

| Field | Type | Description |
|---|---|---|
| `cycleKey` | string | Cycle identifier, usually the cycle start date. |
| `cycleStartAtMs` | number | Cycle start as Unix milliseconds. |
| `cycleEndAtMs` | number | Cycle end as Unix milliseconds. |
| `cycleStartLabel` | string \| null | Cycle start as a SAST label. |
| `cycleEndLabel` | string \| null | Cycle end as a SAST label. |
| `budgetZar` | number | Budget for this cycle. Unit: ZAR. |
| `committedZar` | number | Amount already committed in this cycle. Unit: ZAR. |
| `remainingZar` | number | Budget still unused in this cycle. Unit: ZAR. |
| `meaning` | string | Plain-language meaning of this object. |

##### `journeys`

| Field | Type | Description |
|---|---|---|
| `journeyId` | string | Stable id for one journey. Use it when more than one journey shares a payment reference. |
| `paymentReference` | string \| null | Customer payment reference used to match a pay-in to a journey. |
| `acceptedAtMs` | number | When the pay-in was accepted, as Unix milliseconds. |
| `acceptedAtLabel` | string \| null | When the pay-in was accepted, as a SAST label. |
| `mznAccepted` | number | Meticais accepted for this journey. Unit: MZN. |
| `sellRate` | number | Sell rate used for this journey, in meticais per rand. |
| `totalZar` | number | Rand amount of the journey. Unit: ZAR. |
| `immediateZar` | number | Rand amount planned as the immediate part. Unit: ZAR. |
| `paidZar` | number | Rand amount already paid. Unit: ZAR. |
| `remainingZar` | number | Rand still unpaid on this journey. Unit: ZAR. |
| `complete` | boolean | True when every part of the journey is paid and remainingZar is 0. |
| `nextLandingAtMs` | number \| null | Next unpaid part time, as Unix milliseconds. Null when nothing is waiting. |
| `nextLandingLabel` | string \| null | Next unpaid part time, as a SAST label. Null when nothing is waiting. |
| `payoutBankTag` | string \| null | Payout bank tag, when the record has one. |
| `slots` | array | Payout parts on this journey, in order. |

##### `thisPayment`

| Field | Type | Description |
|---|---|---|
| `journeyId` | string | Stable id for one journey. Use it when more than one journey shares a payment reference. |
| `paymentReference` | string \| null | Customer payment reference used to match a pay-in to a journey. |
| `acceptedAtMs` | number | When the pay-in was accepted, as Unix milliseconds. |
| `acceptedAtLabel` | string \| null | When the pay-in was accepted, as a SAST label. |
| `mznAccepted` | number | Meticais accepted for this journey. Unit: MZN. |
| `sellRate` | number | Sell rate used for this journey, in meticais per rand. |
| `totalZar` | number | Rand amount of the journey. Unit: ZAR. |
| `immediateZar` | number | Rand amount planned as the immediate part. Unit: ZAR. |
| `paidZar` | number | Rand amount already paid. Unit: ZAR. |
| `remainingZar` | number | Rand still unpaid on this journey. Unit: ZAR. |
| `complete` | boolean | True when every part of the journey is paid and remainingZar is 0. |
| `nextLandingAtMs` | number \| null | Next unpaid part time, as Unix milliseconds. Null when nothing is waiting. |
| `nextLandingLabel` | string \| null | Next unpaid part time, as a SAST label. Null when nothing is waiting. |
| `payoutBankTag` | string \| null | Payout bank tag, when the record has one. |
| `slots` | array | Payout parts on this journey, in order. |

##### `lastPayIn`

| Field | Type | Description |
|---|---|---|
| `routingAction` | string \| null | Activity action recorded on the account. |
| `amountValue` | number \| null | Activity amount in amountCurrency. |
| `amountCurrency` | string \| null | Currency of amountValue, for example MZN or ZAR. |
| `createdAtMs` | number \| null | When the row was created, as Unix milliseconds. |
| `title` | string \| null | Short activity title. |
| `body` | string \| null | Activity body, when one was stored. |

##### `lastPayout`

| Field | Type | Description |
|---|---|---|
| `routingAction` | string \| null | Activity action recorded on the account. |
| `amountValue` | number \| null | Activity amount in amountCurrency. |
| `amountCurrency` | string \| null | Currency of amountValue, for example MZN or ZAR. |
| `createdAtMs` | number \| null | When the row was created, as Unix milliseconds. |
| `title` | string \| null | Short activity title. |
| `body` | string \| null | Activity body, when one was stored. |
| `payoutBankTag` | string \| null | Payout bank tag, when the record has one. |

##### `payments`

| Field | Type | Description |
|---|---|---|
| `id` | string | Activity event id. |
| `kind` | string \| null | Row kind. On a slot: immediate or slot. On an indicator: observed, configured or unavailable. |
| `routingAction` | string \| null | Activity action recorded on the account. |
| `title` | string \| null | Short activity title. |
| `body` | string \| null | Activity body, when one was stored. |
| `amountValue` | number \| null | Activity amount in amountCurrency. |
| `amountCurrency` | string \| null | Currency of amountValue, for example MZN or ZAR. |
| `paymentReference` | string \| null | Customer payment reference used to match a pay-in to a journey. |
| `payoutBankTag` | string \| null | Payout bank tag, when the record has one. |
| `createdAtMs` | number \| null | When the row was created, as Unix milliseconds. |

#### Errors

| Status | Meaning |
|---|---|
| 400 | Validation failed |
| 401 | Missing, invalid or revoked api_key |
| 403 | Mandate does not allow this tool |

##### 400

```json
{
  "error": "Validation failed"
}
```

##### 401

```json
{
  "error": "Missing Bearer token"
}
```

##### 403

```json
{
  "error": "Mandate does not allow reading rates"
}
```

## POST /get_events

Cursor-based settlement events derived from this pairing’s journeys

- **Method and URL:** `POST https://www.mozpaga.xyz/api/desk/get_events`
- **Scope:** `corridor.read`
- **Authentication:** Bearer `api_key`

Read-only feed of recorded journey events for this pairing. Events are oldest first. Start each poll with no cursor, then pass nextCursor while hasMore is true. Keep the event ids you have already handled. This is not a webhook. get_payments remains the current snapshot. Events do not include a proof identifier.

#### Request

| Field | Type | Required | Description |
|---|---|---|---|
| `api_key` | string | optional | api_key returned by pair. REST clients should send Authorization: Bearer. ChatGPT Actions may pass api_key in the JSON body. |
| `cursor` | string | optional | Pass nextCursor from the previous page of this poll. Start each poll with no cursor. |
| `limit` | integer | optional | Page size. Default 20. Maximum 50. |
| `paymentReference` | string | optional | Optional journey paymentReference filter |

#### Example request

```bash
export PAGA_API_KEY='paga_…'

curl -sS -X POST https://www.mozpaga.xyz/api/desk/get_events \
  -H "authorization: Bearer $PAGA_API_KEY" \
  -H 'content-type: application/json' \
  -d '{}'
```

#### Example request body

```json
{}
```

#### Example response

Synthetic values. Live amounts, rates, account numbers and wallets come from the authenticated call.

```json
{
  "ok": true,
  "events": [
    {
      "id": "journey.accepted:EXAMPLE-REF",
      "type": "journey.accepted",
      "atMs": 1797422400000,
      "atLabel": "Wed 16 Dec 14:00 SAST",
      "journeyId": "EXAMPLE-REF",
      "paymentReference": "EXAMPLE-REF",
      "partNo": null,
      "slotId": null,
      "amountZar": null,
      "paidZar": null,
      "status": null,
      "fromMs": null,
      "toMs": null,
      "fromLabel": null,
      "toLabel": null
    },
    {
      "id": "slot.paid:example-journey-imm:1797426600000",
      "type": "slot.paid",
      "atMs": 1797426600000,
      "atLabel": "Wed 16 Dec 15:10 SAST",
      "journeyId": "EXAMPLE-REF",
      "paymentReference": "EXAMPLE-REF",
      "partNo": 1,
      "slotId": "example-journey-imm",
      "amountZar": 10000,
      "paidZar": 10000,
      "status": "paid",
      "fromMs": null,
      "toMs": null,
      "fromLabel": null,
      "toLabel": null
    }
  ],
  "nextCursor": null,
  "latestCursor": "eyJ2IjoxLCJhdE1zIjoxNzk3NDI2NjAwMDAwLCJ0eXBlIjoic2xvdC5wYWlkIiwiaWQiOiJzbG90LnBhaWQ6ZXhhbXBsZS1qb3VybmV5LWltbToxNzk3NDI2NjAwMDAwIn0",
  "hasMore": false,
  "note": "Events are derived from this pairing’s payout journeys. They are not webhooks. Start each poll with no cursor, then pass nextCursor while hasMore is true. Keep the event ids you have already handled. get_payments remains the current snapshot. These events do not include a proof identifier."
}
```

#### Response fields

| Field | Type | Required | Description |
|---|---|---|---|
| `ok` | boolean | optional | True when the call succeeded. |
| `events` | array | optional | Settlement events, oldest first. |
| `nextCursor` | string \| null | optional | Cursor to send on the next page of this poll. Null when there is no later page. |
| `latestCursor` | string \| null | optional | Cursor for the newest event in this response. Kept for compatibility. Do not use it to start the next poll. |
| `hasMore` | boolean | optional | True when more events remain after this page. |
| `note` | string | optional | Handler note for this response. Read it with the payload. |

##### `events`

| Field | Type | Description |
|---|---|---|
| `id` | string | Event id. |
| `type` | string | Event type. journey.accepted: the pay-in was accepted. slot.paid: a part was paid. slot.moved: a part moved to another time. journey.completed: every part is paid. |
| `atMs` | number | Planned or event time, as Unix milliseconds. |
| `atLabel` | string \| null | Planned or event time, as a SAST label. |
| `journeyId` | string | Stable id for one journey. Use it when more than one journey shares a payment reference. |
| `paymentReference` | string \| null | Customer payment reference used to match a pay-in to a journey. |
| `partNo` | integer \| null | Part number, starting at 1. |
| `slotId` | string \| null | Slot id for this event. |
| `amountZar` | number \| null | Rand amount of this part or event. Unit: ZAR. |
| `paidZar` | number \| null | Rand amount already paid. Unit: ZAR. |
| `status` | string \| null | Slot status recorded on the event, when the event has one. |
| `fromMs` | number \| null | Previous planned time, as Unix milliseconds, when a part moved. |
| `toMs` | number \| null | New planned time, as Unix milliseconds, when a part moved. |
| `fromLabel` | string \| null | Previous planned time, as a SAST label. |
| `toLabel` | string \| null | New planned time, as a SAST label. |

#### Errors

| Status | Meaning |
|---|---|
| 400 | Validation failed |
| 401 | Missing, invalid or revoked api_key |
| 403 | Mandate does not allow this tool |

##### 400

```json
{
  "error": "Validation failed"
}
```

##### 401

```json
{
  "error": "Missing Bearer token"
}
```

##### 403

```json
{
  "error": "Mandate does not allow reading rates"
}
```

## POST /get_proof

Read already published payout proofs for this pairing

- **Method and URL:** `POST https://www.mozpaga.xyz/api/desk/get_proof`
- **Scope:** `corridor.read`
- **Authentication:** Bearer `api_key`

Owner-isolated lookup by paymentReference and optional partNo. Returns the same public fields as GET /api/public/payout-proof. Does not publish proofs, list other accounts, or return full account numbers. get_payments still does not include a proof identifier. If more than one journey shares the paymentReference, parts is empty and journeys lists each match.

#### Request

| Field | Type | Required | Description |
|---|---|---|---|
| `api_key` | string | optional | api_key returned by pair. REST clients should send Authorization: Bearer. ChatGPT Actions may pass api_key in the JSON body. |
| `paymentReference` | string | required | Journey paymentReference from get_payments |
| `partNo` | integer | optional | Optional 1-based payout part. Omit to return every part of this payment. |

#### Example request

```bash
export PAGA_API_KEY='paga_…'

curl -sS -X POST https://www.mozpaga.xyz/api/desk/get_proof \
  -H "authorization: Bearer $PAGA_API_KEY" \
  -H 'content-type: application/json' \
  -d '{"paymentReference":"EXAMPLE-REF"}'
```

#### Example request body

```json
{
  "paymentReference": "EXAMPLE-REF"
}
```

#### Example response

Synthetic values. Live amounts, rates, account numbers and wallets come from the authenticated call.

```json
{
  "ok": true,
  "paymentReference": "EXAMPLE-REF",
  "partNo": null,
  "status": "partial",
  "journeyCount": 1,
  "parts": [
    {
      "partNo": 1,
      "partTotal": 2,
      "slotStatus": "paid",
      "amountZar": 10000,
      "paidZar": 10000,
      "proofStatus": "published",
      "proof": {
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
    },
    {
      "partNo": 2,
      "partTotal": 2,
      "slotStatus": "planned",
      "amountZar": 12000,
      "paidZar": 0,
      "proofStatus": "not_paid",
      "proof": null
    }
  ],
  "journeys": [
    {
      "journeyId": "EXAMPLE-REF",
      "acceptedAtMs": 1797422400000,
      "acceptedAtLabel": "Wed 16 Dec 14:00 SAST",
      "complete": false,
      "status": "partial",
      "parts": [
        {
          "partNo": 1,
          "partTotal": 2,
          "slotStatus": "paid",
          "amountZar": 10000,
          "paidZar": 10000,
          "proofStatus": "published",
          "proof": {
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
        },
        {
          "partNo": 2,
          "partTotal": 2,
          "slotStatus": "planned",
          "amountZar": 12000,
          "paidZar": 0,
          "proofStatus": "not_paid",
          "proof": null
        }
      ]
    }
  ],
  "note": "Published proofs use the same public fields as GET /api/public/payout-proof. Unpublished means the part is paid and no public proof record exists yet. get_payments does not return a proof identifier. If more than one journey shares this paymentReference, read journeys[] rather than parts[]."
}
```

#### Response fields

| Field | Type | Required | Description |
|---|---|---|---|
| `ok` | boolean | optional | True when the call succeeded. |
| `paymentReference` | string | optional | Customer payment reference used to match a pay-in to a journey. |
| `partNo` | integer \| null | optional | Part number, starting at 1. |
| `status` | string | optional | Status value. Meaning depends on the object: pairing active; proof published, unpublished, not_paid, delayed, partial or not_found; vault cycle open or settled; withdrawal processing, scheduled or paid; indicator observed, configured, unavailable or stale; assessment unassessed, empirical or unavailable. |
| `journeyCount` | integer | optional | Number of journeys that share this payment reference. |
| `parts` | array | optional | Proof status for each payout part. |
| `journeys` | array | optional | Payout journeys for this pairing. This is the settlement record for each payment. |
| `note` | string | optional | Handler note for this response. Read it with the payload. |

#### Errors

| Status | Meaning |
|---|---|
| 400 | Validation failed |
| 401 | Missing, invalid or revoked api_key |
| 403 | Mandate does not allow this tool |

##### 400

```json
{
  "error": "Validation failed"
}
```

##### 401

```json
{
  "error": "Missing Bearer token"
}
```

##### 403

```json
{
  "error": "Mandate does not allow reading rates"
}
```

## POST /get_linked_banks

Verified payout bank accounts, masked

- **Method and URL:** `POST https://www.mozpaga.xyz/api/desk/get_linked_banks`
- **Scope:** `corridor.read`
- **Authentication:** Bearer `api_key`

#### Request

| Field | Type | Required | Description |
|---|---|---|---|
| `api_key` | string | optional | api_key returned by pair. REST clients should send Authorization: Bearer. ChatGPT Actions may pass api_key in the JSON body. |

#### Example request

```bash
export PAGA_API_KEY='paga_…'

curl -sS -X POST https://www.mozpaga.xyz/api/desk/get_linked_banks \
  -H "authorization: Bearer $PAGA_API_KEY" \
  -H 'content-type: application/json' \
  -d '{}'
```

#### Example request body

```json
{}
```

#### Example response

Synthetic values. Live amounts, rates, account numbers and wallets come from the authenticated call.

```json
{
  "ok": true,
  "banks": [
    {
      "linkedBankId": "LINKED_BANK_ID",
      "country": "ZA",
      "bankName": "Example Bank",
      "accountHolderName": "EXAMPLE HOLDER",
      "accountMasked": "••••1234",
      "isDefault": true
    }
  ]
}
```

#### Response fields

| Field | Type | Required | Description |
|---|---|---|---|
| `ok` | boolean | optional | True when the call succeeded. |
| `banks` | array | optional | Linked payout banks. |

##### `banks`

| Field | Type | Description |
|---|---|---|
| `linkedBankId` | string | Id to use when referring to this linked bank. |
| `country` | string \| null | Country code of the linked bank. |
| `bankName` | string \| null | Bank name. |
| `accountHolderName` | string \| null | Account holder name. |
| `accountMasked` | string | Masked account number. |
| `isDefault` | boolean | True when this is the default linked bank. |

#### Errors

| Status | Meaning |
|---|---|
| 400 | Validation failed |
| 401 | Missing, invalid or revoked api_key |
| 403 | Mandate does not allow this tool |

##### 400

```json
{
  "error": "Validation failed"
}
```

##### 401

```json
{
  "error": "Missing Bearer token"
}
```

##### 403

```json
{
  "error": "Mandate does not allow reading rates"
}
```

## POST /get_mandate

Scopes and desk or vault mandates for this pairing

- **Method and URL:** `POST https://www.mozpaga.xyz/api/desk/get_mandate`
- **Scope:** `corridor.read`
- **Authentication:** Bearer `api_key`

#### Request

| Field | Type | Required | Description |
|---|---|---|---|
| `api_key` | string | optional | api_key returned by pair. REST clients should send Authorization: Bearer. ChatGPT Actions may pass api_key in the JSON body. |

#### Example request

```bash
export PAGA_API_KEY='paga_…'

curl -sS -X POST https://www.mozpaga.xyz/api/desk/get_mandate \
  -H "authorization: Bearer $PAGA_API_KEY" \
  -H 'content-type: application/json' \
  -d '{}'
```

#### Example request body

```json
{}
```

#### Example response

Synthetic values. Live amounts, rates, account numbers and wallets come from the authenticated call.

```json
{
  "ok": true,
  "mandate": {
    "canReadRates": true,
    "canReadPayments": true,
    "canSplitPayouts": false,
    "canHoldRands": false,
    "canConvertReward": false,
    "maxSplitLegs": 5
  },
  "desk_mandate": {
    "canReadRates": true,
    "canReadPayments": true,
    "canSplitPayouts": false,
    "canHoldRands": false,
    "canConvertReward": false,
    "maxSplitLegs": 5
  },
  "vault_mandate": null,
  "scopes": [
    "corridor.read"
  ],
  "status": "active",
  "name": "Cursor",
  "authMode": "pair",
  "holdConvertEnabled": false,
  "mcp_server": "https://www.mozpaga.xyz/api/paga/mcp",
  "note": "Payouts disabled. USDC tools appear when scopes include vault.allocate."
}
```

#### Response fields

| Field | Type | Required | Description |
|---|---|---|---|
| `ok` | boolean | optional | True when the call succeeded. |
| `mandate` | object | optional | Permissions or limits on this key. |
| `desk_mandate` | object | optional | Desk permissions on this key. |
| `vault_mandate` | object \| null | optional | Vault limits set by the owner. Null until a mandate is active. |
| `scopes` | array | optional | Access granted to this key. corridor.read is always present after pairing. vault.allocate appears after wallet approval and an active mandate. |
| `status` | string | optional | Status value. Meaning depends on the object: pairing active; proof published, unpublished, not_paid, delayed, partial or not_found; vault cycle open or settled; withdrawal processing, scheduled or paid; indicator observed, configured, unavailable or stale; assessment unassessed, empirical or unavailable. |
| `name` | string \| null | optional | Display name. |
| `authMode` | string | optional | How this key authenticated. pair: pairing code. oauth: directory OAuth. |
| `holdConvertEnabled` | boolean | optional | True when desk hold and convert tools are enabled. |
| `mcp_server` | string | optional | MCP URL for this environment. |
| `note` | string | optional | Handler note for this response. Read it with the payload. |

#### Errors

| Status | Meaning |
|---|---|
| 400 | Validation failed |
| 401 | Missing, invalid or revoked api_key |
| 403 | Mandate does not allow this tool |

##### 400

```json
{
  "error": "Validation failed"
}
```

##### 401

```json
{
  "error": "Missing Bearer token"
}
```

##### 403

```json
{
  "error": "Mandate does not allow reading rates"
}
```

## POST /split_payout

Split a ZAR payout across verified linked banks

- **Method and URL:** `POST https://www.mozpaga.xyz/api/desk/split_payout`
- **Scope:** `unavailable`
- **Authentication:** Bearer `api_key`
- **Availability:** unavailable to agent keys

Unavailable to agent keys. Agent mandates keep canSplitPayouts off. Calls return 403.

#### Request

| Field | Type | Required | Description |
|---|---|---|---|
| `api_key` | string | optional | api_key returned by pair. REST clients should send Authorization: Bearer. ChatGPT Actions may pass api_key in the JSON body. |
| `legs` | array | required | Payout split legs. Each leg names a linked bank and a rand amount. |

#### Example request

```bash
export PAGA_API_KEY='paga_…'

curl -sS -X POST https://www.mozpaga.xyz/api/desk/split_payout \
  -H "authorization: Bearer $PAGA_API_KEY" \
  -H 'content-type: application/json' \
  -d '{"legs":[{"amountZar":1000,"linkedBankId":"LINKED_BANK_ID"}]}'
```

#### Example request body

```json
{
  "legs": [
    {
      "amountZar": 1000,
      "linkedBankId": "LINKED_BANK_ID"
    }
  ]
}
```

#### Example response

Synthetic values. Live amounts, rates, account numbers and wallets come from the authenticated call.

```json
{
  "error": "Mandate does not allow split payouts"
}
```

#### Response fields

| Field | Type | Required | Description |
|---|---|---|---|
| `error` | string | optional | — |

#### Errors

| Status | Meaning |
|---|---|
| 401 | Missing, invalid or revoked api_key |
| 403 | Mandate does not allow split payouts |

##### 401

```json
{
  "error": "Missing Bearer token"
}
```

##### 403

```json
{
  "error": "Mandate does not allow split payouts"
}
```

