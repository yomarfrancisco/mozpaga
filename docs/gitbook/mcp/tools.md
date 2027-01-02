# MCP tools

Endpoint: `POST https://www.mozpaga.xyz/api/paga/mcp`

This page is generated from the unified MCP catalog. Tool results use a JSON-RPC envelope. REST returns the handler JSON directly.

Planned breaking changes to supported production APIs have a minimum 90-calendar-day notice, except where security, regulatory compliance, fraud prevention or financial integrity requires a faster change. No production sunset date is currently published. See [Errors, limits and versioning](../errors-and-ops.md#deprecation-and-sunset).

## Discovery by stage

| Stage | `tools/list` shows |
|---|---|
| No `api_key` | `pair`, `get_rates`, `get_calendar`, `get_payments`, `get_events`, `get_proof`, `get_linked_banks`, `get_mandate`, `register_agent_wallet` |
| After pair, `corridor.read` | `pair`, `get_rates`, `get_calendar`, `get_payments`, `get_events`, `get_proof`, `get_linked_banks`, `get_mandate`, `register_agent_wallet` |
| After wallet + active mandate, `vault.allocate` | `pair`, `get_rates`, `get_calendar`, `get_payments`, `get_events`, `get_proof`, `get_linked_banks`, `get_mandate`, `get_capacity`, `get_position`, `get_terms`, `get_risk_disclosure`, `get_withdrawal_status`, `get_withdrawal`, `get_cycle_history`, `get_cycle_statement`, `get_cycle_statement_proof`, `get_cycle_commitments`, `register_cycle_binding`, `get_cycle_risk`, `get_opportunity`, `register_agent_wallet`, `deposit_instructions`, `commit_to_cycle`, `request_withdrawal`, `cancel_offer` |

Re-fetch `tools/list` after pair, after wallet registration, and after the owner activates the capital mandate. The same `api_key` upgrades in place.

## Protocol errors and tool errors

A missing `params.name` is a JSON-RPC error (`-32602`). An unknown method is `-32601`. Those responses have `error`, not `result`.

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "error": {
    "code": -32602,
    "message": "tools/call requires params.name"
  }
}
```

Calling a vault tool before `vault.allocate` is a JSON-RPC **result** with `isError: true`. It is not an HTTP 403 envelope.

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "content": [
      {
        "type": "text",
        "text": "{\"error\":\"Tool not available for this pairing scopes: get_position\",\"scopes\":[\"corridor.read\"],\"hint\":\"Requires vault.allocate (approved wallet + active capital mandate).\"}"
      }
    ],
    "isError": true
  }
}
```

A REST 401 becomes an MCP result with `isError: true` and `_meta.httpStatus: 401`.

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "content": [
      {
        "type": "text",
        "text": "{\n  \"error\": \"Missing Bearer token\"\n}"
      }
    ],
    "isError": true,
    "structuredContent": {
      "error": "Missing Bearer token"
    },
    "_meta": {
      "httpStatus": 401,
      "scopes": [
        "corridor.read"
      ]
    }
  }
}
```

A vault REST 403 for a missing `vault.allocate` scope, if the tool is listed, is also a tool-level MCP error:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "content": [
      {
        "type": "text",
        "text": "{\n  \"ok\": false,\n  \"error\": \"vault.allocate scope required. Approve a wallet and activate a capital mandate on this pairing (no new install).\",\n  \"scopes\": [\n    \"corridor.read\"\n  ]\n}"
      }
    ],
    "isError": true,
    "structuredContent": {
      "ok": false,
      "error": "vault.allocate scope required. Approve a wallet and activate a capital mandate on this pairing (no new install).",
      "scopes": [
        "corridor.read"
      ]
    },
    "_meta": {
      "httpStatus": 403,
      "scopes": [
        "corridor.read"
      ]
    }
  }
}
```

## pair

Exchange a one-time pairing code for an API key (one install for both desks).

- **Scope:** `none`
- **REST equivalent:** `POST /api/paga/pair` or `POST /api/desk/pair`

#### Input

```json
{
  "type": "object",
  "properties": {
    "code": {
      "type": "string",
      "description": "Pairing code."
    },
    "name": {
      "type": "string",
      "description": "Cursor, OpenClaw, or Claude"
    }
  },
  "required": [
    "code"
  ]
}
```

#### Example MCP call

```bash
curl -sS -X POST https://www.mozpaga.xyz/api/paga/mcp \
  -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"pair","arguments":{"code":"ABCD-EFGH","name":"Cursor"}}}'
```

#### Example MCP result

The JSON-RPC `result.structuredContent` is the same object REST returns. `content[0].text` is that object stringified. Synthetic values.

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "content": [
      {
        "type": "text",
        "text": "{\n  \"ok\": true,\n  \"api_key\": \"paga_…\",\n  \"agent_name\": \"Cursor\",\n  \"scopes\": [\n    \"corridor.read\"\n  ],\n  \"desk_mandate\": {\n    \"canReadRates\": true,\n    \"canReadPayments\": true,\n    \"canSplitPayouts\": false,\n    \"canHoldRands\": false,\n    \"canConvertReward\": false,\n    \"maxSplitLegs\": 5\n  },\n  \"vault_mandate\": null,\n  \"mcp_server\": \"https://www.mozpaga.xyz/api/paga/mcp\",\n  \"desk_rest\": \"https://www.mozpaga.xyz/api/desk\",\n  \"vault_rest\": \"https://www.mozpaga.xyz/api/vault/rest/v1\",\n  \"openapi_desk\": \"https://www.mozpaga.xyz/api/desk/openapi\",\n  \"openapi_vault\": \"https://www.mozpaga.xyz/api/vault/rest/v1/openapi.json\",\n  \"note\": \"Store api_key. One key for corridor + vault (when scoped). Authorization: Bearer <api_key>. Payouts disabled.\"\n}"
      }
    ],
    "isError": false,
    "structuredContent": {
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
    },
    "_meta": {
      "httpStatus": 200,
      "scopes": [
        "corridor.read"
      ]
    }
  }
}
```
## get_rates

Live MZN/ZAR sell rate, payout rules (R10 000 immediate; rest at 09:00/11:00/13:00/15:00/17:00 SAST; R10m daily budget), pay-in accounts, conversion helpers. Landing times are on each payment in get_payments.

- **Scope:** `corridor.read`
- **REST equivalent:** `POST /api/desk/get_rates`

#### Input

```json
{
  "type": "object",
  "properties": {
    "api_key": {
      "type": "string"
    }
  }
}
```

#### Example MCP call

```bash
export PAGA_API_KEY='paga_…'

curl -sS -X POST https://www.mozpaga.xyz/api/paga/mcp \
  -H "authorization: Bearer $PAGA_API_KEY" \
  -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"get_rates","arguments":{}}}'
```

#### Example MCP result

The JSON-RPC `result.structuredContent` is the same object REST returns. `content[0].text` is that object stringified. Synthetic values.

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "content": [
      {
        "type": "text",
        "text": "{\n  \"ok\": true,\n  \"corridor\": \"MZN_ZAR\",\n  \"sellRateMZNperZAR\": 4.25,\n  \"sellRateDisplay\": \"4.25 Mt/R\",\n  \"payoutRules\": {\n    \"immediateCapZar\": 10000,\n    \"immediateRule\": \"Up to and including R10 000 in one payout is paid immediately. Amounts above that pay R10 000 immediately; the rest is paid in parts at the release times.\",\n    \"releaseTimesSast\": [\n      \"09:00\",\n      \"11:00\",\n      \"13:00\",\n      \"15:00\",\n      \"17:00\"\n    ],\n    \"dailyBudgetZar\": 10000000,\n    \"cycle\": \"09:00–09:00 SAST\",\n    \"budgetRule\": \"R10m per 09:00–09:00 SAST cycle, committed when a pay-in is accepted, first come first served. Any overflow rolls to the next cycle.\",\n    \"landingRule\": \"When a payment lands is on that payment’s journey (get_payments.journeys / slots), not a desk-wide cut-off.\"\n  },\n  \"payByBanks\": \"BIM or Moza (also FNB / Standard — same reference)\",\n  \"payInAccounts\": [\n    {\n      \"id\": \"EXAMPLE\",\n      \"bankShort\": \"BANK\",\n      \"bankFull\": \"Example Bank\",\n      \"recipient\": \"EXAMPLE RECIPIENT\",\n      \"accountNumber\": \"ACCOUNT_FROM_GET_RATES\"\n    }\n  ],\n  \"convert\": {\n    \"zarToMzn\": {\n      \"1000\": 4250,\n      \"95000\": 403750\n    },\n    \"mznToZar\": {\n      \"100000\": 23529.41,\n      \"300000\": 70588.24\n    },\n    \"rule\": \"ZAR→MZN and MZN→ZAR use live sell rate with 2 decimal (cent) rounding.\"\n  },\n  \"howToAnswerLanding\": \"Do not quote a 15:00 cut-off or a next-morning 09:00 as when money lands. Landing times are on each payment in get_payments.journeys.\",\n  \"note\": \"Live sell quote only — re-fetch for every question. Not a fixed APY. No future/discount prices.\"\n}"
      }
    ],
    "isError": false,
    "structuredContent": {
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
    },
    "_meta": {
      "httpStatus": 200,
      "scopes": [
        "corridor.read"
      ]
    }
  }
}
```
## get_calendar

Published payout release times and the committed ZA and MZ holiday lists. Landing times remain on get_payments.journeys. A listed holiday does not by itself move a slot.

- **Scope:** `corridor.read`
- **REST equivalent:** `POST /api/desk/get_calendar`

#### Input

```json
{
  "type": "object",
  "properties": {
    "api_key": {
      "type": "string"
    },
    "year": {
      "type": "integer",
      "description": "Optional published calendar year, for example 2026"
    }
  }
}
```

#### Example MCP call

```bash
export PAGA_API_KEY='paga_…'

curl -sS -X POST https://www.mozpaga.xyz/api/paga/mcp \
  -H "authorization: Bearer $PAGA_API_KEY" \
  -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"get_calendar","arguments":{}}}'
```

#### Example MCP result

The JSON-RPC `result.structuredContent` is the same object REST returns. `content[0].text` is that object stringified. Synthetic values.

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "content": [
      {
        "type": "text",
        "text": "{\n  \"ok\": true,\n  \"timezone\": \"Africa/Johannesburg\",\n  \"cycle\": \"09:00–09:00 SAST\",\n  \"releaseTimesSast\": [\n    \"09:00\",\n    \"11:00\",\n    \"13:00\",\n    \"15:00\",\n    \"17:00\"\n  ],\n  \"years\": [\n    \"2026\"\n  ],\n  \"holidays\": {\n    \"2026\": {\n      \"ZA\": [\n        {\n          \"date\": \"2026-01-01\",\n          \"name\": \"New Year's Day\"\n        },\n        {\n          \"date\": \"2026-03-21\",\n          \"name\": \"Human Rights Day\"\n        },\n        {\n          \"date\": \"2026-04-03\",\n          \"name\": \"Good Friday\"\n        },\n        {\n          \"date\": \"2026-04-06\",\n          \"name\": \"Family Day\"\n        },\n        {\n          \"date\": \"2026-04-27\",\n          \"name\": \"Freedom Day\"\n        },\n        {\n          \"date\": \"2026-05-01\",\n          \"name\": \"Workers' Day\"\n        },\n        {\n          \"date\": \"2026-06-16\",\n          \"name\": \"Youth Day\"\n        },\n        {\n          \"date\": \"2026-08-09\",\n          \"name\": \"National Women's Day\"\n        },\n        {\n          \"date\": \"2026-08-10\",\n          \"name\": \"National Women's Day (observed)\"\n        },\n        {\n          \"date\": \"2026-09-24\",\n          \"name\": \"Heritage Day\"\n        },\n        {\n          \"date\": \"2026-12-16\",\n          \"name\": \"Day of Reconciliation\"\n        },\n        {\n          \"date\": \"2026-12-25\",\n          \"name\": \"Christmas Day\"\n        },\n        {\n          \"date\": \"2026-12-26\",\n          \"name\": \"Day of Goodwill\"\n        }\n      ],\n      \"MZ\": [\n        {\n          \"date\": \"2026-01-01\",\n          \"name\": \"New Year's Day\"\n        },\n        {\n          \"date\": \"2026-02-03\",\n          \"name\": \"Heroes' Day\"\n        },\n        {\n          \"date\": \"2026-04-07\",\n          \"name\": \"Women's Day\"\n        },\n        {\n          \"date\": \"2026-05-01\",\n          \"name\": \"Workers' Day\"\n        },\n        {\n          \"date\": \"2026-06-25\",\n          \"name\": \"Independence Day\"\n        },\n        {\n          \"date\": \"2026-09-07\",\n          \"name\": \"Victory Day\"\n        },\n        {\n          \"date\": \"2026-09-25\",\n          \"name\": \"Armed Forces Day\"\n        },\n        {\n          \"date\": \"2026-10-04\",\n          \"name\": \"Peace and Reconciliation Day\"\n        },\n        {\n          \"date\": \"2026-12-25\",\n          \"name\": \"Christmas Day\"\n        }\n      ]\n    }\n  },\n  \"landingRule\": \"When a payment lands is on that payment’s journey (get_payments.journeys / slots), not a desk-wide cut-off.\",\n  \"note\": \"These are the published release times and the committed ZA and MZ holiday lists. A payment’s landing times remain on get_payments.journeys. The live payout planner places slots on the release times and does not skip a date solely because it is a weekend or a listed holiday. If a slot is moved, quote the current atLabel.\"\n}"
      }
    ],
    "isError": false,
    "structuredContent": {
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
    },
    "_meta": {
      "httpStatus": 200,
      "scopes": [
        "corridor.read"
      ]
    }
  }
}
```
## get_payments

Operator ref, wallets, payout rules, this cycle’s budget, every payment journey (when each part lands), recent activity. Quote journeys for landing times — not a 15:00 cut-off.

- **Scope:** `corridor.read`
- **REST equivalent:** `POST /api/desk/get_payments`

#### Input

```json
{
  "type": "object",
  "properties": {
    "api_key": {
      "type": "string"
    }
  }
}
```

#### Example MCP call

```bash
export PAGA_API_KEY='paga_…'

curl -sS -X POST https://www.mozpaga.xyz/api/paga/mcp \
  -H "authorization: Bearer $PAGA_API_KEY" \
  -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"get_payments","arguments":{}}}'
```

#### Example MCP result

The JSON-RPC `result.structuredContent` is the same object REST returns. `content[0].text` is that object stringified. Synthetic values.

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "content": [
      {
        "type": "text",
        "text": "{\n  \"ok\": true,\n  \"paymentReference\": \"EXAMPLE-REF\",\n  \"fundAccountNumber\": \"ACCOUNT_FROM_GET_RATES\",\n  \"fundBankShort\": \"BANK\",\n  \"payInAccounts\": [\n    {\n      \"id\": \"EXAMPLE\",\n      \"bankShort\": \"BANK\",\n      \"bankFull\": \"Example Bank\",\n      \"recipient\": \"EXAMPLE RECIPIENT\",\n      \"accountNumber\": \"ACCOUNT_FROM_GET_RATES\"\n    }\n  ],\n  \"yourWallet\": {\n    \"mznBalance\": 0,\n    \"zarBalance\": 12000,\n    \"liquidZar\": 0,\n    \"meaning\": \"THIS operator's balances in PAGA.\"\n  },\n  \"payoutRules\": {\n    \"immediateCapZar\": 10000,\n    \"immediateRule\": \"Up to and including R10 000 in one payout is paid immediately. Amounts above that pay R10 000 immediately; the rest is paid in parts at the release times.\",\n    \"releaseTimesSast\": [\n      \"09:00\",\n      \"11:00\",\n      \"13:00\",\n      \"15:00\",\n      \"17:00\"\n    ],\n    \"dailyBudgetZar\": 10000000,\n    \"cycle\": \"09:00–09:00 SAST\",\n    \"budgetRule\": \"R10m per 09:00–09:00 SAST cycle, committed when a pay-in is accepted, first come first served. Any overflow rolls to the next cycle.\",\n    \"landingRule\": \"When a payment lands is on that payment’s journey (get_payments.journeys / slots), not a desk-wide cut-off.\"\n  },\n  \"payoutBudget\": {\n    \"cycleKey\": \"2026-12-16\",\n    \"cycleStartAtMs\": 1797404400000,\n    \"cycleEndAtMs\": 1797490800000,\n    \"cycleStartLabel\": \"Wed 16 Dec 09:00 SAST\",\n    \"cycleEndLabel\": \"Thu 17 Dec 09:00 SAST\",\n    \"budgetZar\": 10000000,\n    \"committedZar\": 22000,\n    \"remainingZar\": 9978000,\n    \"meaning\": \"R10m per 09:00–09:00 SAST cycle, committed at acceptance, first come first served. Overflow rolls to the next cycle.\"\n  },\n  \"journeys\": [\n    {\n      \"journeyId\": \"EXAMPLE-REF\",\n      \"paymentReference\": \"EXAMPLE-REF\",\n      \"acceptedAtMs\": 1797422400000,\n      \"acceptedAtLabel\": \"Wed 16 Dec 14:00 SAST\",\n      \"mznAccepted\": 93500,\n      \"sellRate\": 4.25,\n      \"totalZar\": 22000,\n      \"immediateZar\": 10000,\n      \"paidZar\": 10000,\n      \"remainingZar\": 12000,\n      \"complete\": false,\n      \"nextLandingAtMs\": 1797498000000,\n      \"nextLandingLabel\": \"Thu 17 Dec 11:00 SAST\",\n      \"payoutBankTag\": \"ABSA\",\n      \"slots\": [\n        {\n          \"id\": \"example-journey-imm\",\n          \"kind\": \"immediate\",\n          \"status\": \"paid\",\n          \"amountZar\": 10000,\n          \"paidZar\": 10000,\n          \"atMs\": 1797426000000,\n          \"atLabel\": \"Wed 16 Dec 15:00 SAST\",\n          \"paidAtMs\": 1797426600000,\n          \"paidAtLabel\": \"Wed 16 Dec 15:10 SAST\"\n        },\n        {\n          \"id\": \"example-journey-s1\",\n          \"kind\": \"slot\",\n          \"status\": \"planned\",\n          \"amountZar\": 12000,\n          \"paidZar\": 0,\n          \"atMs\": 1797498000000,\n          \"atLabel\": \"Thu 17 Dec 11:00 SAST\",\n          \"paidAtMs\": null,\n          \"paidAtLabel\": null\n        }\n      ]\n    }\n  ],\n  \"thisPayment\": {\n    \"journeyId\": \"EXAMPLE-REF\",\n    \"paymentReference\": \"EXAMPLE-REF\",\n    \"acceptedAtMs\": 1797422400000,\n    \"acceptedAtLabel\": \"Wed 16 Dec 14:00 SAST\",\n    \"mznAccepted\": 93500,\n    \"sellRate\": 4.25,\n    \"totalZar\": 22000,\n    \"immediateZar\": 10000,\n    \"paidZar\": 10000,\n    \"remainingZar\": 12000,\n    \"complete\": false,\n    \"nextLandingAtMs\": 1797498000000,\n    \"nextLandingLabel\": \"Thu 17 Dec 11:00 SAST\",\n    \"payoutBankTag\": \"ABSA\",\n    \"slots\": [\n      {\n        \"id\": \"example-journey-imm\",\n        \"kind\": \"immediate\",\n        \"status\": \"paid\",\n        \"amountZar\": 10000,\n        \"paidZar\": 10000,\n        \"atMs\": 1797426000000,\n        \"atLabel\": \"Wed 16 Dec 15:00 SAST\",\n        \"paidAtMs\": 1797426600000,\n        \"paidAtLabel\": \"Wed 16 Dec 15:10 SAST\"\n      },\n      {\n        \"id\": \"example-journey-s1\",\n        \"kind\": \"slot\",\n        \"status\": \"planned\",\n        \"amountZar\": 12000,\n        \"paidZar\": 0,\n        \"atMs\": 1797498000000,\n        \"atLabel\": \"Thu 17 Dec 11:00 SAST\",\n        \"paidAtMs\": null,\n        \"paidAtLabel\": null\n      }\n    ]\n  },\n  \"mznBalance\": 0,\n  \"zarBalance\": 12000,\n  \"liquidZar\": 0,\n  \"firstPayoutStatus\": null,\n  \"lastPayIn\": {\n    \"routingAction\": \"mzn_received\",\n    \"amountValue\": 93500,\n    \"amountCurrency\": \"MZN\",\n    \"createdAtMs\": 1797422400000,\n    \"title\": \"Pay-in received\",\n    \"body\": null\n  },\n  \"lastPayout\": {\n    \"routingAction\": \"payout_confirmed\",\n    \"amountValue\": 10000,\n    \"amountCurrency\": \"ZAR\",\n    \"payoutBankTag\": \"ABSA\",\n    \"createdAtMs\": 1797426600000,\n    \"title\": \"Payout confirmed\",\n    \"body\": null\n  },\n  \"payments\": [\n    {\n      \"id\": \"example-activity\",\n      \"kind\": \"payout\",\n      \"routingAction\": \"payout_confirmed\",\n      \"title\": \"Payout confirmed\",\n      \"body\": null,\n      \"amountValue\": 10000,\n      \"amountCurrency\": \"ZAR\",\n      \"paymentReference\": \"EXAMPLE-REF\",\n      \"payoutBankTag\": \"ABSA\",\n      \"createdAtMs\": 1797426600000\n    }\n  ],\n  \"howToAnswerLanding\": \"Quote journeys[].nextLandingLabel and journeys[].slots for THIS payment. Never quote a 15:00 cut-off, a next-morning 09:00, or an R100 000 instant cap.\",\n  \"note\": \"Confirm pay-in by matching the monitored paymentReference to a journey. lastPayIn is recent account activity only and has no paymentReference. If no journey matches, report recognition as unconfirmed. If more than one journey shares that paymentReference, distinguish them by journeyId, acceptedAtMs, amounts and slots. A customer PDF or screenshot is not recognition.\"\n}"
      }
    ],
    "isError": false,
    "structuredContent": {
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
    },
    "_meta": {
      "httpStatus": 200,
      "scopes": [
        "corridor.read"
      ]
    }
  }
}
```
## get_events

Cursor-based settlement events derived from this pairing’s payout journeys. Start each poll with no cursor, then pass nextCursor while hasMore is true. Keep the event ids you have already handled. Not a webhook. get_payments remains the current snapshot. Events do not include a proof identifier.

- **Scope:** `corridor.read`
- **REST equivalent:** `POST /api/desk/get_events`

#### Input

```json
{
  "type": "object",
  "properties": {
    "api_key": {
      "type": "string"
    },
    "cursor": {
      "type": "string",
      "description": "Pass nextCursor from the previous page of this poll. Start each poll with no cursor."
    },
    "limit": {
      "type": "integer",
      "minimum": 1,
      "maximum": 50,
      "description": "Maximum number of events to return."
    },
    "paymentReference": {
      "type": "string",
      "minLength": 1,
      "description": "Customer payment reference used to match a pay-in to a journey."
    }
  }
}
```

#### Example MCP call

```bash
export PAGA_API_KEY='paga_…'

curl -sS -X POST https://www.mozpaga.xyz/api/paga/mcp \
  -H "authorization: Bearer $PAGA_API_KEY" \
  -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"get_events","arguments":{}}}'
```

#### Example MCP result

The JSON-RPC `result.structuredContent` is the same object REST returns. `content[0].text` is that object stringified. Synthetic values.

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "content": [
      {
        "type": "text",
        "text": "{\n  \"ok\": true,\n  \"events\": [\n    {\n      \"id\": \"journey.accepted:EXAMPLE-REF\",\n      \"type\": \"journey.accepted\",\n      \"atMs\": 1797422400000,\n      \"atLabel\": \"Wed 16 Dec 14:00 SAST\",\n      \"journeyId\": \"EXAMPLE-REF\",\n      \"paymentReference\": \"EXAMPLE-REF\",\n      \"partNo\": null,\n      \"slotId\": null,\n      \"amountZar\": null,\n      \"paidZar\": null,\n      \"status\": null,\n      \"fromMs\": null,\n      \"toMs\": null,\n      \"fromLabel\": null,\n      \"toLabel\": null\n    },\n    {\n      \"id\": \"slot.paid:example-journey-imm:1797426600000\",\n      \"type\": \"slot.paid\",\n      \"atMs\": 1797426600000,\n      \"atLabel\": \"Wed 16 Dec 15:10 SAST\",\n      \"journeyId\": \"EXAMPLE-REF\",\n      \"paymentReference\": \"EXAMPLE-REF\",\n      \"partNo\": 1,\n      \"slotId\": \"example-journey-imm\",\n      \"amountZar\": 10000,\n      \"paidZar\": 10000,\n      \"status\": \"paid\",\n      \"fromMs\": null,\n      \"toMs\": null,\n      \"fromLabel\": null,\n      \"toLabel\": null\n    }\n  ],\n  \"nextCursor\": null,\n  \"latestCursor\": \"eyJ2IjoxLCJhdE1zIjoxNzk3NDI2NjAwMDAwLCJ0eXBlIjoic2xvdC5wYWlkIiwiaWQiOiJzbG90LnBhaWQ6ZXhhbXBsZS1qb3VybmV5LWltbToxNzk3NDI2NjAwMDAwIn0\",\n  \"hasMore\": false,\n  \"note\": \"Events are derived from this pairing’s payout journeys. They are not webhooks. Start each poll with no cursor, then pass nextCursor while hasMore is true. Keep the event ids you have already handled. get_payments remains the current snapshot. These events do not include a proof identifier.\"\n}"
      }
    ],
    "isError": false,
    "structuredContent": {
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
    },
    "_meta": {
      "httpStatus": 200,
      "scopes": [
        "corridor.read"
      ]
    }
  }
}
```
## get_proof

Read-only lookup of already published payout proofs for this pairing, by paymentReference and optional partNo. Same public fields as GET /api/public/payout-proof. Does not publish proofs or list other accounts. If more than one journey shares the paymentReference, read journeys.

- **Scope:** `corridor.read`
- **REST equivalent:** `POST /api/desk/get_proof`

#### Input

```json
{
  "type": "object",
  "properties": {
    "api_key": {
      "type": "string"
    },
    "paymentReference": {
      "type": "string",
      "minLength": 1,
      "description": "Customer payment reference used to match a pay-in to a journey."
    },
    "partNo": {
      "type": "integer",
      "minimum": 1,
      "description": "Part number, starting at 1."
    }
  },
  "required": [
    "paymentReference"
  ]
}
```

#### Example MCP call

```bash
export PAGA_API_KEY='paga_…'

curl -sS -X POST https://www.mozpaga.xyz/api/paga/mcp \
  -H "authorization: Bearer $PAGA_API_KEY" \
  -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"get_proof","arguments":{"paymentReference":"EXAMPLE-REF"}}}'
```

#### Example MCP result

The JSON-RPC `result.structuredContent` is the same object REST returns. `content[0].text` is that object stringified. Synthetic values.

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "content": [
      {
        "type": "text",
        "text": "{\n  \"ok\": true,\n  \"paymentReference\": \"EXAMPLE-REF\",\n  \"partNo\": null,\n  \"status\": \"partial\",\n  \"journeyCount\": 1,\n  \"parts\": [\n    {\n      \"partNo\": 1,\n      \"partTotal\": 2,\n      \"slotStatus\": \"paid\",\n      \"amountZar\": 10000,\n      \"paidZar\": 10000,\n      \"proofStatus\": \"published\",\n      \"proof\": {\n        \"id\": \"PROOF_ID\",\n        \"documentNo\": \"POP-EXAMPLE\",\n        \"statusLabel\": \"Paid\",\n        \"payoutAmountLabel\": \"R 10 000.00\",\n        \"payoutAmountZar\": 10000,\n        \"beneficiaryName\": \"EXAMPLE HOLDER\",\n        \"payoutBankName\": \"Example Bank\",\n        \"payoutAccountLast4\": \"1234\",\n        \"paidAtLabel\": \"Wed 16 Dec · 15:10\",\n        \"paymentReference\": \"EXAMPLE-REF\",\n        \"payinId\": \"PAYIN_ID\",\n        \"partNo\": 1,\n        \"partTotal\": 2,\n        \"issuedAtMs\": 1797426600000\n      }\n    },\n    {\n      \"partNo\": 2,\n      \"partTotal\": 2,\n      \"slotStatus\": \"planned\",\n      \"amountZar\": 12000,\n      \"paidZar\": 0,\n      \"proofStatus\": \"not_paid\",\n      \"proof\": null\n    }\n  ],\n  \"journeys\": [\n    {\n      \"journeyId\": \"EXAMPLE-REF\",\n      \"acceptedAtMs\": 1797422400000,\n      \"acceptedAtLabel\": \"Wed 16 Dec 14:00 SAST\",\n      \"complete\": false,\n      \"status\": \"partial\",\n      \"parts\": [\n        {\n          \"partNo\": 1,\n          \"partTotal\": 2,\n          \"slotStatus\": \"paid\",\n          \"amountZar\": 10000,\n          \"paidZar\": 10000,\n          \"proofStatus\": \"published\",\n          \"proof\": {\n            \"id\": \"PROOF_ID\",\n            \"documentNo\": \"POP-EXAMPLE\",\n            \"statusLabel\": \"Paid\",\n            \"payoutAmountLabel\": \"R 10 000.00\",\n            \"payoutAmountZar\": 10000,\n            \"beneficiaryName\": \"EXAMPLE HOLDER\",\n            \"payoutBankName\": \"Example Bank\",\n            \"payoutAccountLast4\": \"1234\",\n            \"paidAtLabel\": \"Wed 16 Dec · 15:10\",\n            \"paymentReference\": \"EXAMPLE-REF\",\n            \"payinId\": \"PAYIN_ID\",\n            \"partNo\": 1,\n            \"partTotal\": 2,\n            \"issuedAtMs\": 1797426600000\n          }\n        },\n        {\n          \"partNo\": 2,\n          \"partTotal\": 2,\n          \"slotStatus\": \"planned\",\n          \"amountZar\": 12000,\n          \"paidZar\": 0,\n          \"proofStatus\": \"not_paid\",\n          \"proof\": null\n        }\n      ]\n    }\n  ],\n  \"note\": \"Published proofs use the same public fields as GET /api/public/payout-proof. Unpublished means the part is paid and no public proof record exists yet. get_payments does not return a proof identifier. If more than one journey shares this paymentReference, read journeys[] rather than parts[].\"\n}"
      }
    ],
    "isError": false,
    "structuredContent": {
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
    },
    "_meta": {
      "httpStatus": 200,
      "scopes": [
        "corridor.read"
      ]
    }
  }
}
```
## get_linked_banks

Verified payout banks (masked). Read-only.

- **Scope:** `corridor.read`
- **REST equivalent:** `POST /api/desk/get_linked_banks`

#### Input

```json
{
  "type": "object",
  "properties": {
    "api_key": {
      "type": "string"
    }
  }
}
```

#### Example MCP call

```bash
export PAGA_API_KEY='paga_…'

curl -sS -X POST https://www.mozpaga.xyz/api/paga/mcp \
  -H "authorization: Bearer $PAGA_API_KEY" \
  -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"get_linked_banks","arguments":{}}}'
```

#### Example MCP result

The JSON-RPC `result.structuredContent` is the same object REST returns. `content[0].text` is that object stringified. Synthetic values.

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "content": [
      {
        "type": "text",
        "text": "{\n  \"ok\": true,\n  \"banks\": [\n    {\n      \"linkedBankId\": \"LINKED_BANK_ID\",\n      \"country\": \"ZA\",\n      \"bankName\": \"Example Bank\",\n      \"accountHolderName\": \"EXAMPLE HOLDER\",\n      \"accountMasked\": \"••••1234\",\n      \"isDefault\": true\n    }\n  ]\n}"
      }
    ],
    "isError": false,
    "structuredContent": {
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
    },
    "_meta": {
      "httpStatus": 200,
      "scopes": [
        "corridor.read"
      ]
    }
  }
}
```
## get_mandate

Scopes + desk/vault mandates for this pairing. Payouts stay disabled.

- **Scope:** `corridor.read`
- **REST equivalent:** `POST /api/desk/get_mandate` (vault `GET /mandate` is a different payload)

#### Input

```json
{
  "type": "object",
  "properties": {
    "api_key": {
      "type": "string"
    }
  }
}
```

#### Example MCP call

```bash
export PAGA_API_KEY='paga_…'

curl -sS -X POST https://www.mozpaga.xyz/api/paga/mcp \
  -H "authorization: Bearer $PAGA_API_KEY" \
  -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"get_mandate","arguments":{}}}'
```

#### Example MCP result

The JSON-RPC `result.structuredContent` is the same object REST returns. `content[0].text` is that object stringified. Synthetic values.

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "content": [
      {
        "type": "text",
        "text": "{\n  \"ok\": true,\n  \"mandate\": {\n    \"canReadRates\": true,\n    \"canReadPayments\": true,\n    \"canSplitPayouts\": false,\n    \"canHoldRands\": false,\n    \"canConvertReward\": false,\n    \"maxSplitLegs\": 5\n  },\n  \"desk_mandate\": {\n    \"canReadRates\": true,\n    \"canReadPayments\": true,\n    \"canSplitPayouts\": false,\n    \"canHoldRands\": false,\n    \"canConvertReward\": false,\n    \"maxSplitLegs\": 5\n  },\n  \"vault_mandate\": null,\n  \"scopes\": [\n    \"corridor.read\"\n  ],\n  \"status\": \"active\",\n  \"name\": \"Cursor\",\n  \"authMode\": \"pair\",\n  \"holdConvertEnabled\": false,\n  \"mcp_server\": \"https://www.mozpaga.xyz/api/paga/mcp\",\n  \"note\": \"Payouts disabled. USDC tools appear when scopes include vault.allocate.\"\n}"
      }
    ],
    "isError": false,
    "structuredContent": {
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
    },
    "_meta": {
      "httpStatus": 200,
      "scopes": [
        "corridor.read"
      ]
    }
  }
}
```
## get_capacity

Vault capacity / utilisation for this cycle.

- **Scope:** `vault.allocate`
- **REST equivalent:** `GET /api/vault/rest/v1/capacity`

#### Input

```json
{
  "type": "object",
  "properties": {}
}
```

#### Example MCP call

```bash
export PAGA_API_KEY='paga_…'

curl -sS -X POST https://www.mozpaga.xyz/api/paga/mcp \
  -H "authorization: Bearer $PAGA_API_KEY" \
  -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"get_capacity","arguments":{}}}'
```

#### Example MCP result

The JSON-RPC `result.structuredContent` is the same object REST returns. `content[0].text` is that object stringified. Synthetic values.

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "content": [
      {
        "type": "text",
        "text": "{\n  \"ok\": true,\n  \"current\": {\n    \"cycleDay\": \"2026-12-16\",\n    \"status\": \"open\",\n    \"cycleReturnPct\": 1,\n    \"lockHours\": 18,\n    \"cutoff\": \"15:00 SAST\",\n    \"returnAt\": \"09:00 SAST next day\",\n    \"demandUsdc\": 2000,\n    \"filledUsdc\": 1500,\n    \"openOfferUsdc\": 500,\n    \"utilizationPct\": 75,\n    \"remainingDemandUsdc\": 500,\n    \"openCapacityUsdc\": 500\n  },\n  \"next\": {\n    \"note\": \"Next cycle opens after today’s returnAt; liveReturnPct will refresh in the open window.\",\n    \"expectedCutoff\": \"15:00 SAST\",\n    \"expectedReturnAt\": \"09:00 SAST next day\",\n    \"liveReturnPctHint\": 1\n  },\n  \"mandate\": {\n    \"maxAllocationUsdc\": 5000,\n    \"corridors\": [\n      \"MZN_ZAR\"\n    ],\n    \"minReturnPct\": 2.5,\n    \"maxCommitmentHours\": 48,\n    \"redeemToWallet\": \"AGENT_SOLANA_ADDRESS\"\n  }\n}"
      }
    ],
    "isError": false,
    "structuredContent": {
      "ok": true,
      "current": {
        "cycleDay": "2026-12-16",
        "status": "open",
        "cycleReturnPct": 1,
        "lockHours": 18,
        "cutoff": "15:00 SAST",
        "returnAt": "09:00 SAST next day",
        "demandUsdc": 2000,
        "filledUsdc": 1500,
        "openOfferUsdc": 500,
        "utilizationPct": 75,
        "remainingDemandUsdc": 500,
        "openCapacityUsdc": 500
      },
      "next": {
        "note": "Next cycle opens after today’s returnAt; liveReturnPct will refresh in the open window.",
        "expectedCutoff": "15:00 SAST",
        "expectedReturnAt": "09:00 SAST next day",
        "liveReturnPctHint": 1
      },
      "mandate": {
        "maxAllocationUsdc": 5000,
        "corridors": [
          "MZN_ZAR"
        ],
        "minReturnPct": 2.5,
        "maxCommitmentHours": 48,
        "redeemToWallet": "AGENT_SOLANA_ADDRESS"
      }
    },
    "_meta": {
      "httpStatus": 200,
      "scopes": [
        "corridor.read",
        "vault.allocate"
      ]
    }
  }
}
```
## get_position

Current vault position for the paired agent.

- **Scope:** `vault.allocate`
- **REST equivalent:** `GET /api/vault/rest/v1/position`

#### Input

```json
{
  "type": "object",
  "properties": {}
}
```

#### Example MCP call

```bash
export PAGA_API_KEY='paga_…'

curl -sS -X POST https://www.mozpaga.xyz/api/paga/mcp \
  -H "authorization: Bearer $PAGA_API_KEY" \
  -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"get_position","arguments":{}}}'
```

#### Example MCP result

The JSON-RPC `result.structuredContent` is the same object REST returns. `content[0].text` is that object stringified. Synthetic values.

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "content": [
      {
        "type": "text",
        "text": "{\n  \"ok\": true,\n  \"position\": {\n    \"availableUsdc\": 100,\n    \"committedUsdc\": 0,\n    \"inUseUsdc\": 400,\n    \"pendingWithdrawalUsdc\": 0,\n    \"pagPoints\": 12.5,\n    \"pendingWithdrawal\": null,\n    \"suppliedUsdc\": 500,\n    \"idleUsdc\": 100,\n    \"offeredUsdc\": 0,\n    \"usedUsdc\": 400,\n    \"redemptionRequestedUsdc\": 0,\n    \"withdrawableNowUsd\": 100,\n    \"earnedUsdToday\": 12.5,\n    \"linkedSolanaWallet\": \"AGENT_SOLANA_ADDRESS\",\n    \"redeemToWallet\": \"AGENT_SOLANA_ADDRESS\",\n    \"note\": \"availableUsdc is idle. committedUsdc is offered and not yet used. inUseUsdc is funding deliveries. Prefer inUseUsdc and offeredUsdc over legacy aliases.\"\n  }\n}"
      }
    ],
    "isError": false,
    "structuredContent": {
      "ok": true,
      "position": {
        "availableUsdc": 100,
        "committedUsdc": 0,
        "inUseUsdc": 400,
        "pendingWithdrawalUsdc": 0,
        "pagPoints": 12.5,
        "pendingWithdrawal": null,
        "suppliedUsdc": 500,
        "idleUsdc": 100,
        "offeredUsdc": 0,
        "usedUsdc": 400,
        "redemptionRequestedUsdc": 0,
        "withdrawableNowUsd": 100,
        "earnedUsdToday": 12.5,
        "linkedSolanaWallet": "AGENT_SOLANA_ADDRESS",
        "redeemToWallet": "AGENT_SOLANA_ADDRESS",
        "note": "availableUsdc is idle. committedUsdc is offered and not yet used. inUseUsdc is funding deliveries. Prefer inUseUsdc and offeredUsdc over legacy aliases."
      }
    },
    "_meta": {
      "httpStatus": 200,
      "scopes": [
        "corridor.read",
        "vault.allocate"
      ]
    }
  }
}
```
## get_terms

Facility terms (clock, return rule, risk).

- **Scope:** `vault.allocate`
- **REST equivalent:** `GET /api/vault/rest/v1/terms`

#### Input

```json
{
  "type": "object",
  "properties": {}
}
```

#### Example MCP call

```bash
export PAGA_API_KEY='paga_…'

curl -sS -X POST https://www.mozpaga.xyz/api/paga/mcp \
  -H "authorization: Bearer $PAGA_API_KEY" \
  -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"get_terms","arguments":{}}}'
```

#### Example MCP result

The JSON-RPC `result.structuredContent` is the same object REST returns. `content[0].text` is that object stringified. Synthetic values.

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "content": [
      {
        "type": "text",
        "text": "{\n  \"ok\": true,\n  \"corridor\": \"MZN_ZAR\",\n  \"deposit\": {\n    \"asset\": \"USDC\",\n    \"chain\": \"Solana\",\n    \"treasury\": \"TREASURY_FROM_GET_TERMS\",\n    \"mint\": \"EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v\",\n    \"autoCommit\": true,\n    \"depositsPaused\": false,\n    \"pauseReason\": null,\n    \"note\": \"Send SPL USDC to treasury, or pay solanaPayUrl from deposit_instructions. Confirmed deposits are committed automatically and offered for the cycle.\"\n  },\n  \"caps\": {\n    \"maxUsdcPerWallet\": 50000,\n    \"maxUsdcPerCycle\": 250000,\n    \"minMeaningfulUsdc\": 5000\n  },\n  \"cycle\": {\n    \"cutoff\": \"15:00 SAST\",\n    \"returnAt\": \"09:00 SAST next day\",\n    \"typicalLockHours\": 18,\n    \"liveReturnPct\": 1,\n    \"openRatePct\": 1,\n    \"afternoonTroughPct\": 0.55,\n    \"lateBumpPct\": 0.25,\n    \"corridorMarginBandPct\": [\n      10,\n      12\n    ],\n    \"fillRule\": \"Mandate-eligible offers, then FIFO by offer time\",\n    \"deskFloatCeilingZar\": 100000,\n    \"providerShareOfVaultMarginPct\": 40,\n    \"vaultSameDayCutoffSast\": \"15:00\",\n    \"note\": \"Providers earn only on vault-attributable margin (capital actually used), at 40% of that slice. Desk float (routing + own books) up to R100k/user/day keeps 100% with PAGA. Same-day vault beyond R100k only before 15:00 SAST. Daily yield follows the liquidity curve (~0.55–1.2%). Variable — not a fixed APY.\"\n  },\n  \"rewards\": {\n    \"unit\": \"PAG\",\n    \"accrual\": \"Accrues on USDC that funds deliveries (in use) for the cycle and is stored as pagAccrued until claim.\",\n    \"claimToUsdc\": \"Claim converts PAG to USDC under the live rule and uses the same withdrawal pipeline to the deposit wallet, within 24 hours. Reward claim is not available to agents.\",\n    \"withdrawTogether\": true\n  },\n  \"withdrawal\": {\n    \"destination\": \"Deposit wallet only (linkedSolanaWallet). No destination field.\",\n    \"slaHours\": 24,\n    \"statuses\": [\n      \"processing\",\n      \"scheduled\",\n      \"paid\"\n    ],\n    \"midCycle\": \"In-use capital cannot leave mid-cycle; idle + offered (cancel) can.\"\n  },\n  \"auth\": {\n    \"pairingApiKey\": true,\n    \"siwsForWrites\": true,\n    \"oauthReadOnly\": \"Directory OAuth Bearer (paga_oauth_*) is accepted for read tools; writes require paired API key + SIWS.\"\n  }\n}"
      }
    ],
    "isError": false,
    "structuredContent": {
      "ok": true,
      "corridor": "MZN_ZAR",
      "deposit": {
        "asset": "USDC",
        "chain": "Solana",
        "treasury": "TREASURY_FROM_GET_TERMS",
        "mint": "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
        "autoCommit": true,
        "depositsPaused": false,
        "pauseReason": null,
        "note": "Send SPL USDC to treasury, or pay solanaPayUrl from deposit_instructions. Confirmed deposits are committed automatically and offered for the cycle."
      },
      "caps": {
        "maxUsdcPerWallet": 50000,
        "maxUsdcPerCycle": 250000,
        "minMeaningfulUsdc": 5000
      },
      "cycle": {
        "cutoff": "15:00 SAST",
        "returnAt": "09:00 SAST next day",
        "typicalLockHours": 18,
        "liveReturnPct": 1,
        "openRatePct": 1,
        "afternoonTroughPct": 0.55,
        "lateBumpPct": 0.25,
        "corridorMarginBandPct": [
          10,
          12
        ],
        "fillRule": "Mandate-eligible offers, then FIFO by offer time",
        "deskFloatCeilingZar": 100000,
        "providerShareOfVaultMarginPct": 40,
        "vaultSameDayCutoffSast": "15:00",
        "note": "Providers earn only on vault-attributable margin (capital actually used), at 40% of that slice. Desk float (routing + own books) up to R100k/user/day keeps 100% with PAGA. Same-day vault beyond R100k only before 15:00 SAST. Daily yield follows the liquidity curve (~0.55–1.2%). Variable — not a fixed APY."
      },
      "rewards": {
        "unit": "PAG",
        "accrual": "Accrues on USDC that funds deliveries (in use) for the cycle and is stored as pagAccrued until claim.",
        "claimToUsdc": "Claim converts PAG to USDC under the live rule and uses the same withdrawal pipeline to the deposit wallet, within 24 hours. Reward claim is not available to agents.",
        "withdrawTogether": true
      },
      "withdrawal": {
        "destination": "Deposit wallet only (linkedSolanaWallet). No destination field.",
        "slaHours": 24,
        "statuses": [
          "processing",
          "scheduled",
          "paid"
        ],
        "midCycle": "In-use capital cannot leave mid-cycle; idle + offered (cancel) can."
      },
      "auth": {
        "pairingApiKey": true,
        "siwsForWrites": true,
        "oauthReadOnly": "Directory OAuth Bearer (paga_oauth_*) is accepted for read tools; writes require paired API key + SIWS."
      }
    },
    "_meta": {
      "httpStatus": 200,
      "scopes": [
        "corridor.read",
        "vault.allocate"
      ]
    }
  }
}
```
## get_risk_disclosure

Risk disclosure for suppliers.

- **Scope:** `vault.allocate`
- **REST equivalent:** `GET /api/vault/rest/v1/risk`

#### Input

```json
{
  "type": "object",
  "properties": {}
}
```

#### Example MCP call

```bash
export PAGA_API_KEY='paga_…'

curl -sS -X POST https://www.mozpaga.xyz/api/paga/mcp \
  -H "authorization: Bearer $PAGA_API_KEY" \
  -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"get_risk_disclosure","arguments":{}}}'
```

#### Example MCP result

The JSON-RPC `result.structuredContent` is the same object REST returns. `content[0].text` is that object stringified. Synthetic values.

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "content": [
      {
        "type": "text",
        "text": "{\n  \"ok\": true,\n  \"disclosures\": [\n    \"USDC funding deliveries leaves the on-chain treasury into the MZN↔ZAR corridor until cycle return.\",\n    \"Returns are variable and depend on desk demand, FX, and settlement — not a fixed APY or guaranteed yield.\",\n    \"In-use capital cannot be withdrawn mid-cycle; idle/offered capital can leave to the deposit wallet within ~24h.\",\n    \"PAGA never holds agent or Phantom private keys. Agents propose; wallet signatures move funds.\",\n    \"Reward claim is not available to agents. Accrued PAG remains on get_position.\",\n    \"Bank routing can pause deposits (circuit breaker via vaultSafety.depositsPaused).\",\n    \"Per-wallet and per-cycle USDC caps are enforced server-side before credit and commit.\",\n    \"Deposit source wallets are screened (KYT/sanctions denylist stub) before ledger credit.\",\n    \"Mutating MCP writes require SIWS once an agent wallet is registered; idempotencyKey is supported on withdrawals.\",\n    \"Directory OAuth tokens are read-only on the vault MCP.\"\n  ]\n}"
      }
    ],
    "isError": false,
    "structuredContent": {
      "ok": true,
      "disclosures": [
        "USDC funding deliveries leaves the on-chain treasury into the MZN↔ZAR corridor until cycle return.",
        "Returns are variable and depend on desk demand, FX, and settlement — not a fixed APY or guaranteed yield.",
        "In-use capital cannot be withdrawn mid-cycle; idle/offered capital can leave to the deposit wallet within ~24h.",
        "PAGA never holds agent or Phantom private keys. Agents propose; wallet signatures move funds.",
        "Reward claim is not available to agents. Accrued PAG remains on get_position.",
        "Bank routing can pause deposits (circuit breaker via vaultSafety.depositsPaused).",
        "Per-wallet and per-cycle USDC caps are enforced server-side before credit and commit.",
        "Deposit source wallets are screened (KYT/sanctions denylist stub) before ledger credit.",
        "Mutating MCP writes require SIWS once an agent wallet is registered; idempotencyKey is supported on withdrawals.",
        "Directory OAuth tokens are read-only on the vault MCP."
      ]
    },
    "_meta": {
      "httpStatus": 200,
      "scopes": [
        "corridor.read",
        "vault.allocate"
      ]
    }
  }
}
```
## get_withdrawal_status

Pending + recent withdrawals.

- **Scope:** `vault.allocate`
- **REST equivalent:** `GET /api/vault/rest/v1/withdrawals`

#### Input

```json
{
  "type": "object",
  "properties": {}
}
```

#### Example MCP call

```bash
export PAGA_API_KEY='paga_…'

curl -sS -X POST https://www.mozpaga.xyz/api/paga/mcp \
  -H "authorization: Bearer $PAGA_API_KEY" \
  -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"get_withdrawal_status","arguments":{}}}'
```

#### Example MCP result

The JSON-RPC `result.structuredContent` is the same object REST returns. `content[0].text` is that object stringified. Synthetic values.

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "content": [
      {
        "type": "text",
        "text": "{\n  \"ok\": true,\n  \"pending\": {\n    \"id\": \"wd_example\",\n    \"amountUsdc\": 50,\n    \"status\": \"scheduled\",\n    \"expectedByMs\": 1797508800000,\n    \"expectedByLabel\": \"Thu 14:00\",\n    \"toWallet\": \"AGENT_SOLANA_ADDRESS\",\n    \"createdAtMs\": 1797422400000,\n    \"paidAtMs\": null,\n    \"txHash\": null\n  },\n  \"recent\": [\n    {\n      \"id\": \"wd_example\",\n      \"amountUsdc\": 50,\n      \"status\": \"scheduled\",\n      \"expectedByMs\": 1797508800000,\n      \"expectedByLabel\": \"Thu 14:00\",\n      \"toWallet\": \"AGENT_SOLANA_ADDRESS\",\n      \"createdAtMs\": 1797422400000,\n      \"paidAtMs\": null,\n      \"txHash\": null\n    }\n  ],\n  \"note\": \"Open withdrawal scheduled; arrives by Thu 14:00 (≤24h).\"\n}"
      }
    ],
    "isError": false,
    "structuredContent": {
      "ok": true,
      "pending": {
        "id": "wd_example",
        "amountUsdc": 50,
        "status": "scheduled",
        "expectedByMs": 1797508800000,
        "expectedByLabel": "Thu 14:00",
        "toWallet": "AGENT_SOLANA_ADDRESS",
        "createdAtMs": 1797422400000,
        "paidAtMs": null,
        "txHash": null
      },
      "recent": [
        {
          "id": "wd_example",
          "amountUsdc": 50,
          "status": "scheduled",
          "expectedByMs": 1797508800000,
          "expectedByLabel": "Thu 14:00",
          "toWallet": "AGENT_SOLANA_ADDRESS",
          "createdAtMs": 1797422400000,
          "paidAtMs": null,
          "txHash": null
        }
      ],
      "note": "Open withdrawal scheduled; arrives by Thu 14:00 (≤24h)."
    },
    "_meta": {
      "httpStatus": 200,
      "scopes": [
        "corridor.read",
        "vault.allocate"
      ]
    }
  }
}
```
## get_withdrawal

Single withdrawal by id.

- **Scope:** `vault.allocate`
- **REST equivalent:** `GET /api/vault/rest/v1/withdrawals/{id}`

#### Input

```json
{
  "type": "object",
  "properties": {
    "id": {
      "type": "string",
      "description": "Withdrawal id."
    }
  },
  "required": [
    "id"
  ]
}
```

#### Example MCP call

```bash
export PAGA_API_KEY='paga_…'

curl -sS -X POST https://www.mozpaga.xyz/api/paga/mcp \
  -H "authorization: Bearer $PAGA_API_KEY" \
  -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"get_withdrawal","arguments":{"id":"WITHDRAWAL_ID"}}}'
```

#### Example MCP result

The JSON-RPC `result.structuredContent` is the same object REST returns. `content[0].text` is that object stringified. Synthetic values.

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "content": [
      {
        "type": "text",
        "text": "{\n  \"ok\": true,\n  \"withdrawal\": {\n    \"id\": \"wd_example\",\n    \"amountUsdc\": 50,\n    \"status\": \"scheduled\",\n    \"expectedByMs\": 1797508800000,\n    \"expectedByLabel\": \"Thu 14:00\",\n    \"toWallet\": \"AGENT_SOLANA_ADDRESS\",\n    \"createdAtMs\": 1797422400000,\n    \"paidAtMs\": null,\n    \"txHash\": null\n  }\n}"
      }
    ],
    "isError": false,
    "structuredContent": {
      "ok": true,
      "withdrawal": {
        "id": "wd_example",
        "amountUsdc": 50,
        "status": "scheduled",
        "expectedByMs": 1797508800000,
        "expectedByLabel": "Thu 14:00",
        "toWallet": "AGENT_SOLANA_ADDRESS",
        "createdAtMs": 1797422400000,
        "paidAtMs": null,
        "txHash": null
      }
    },
    "_meta": {
      "httpStatus": 200,
      "scopes": [
        "corridor.read",
        "vault.allocate"
      ]
    }
  }
}
```
## get_cycle_history

Recent cycle history.

- **Scope:** `vault.allocate`
- **REST equivalent:** `GET /api/vault/rest/v1/cycles`

#### Input

```json
{
  "type": "object",
  "properties": {
    "limit": {
      "type": "number",
      "description": "Maximum number of cycle rows to return. Default 14."
    }
  }
}
```

#### Example MCP call

```bash
export PAGA_API_KEY='paga_…'

curl -sS -X POST https://www.mozpaga.xyz/api/paga/mcp \
  -H "authorization: Bearer $PAGA_API_KEY" \
  -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"get_cycle_history","arguments":{"limit":14}}}'
```

#### Example MCP result

The JSON-RPC `result.structuredContent` is the same object REST returns. `content[0].text` is that object stringified. Synthetic values.

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "content": [
      {
        "type": "text",
        "text": "{\n  \"ok\": true,\n  \"cycles\": [\n    {\n      \"cycleDay\": \"2026-12-15\",\n      \"status\": \"settled\",\n      \"cycleReturnPct\": 1,\n      \"demandUsdc\": 2000,\n      \"filledUsdc\": 2000,\n      \"utilizationPct\": 100,\n      \"expectedMarginUsdc\": 20,\n      \"realizedMarginUsdc\": 18.4,\n      \"lockHours\": 18,\n      \"atMs\": 1797336000000\n    }\n  ]\n}"
      }
    ],
    "isError": false,
    "structuredContent": {
      "ok": true,
      "cycles": [
        {
          "cycleDay": "2026-12-15",
          "status": "settled",
          "cycleReturnPct": 1,
          "demandUsdc": 2000,
          "filledUsdc": 2000,
          "utilizationPct": 100,
          "expectedMarginUsdc": 20,
          "realizedMarginUsdc": 18.4,
          "lockHours": 18,
          "atMs": 1797336000000
        }
      ]
    },
    "_meta": {
      "httpStatus": 200,
      "scopes": [
        "corridor.read",
        "vault.allocate"
      ]
    }
  }
}
```
## get_cycle_statement

This provider’s closed-cycle capital statement. Amounts are integer micro-USDC. Presentation separates current amounts from any change from the previous statement. Other providers’ statements are not returned.

- **Scope:** `vault.allocate`
- **REST equivalent:** See REST reference

#### Input

```json
{
  "type": "object",
  "properties": {
    "cycleDay": {
      "type": "string",
      "description": "Cycle day YYYY-MM-DD."
    },
    "revision": {
      "type": "number",
      "description": "Statement revision. Default: latest."
    }
  },
  "required": [
    "cycleDay"
  ]
}
```

#### Example MCP call

```bash
export PAGA_API_KEY='paga_…'

curl -sS -X POST https://www.mozpaga.xyz/api/paga/mcp \
  -H "authorization: Bearer $PAGA_API_KEY" \
  -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"get_cycle_statement","arguments":{"cycleDay":"2026-12-21"}}}'
```

#### Example MCP result

The JSON-RPC `result.structuredContent` is the same object REST returns. `content[0].text` is that object stringified. Synthetic values.

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "content": [
      {
        "type": "text",
        "text": "{\n  \"ok\": true,\n  \"cycleDay\": \"2026-12-21\",\n  \"revision\": 1,\n  \"latestRevision\": 1,\n  \"statement\": {\n    \"schema\": \"paga.cycle.statement.v1\",\n    \"version\": 1,\n    \"cycleDay\": \"2026-12-21\",\n    \"revision\": 1,\n    \"currency\": \"USDC\",\n    \"decimals\": 6,\n    \"openingCapitalUnits\": \"8000000000\",\n    \"committedUnits\": \"8000000000\",\n    \"deployedUnits\": \"3000000000\",\n    \"capitalReturnedUnits\": \"3000000000\",\n    \"realisedMarginUnits\": \"42857143\",\n    \"contractualShareUnits\": \"17142857\",\n    \"feesAndDeductionsUnits\": \"0\",\n    \"withdrawalsUnits\": \"0\",\n    \"closingCapitalUnits\": \"8017142857\",\n    \"outstandingUnits\": \"0\",\n    \"adjustmentsUnits\": \"0\",\n    \"providerBindingCommitment\": \"cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc\"\n  },\n  \"presentation\": {\n    \"openingCapitalUnits\": \"8000000000\",\n    \"committedUnits\": \"8000000000\",\n    \"deployedUnits\": \"3000000000\",\n    \"unusedUnits\": \"5000000000\",\n    \"capitalReturnedUnits\": \"3000000000\",\n    \"realisedMarginUnits\": \"42857143\",\n    \"contractualShareUnits\": \"17142857\",\n    \"withdrawalsUnits\": \"0\",\n    \"closingCapitalUnits\": \"8017142857\",\n    \"outstandingUnits\": \"0\",\n    \"changeFromPreviousStatement\": null,\n    \"reconciles\": true,\n    \"reconciliation\": {\n      \"unusedEqualsCommittedMinusDeployed\": true,\n      \"closingEqualsOpeningPlusEarningsMinusWithdrawals\": true,\n      \"earningsIncludeChangeFromPrevious\": true\n    }\n  },\n  \"publication\": \"finalized\",\n  \"signature\": \"DEVNET_SIGNATURE\",\n  \"explorerUrl\": \"https://explorer.solana.com/tx/DEVNET_SIGNATURE?cluster=devnet\",\n  \"merkleRoot\": \"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\",\n  \"previousRoot\": null,\n  \"publisher\": \"PUBLISHER_AUTHORITY\",\n  \"network\": \"devnet\",\n  \"history\": [\n    {\n      \"revision\": 1,\n      \"merkleRoot\": \"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\",\n      \"previousRoot\": null,\n      \"publication\": \"finalized\",\n      \"signature\": \"DEVNET_SIGNATURE\",\n      \"correctionReason\": null\n    }\n  ]\n}"
      }
    ],
    "isError": false,
    "structuredContent": {
      "ok": true,
      "cycleDay": "2026-12-21",
      "revision": 1,
      "latestRevision": 1,
      "statement": {
        "schema": "paga.cycle.statement.v1",
        "version": 1,
        "cycleDay": "2026-12-21",
        "revision": 1,
        "currency": "USDC",
        "decimals": 6,
        "openingCapitalUnits": "8000000000",
        "committedUnits": "8000000000",
        "deployedUnits": "3000000000",
        "capitalReturnedUnits": "3000000000",
        "realisedMarginUnits": "42857143",
        "contractualShareUnits": "17142857",
        "feesAndDeductionsUnits": "0",
        "withdrawalsUnits": "0",
        "closingCapitalUnits": "8017142857",
        "outstandingUnits": "0",
        "adjustmentsUnits": "0",
        "providerBindingCommitment": "cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc"
      },
      "presentation": {
        "openingCapitalUnits": "8000000000",
        "committedUnits": "8000000000",
        "deployedUnits": "3000000000",
        "unusedUnits": "5000000000",
        "capitalReturnedUnits": "3000000000",
        "realisedMarginUnits": "42857143",
        "contractualShareUnits": "17142857",
        "withdrawalsUnits": "0",
        "closingCapitalUnits": "8017142857",
        "outstandingUnits": "0",
        "changeFromPreviousStatement": null,
        "reconciles": true,
        "reconciliation": {
          "unusedEqualsCommittedMinusDeployed": true,
          "closingEqualsOpeningPlusEarningsMinusWithdrawals": true,
          "earningsIncludeChangeFromPrevious": true
        }
      },
      "publication": "finalized",
      "signature": "DEVNET_SIGNATURE",
      "explorerUrl": "https://explorer.solana.com/tx/DEVNET_SIGNATURE?cluster=devnet",
      "merkleRoot": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      "previousRoot": null,
      "publisher": "PUBLISHER_AUTHORITY",
      "network": "devnet",
      "history": [
        {
          "revision": 1,
          "merkleRoot": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "previousRoot": null,
          "publication": "finalized",
          "signature": "DEVNET_SIGNATURE",
          "correctionReason": null
        }
      ]
    },
    "_meta": {
      "httpStatus": 200,
      "scopes": [
        "corridor.read",
        "vault.allocate"
      ]
    }
  }
}
```
## get_cycle_statement_proof

Downloadable verification bundle for this provider’s cycle statement. Verify with an independent Solana RPC. Discover later revisions from the cycle lookup address when present, otherwise from the publishing authority. Supply the binding secret retained before settlement.

- **Scope:** `vault.allocate`
- **REST equivalent:** See REST reference

#### Input

```json
{
  "type": "object",
  "properties": {
    "cycleDay": {
      "type": "string",
      "description": "Cycle day YYYY-MM-DD."
    },
    "revision": {
      "type": "number",
      "description": "Statement revision. Default: latest."
    }
  },
  "required": [
    "cycleDay"
  ]
}
```

#### Example MCP call

```bash
export PAGA_API_KEY='paga_…'

curl -sS -X POST https://www.mozpaga.xyz/api/paga/mcp \
  -H "authorization: Bearer $PAGA_API_KEY" \
  -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"get_cycle_statement_proof","arguments":{"cycleDay":"2026-12-21"}}}'
```

#### Example MCP result

The JSON-RPC `result.structuredContent` is the same object REST returns. `content[0].text` is that object stringified. Synthetic values.

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "content": [
      {
        "type": "text",
        "text": "{\n  \"ok\": true,\n  \"bundle\": {\n    \"schema\": \"paga.cycle.statement.bundle.v1\",\n    \"version\": 1,\n    \"network\": \"devnet\",\n    \"genesisHash\": \"EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG\",\n    \"publisher\": \"PUBLISHER_AUTHORITY\",\n    \"cycleDay\": \"2026-12-21\",\n    \"revision\": 1,\n    \"previousRoot\": null,\n    \"merkleRoot\": \"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\",\n    \"signature\": \"DEVNET_SIGNATURE\",\n    \"explorerUrl\": \"https://explorer.solana.com/tx/DEVNET_SIGNATURE?cluster=devnet\",\n    \"statement\": {\n      \"schema\": \"paga.cycle.statement.v1\",\n      \"version\": 1,\n      \"cycleDay\": \"2026-12-21\",\n      \"revision\": 1,\n      \"currency\": \"USDC\",\n      \"decimals\": 6,\n      \"openingCapitalUnits\": \"8000000000\",\n      \"committedUnits\": \"8000000000\",\n      \"deployedUnits\": \"3000000000\",\n      \"capitalReturnedUnits\": \"3000000000\",\n      \"realisedMarginUnits\": \"42857143\",\n      \"contractualShareUnits\": \"17142857\",\n      \"feesAndDeductionsUnits\": \"0\",\n      \"withdrawalsUnits\": \"0\",\n      \"closingCapitalUnits\": \"8017142857\",\n      \"outstandingUnits\": \"0\",\n      \"adjustmentsUnits\": \"0\",\n      \"providerBindingCommitment\": \"cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc\"\n    },\n    \"blindingHex\": \"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb\",\n    \"merklePath\": [],\n    \"bindingScheme\": \"standing-key-v1\",\n    \"publication\": \"finalized\"\n  },\n  \"presentation\": {\n    \"openingCapitalUnits\": \"8000000000\",\n    \"committedUnits\": \"8000000000\",\n    \"deployedUnits\": \"3000000000\",\n    \"unusedUnits\": \"5000000000\",\n    \"capitalReturnedUnits\": \"3000000000\",\n    \"realisedMarginUnits\": \"42857143\",\n    \"contractualShareUnits\": \"17142857\",\n    \"withdrawalsUnits\": \"0\",\n    \"closingCapitalUnits\": \"8017142857\",\n    \"outstandingUnits\": \"0\",\n    \"changeFromPreviousStatement\": null,\n    \"reconciles\": true,\n    \"reconciliation\": {\n      \"unusedEqualsCommittedMinusDeployed\": true,\n      \"closingEqualsOpeningPlusEarningsMinusWithdrawals\": true,\n      \"earningsIncludeChangeFromPrevious\": true\n    }\n  },\n  \"note\": \"Verify this bundle with the standalone verifier and an independently chosen Solana RPC. Discover later revisions from the cycle lookup address when the publication includes it, otherwise from the publishing authority. Do not trust a PAGA verification result.\"\n}"
      }
    ],
    "isError": false,
    "structuredContent": {
      "ok": true,
      "bundle": {
        "schema": "paga.cycle.statement.bundle.v1",
        "version": 1,
        "network": "devnet",
        "genesisHash": "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG",
        "publisher": "PUBLISHER_AUTHORITY",
        "cycleDay": "2026-12-21",
        "revision": 1,
        "previousRoot": null,
        "merkleRoot": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        "signature": "DEVNET_SIGNATURE",
        "explorerUrl": "https://explorer.solana.com/tx/DEVNET_SIGNATURE?cluster=devnet",
        "statement": {
          "schema": "paga.cycle.statement.v1",
          "version": 1,
          "cycleDay": "2026-12-21",
          "revision": 1,
          "currency": "USDC",
          "decimals": 6,
          "openingCapitalUnits": "8000000000",
          "committedUnits": "8000000000",
          "deployedUnits": "3000000000",
          "capitalReturnedUnits": "3000000000",
          "realisedMarginUnits": "42857143",
          "contractualShareUnits": "17142857",
          "feesAndDeductionsUnits": "0",
          "withdrawalsUnits": "0",
          "closingCapitalUnits": "8017142857",
          "outstandingUnits": "0",
          "adjustmentsUnits": "0",
          "providerBindingCommitment": "cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc"
        },
        "blindingHex": "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
        "merklePath": [],
        "bindingScheme": "standing-key-v1",
        "publication": "finalized"
      },
      "presentation": {
        "openingCapitalUnits": "8000000000",
        "committedUnits": "8000000000",
        "deployedUnits": "3000000000",
        "unusedUnits": "5000000000",
        "capitalReturnedUnits": "3000000000",
        "realisedMarginUnits": "42857143",
        "contractualShareUnits": "17142857",
        "withdrawalsUnits": "0",
        "closingCapitalUnits": "8017142857",
        "outstandingUnits": "0",
        "changeFromPreviousStatement": null,
        "reconciles": true,
        "reconciliation": {
          "unusedEqualsCommittedMinusDeployed": true,
          "closingEqualsOpeningPlusEarningsMinusWithdrawals": true,
          "earningsIncludeChangeFromPrevious": true
        }
      },
      "note": "Verify this bundle with the standalone verifier and an independently chosen Solana RPC. Discover later revisions from the cycle lookup address when the publication includes it, otherwise from the publishing authority. Do not trust a PAGA verification result."
    },
    "_meta": {
      "httpStatus": 200,
      "scopes": [
        "corridor.read",
        "vault.allocate"
      ]
    }
  }
}
```
## get_cycle_commitments

Revision history for a cycle commitment. Roots and publication signatures only. No provider amounts.

- **Scope:** `vault.allocate`
- **REST equivalent:** See REST reference

#### Input

```json
{
  "type": "object",
  "properties": {
    "cycleDay": {
      "type": "string",
      "description": "Cycle day YYYY-MM-DD."
    }
  },
  "required": [
    "cycleDay"
  ]
}
```

#### Example MCP call

```bash
export PAGA_API_KEY='paga_…'

curl -sS -X POST https://www.mozpaga.xyz/api/paga/mcp \
  -H "authorization: Bearer $PAGA_API_KEY" \
  -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"get_cycle_commitments","arguments":{"cycleDay":"2026-12-21"}}}'
```

#### Example MCP result

The JSON-RPC `result.structuredContent` is the same object REST returns. `content[0].text` is that object stringified. Synthetic values.

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "content": [
      {
        "type": "text",
        "text": "{\n  \"ok\": true,\n  \"cycleDay\": \"2026-12-21\",\n  \"revisions\": [\n    {\n      \"revision\": 1,\n      \"merkleRoot\": \"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\",\n      \"previousRoot\": null,\n      \"publication\": \"finalized\",\n      \"signature\": \"DEVNET_SIGNATURE\",\n      \"publisher\": \"PUBLISHER_AUTHORITY\",\n      \"network\": \"devnet\",\n      \"correctionReason\": null\n    }\n  ]\n}"
      }
    ],
    "isError": false,
    "structuredContent": {
      "ok": true,
      "cycleDay": "2026-12-21",
      "revisions": [
        {
          "revision": 1,
          "merkleRoot": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "previousRoot": null,
          "publication": "finalized",
          "signature": "DEVNET_SIGNATURE",
          "publisher": "PUBLISHER_AUTHORITY",
          "network": "devnet",
          "correctionReason": null
        }
      ]
    },
    "_meta": {
      "httpStatus": 200,
      "scopes": [
        "corridor.read",
        "vault.allocate"
      ]
    }
  }
}
```
## register_cycle_binding

Register a standing public binding key once. It covers every later cycle. Submit only the public key. The secret and any wallet signature stay on the provider side. A replacement applies to future cycles only.

- **Scope:** `vault.allocate`
- **REST equivalent:** See REST reference

#### Input

```json
{
  "type": "object",
  "properties": {
    "publicKeyHex": {
      "type": "string",
      "description": "32-byte lowercase hex public key derived from the provider-retained secret."
    },
    "replace": {
      "type": "boolean",
      "description": "Replace the registered key. The new key applies to future cycles only."
    },
    "effectiveFromCycleDay": {
      "type": "string",
      "description": "First cycle day the key applies to. A replacement must be a future cycle day."
    }
  },
  "required": [
    "publicKeyHex"
  ]
}
```

#### Example MCP call

```bash
export PAGA_API_KEY='paga_…'

curl -sS -X POST https://www.mozpaga.xyz/api/paga/mcp \
  -H "authorization: Bearer $PAGA_API_KEY" \
  -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"register_cycle_binding","arguments":{"publicKeyHex":"cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc"}}}'
```

#### Example MCP result

The JSON-RPC `result.structuredContent` is the same object REST returns. `content[0].text` is that object stringified. Synthetic values.

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "content": [
      {
        "type": "text",
        "text": "{\n  \"ok\": true,\n  \"publicKeyHex\": \"cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc\",\n  \"effectiveFromCycleDay\": \"2026-12-21\"\n}"
      }
    ],
    "isError": false,
    "structuredContent": {
      "ok": true,
      "publicKeyHex": "cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
      "effectiveFromCycleDay": "2026-12-21"
    },
    "_meta": {
      "httpStatus": 200,
      "scopes": [
        "corridor.read",
        "vault.allocate"
      ]
    }
  }
}
```
## get_cycle_risk

Cycle clock, accounting cycle records, unassessed risk fields and observed indicators. risk is null and level is unassessed until a calibrated model lands.

- **Scope:** `vault.allocate`
- **REST equivalent:** `GET /api/vault/rest/v1/cycle-risk`

#### Input

```json
{
  "type": "object",
  "properties": {}
}
```

#### Example MCP call

```bash
export PAGA_API_KEY='paga_…'

curl -sS -X POST https://www.mozpaga.xyz/api/paga/mcp \
  -H "authorization: Bearer $PAGA_API_KEY" \
  -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"get_cycle_risk","arguments":{}}}'
```

#### Example MCP result

The JSON-RPC `result.structuredContent` is the same object REST returns. `content[0].text` is that object stringified. Synthetic values.

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "content": [
      {
        "type": "text",
        "text": "{\n  \"ok\": true,\n  \"cycles\": [\n    {\n      \"date\": \"2026-12-15\",\n      \"filledUsdc\": 0,\n      \"demandUsdc\": 2000,\n      \"accountingIntervalHours\": 24.58,\n      \"durationDefinition\": \"committedAtMs_to_settledAtMs\",\n      \"capitalDeployed\": false,\n      \"hours\": 24.58,\n      \"onTime\": null\n    }\n  ],\n  \"live\": {\n    \"startedAt\": 1797404400000,\n    \"elapsedHours\": 5,\n    \"dueAt\": 1797490800000\n  },\n  \"risk\": null,\n  \"level\": \"unassessed\",\n  \"drivers\": [],\n  \"buffer\": {\n    \"amount\": 250000\n  },\n  \"assessment\": {\n    \"status\": \"unassessed\",\n    \"empirical\": false,\n    \"model\": null,\n    \"asOfMs\": 1797422400000,\n    \"sources\": {\n      \"live\": \"clock\",\n      \"cycles\": \"accounting\",\n      \"risk\": \"unavailable\",\n      \"drivers\": \"unavailable\",\n      \"buffer\": \"config\"\n    },\n    \"historyStatus\": \"insufficient\",\n    \"note\": \"risk, level and drivers are unassessed. No calibrated delivery-risk model is published. cycles are vault accounting records: accountingIntervalHours is committedAtMs to settledAtMs, not capital-return time. Read indicators for observed operational data.\"\n  },\n  \"indicators\": {\n    \"vaultUtilisationPct\": {\n      \"id\": \"vaultUtilisationPct\",\n      \"value\": null,\n      \"unit\": \"percent\",\n      \"observedAtMs\": 1797422100000,\n      \"status\": \"unavailable\",\n      \"kind\": \"unavailable\",\n      \"definition\": \"usedUsdc / suppliedUsdc × 100. Unavailable when supplied vault USDC is zero or missing.\"\n    },\n    \"remainingDemandUsdc\": {\n      \"id\": \"remainingDemandUsdc\",\n      \"value\": 2000,\n      \"unit\": \"USDC\",\n      \"observedAtMs\": 1797422400000,\n      \"status\": \"observed\",\n      \"kind\": \"observed\",\n      \"definition\": \"demandUsdc − filledUsdc for the current cycle. Null when either input is missing.\"\n    },\n    \"cyclesWithDeployedCapital\": {\n      \"id\": \"cyclesWithDeployedCapital\",\n      \"value\": 0,\n      \"unit\": \"count\",\n      \"observedAtMs\": 1797422400000,\n      \"status\": \"observed\",\n      \"kind\": \"observed\",\n      \"definition\": \"Settled cycles whose filledUsdc is at least 5000 USDC.\"\n    },\n    \"usdcPegDeviationBps\": {\n      \"id\": \"usdcPegDeviationBps\",\n      \"value\": -1.9,\n      \"unit\": \"bps\",\n      \"observedAtMs\": 1797422100000,\n      \"status\": \"observed\",\n      \"kind\": \"observed\",\n      \"definition\": \"(USDC price − 1) × 10,000. Null when the peg price is missing.\"\n    }\n  }\n}"
      }
    ],
    "isError": false,
    "structuredContent": {
      "ok": true,
      "cycles": [
        {
          "date": "2026-12-15",
          "filledUsdc": 0,
          "demandUsdc": 2000,
          "accountingIntervalHours": 24.58,
          "durationDefinition": "committedAtMs_to_settledAtMs",
          "capitalDeployed": false,
          "hours": 24.58,
          "onTime": null
        }
      ],
      "live": {
        "startedAt": 1797404400000,
        "elapsedHours": 5,
        "dueAt": 1797490800000
      },
      "risk": null,
      "level": "unassessed",
      "drivers": [],
      "buffer": {
        "amount": 250000
      },
      "assessment": {
        "status": "unassessed",
        "empirical": false,
        "model": null,
        "asOfMs": 1797422400000,
        "sources": {
          "live": "clock",
          "cycles": "accounting",
          "risk": "unavailable",
          "drivers": "unavailable",
          "buffer": "config"
        },
        "historyStatus": "insufficient",
        "note": "risk, level and drivers are unassessed. No calibrated delivery-risk model is published. cycles are vault accounting records: accountingIntervalHours is committedAtMs to settledAtMs, not capital-return time. Read indicators for observed operational data."
      },
      "indicators": {
        "vaultUtilisationPct": {
          "id": "vaultUtilisationPct",
          "value": null,
          "unit": "percent",
          "observedAtMs": 1797422100000,
          "status": "unavailable",
          "kind": "unavailable",
          "definition": "usedUsdc / suppliedUsdc × 100. Unavailable when supplied vault USDC is zero or missing."
        },
        "remainingDemandUsdc": {
          "id": "remainingDemandUsdc",
          "value": 2000,
          "unit": "USDC",
          "observedAtMs": 1797422400000,
          "status": "observed",
          "kind": "observed",
          "definition": "demandUsdc − filledUsdc for the current cycle. Null when either input is missing."
        },
        "cyclesWithDeployedCapital": {
          "id": "cyclesWithDeployedCapital",
          "value": 0,
          "unit": "count",
          "observedAtMs": 1797422400000,
          "status": "observed",
          "kind": "observed",
          "definition": "Settled cycles whose filledUsdc is at least 5000 USDC."
        },
        "usdcPegDeviationBps": {
          "id": "usdcPegDeviationBps",
          "value": -1.9,
          "unit": "bps",
          "observedAtMs": 1797422100000,
          "status": "observed",
          "kind": "observed",
          "definition": "(USDC price − 1) × 10,000. Null when the peg price is missing."
        }
      }
    },
    "_meta": {
      "httpStatus": 200,
      "scopes": [
        "corridor.read",
        "vault.allocate"
      ]
    }
  }
}
```
## get_opportunity

Live cycle opportunity feed.

- **Scope:** `vault.allocate`
- **REST equivalent:** `GET /api/vault/rest/v1/opportunity`

#### Input

```json
{
  "type": "object",
  "properties": {}
}
```

#### Example MCP call

```bash
export PAGA_API_KEY='paga_…'

curl -sS -X POST https://www.mozpaga.xyz/api/paga/mcp \
  -H "authorization: Bearer $PAGA_API_KEY" \
  -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"get_opportunity","arguments":{}}}'
```

#### Example MCP result

The JSON-RPC `result.structuredContent` is the same object REST returns. `content[0].text` is that object stringified. Synthetic values.

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "content": [
      {
        "type": "text",
        "text": "{\n  \"ok\": true,\n  \"opportunity\": {\n    \"atMs\": 1797422400000,\n    \"cycleDay\": \"2026-12-16\",\n    \"corridor\": \"MZN_ZAR\",\n    \"cycleReturnPct\": 1,\n    \"lockHours\": 18,\n    \"cutoff\": \"15:00 SAST\",\n    \"returnAt\": \"09:00 SAST next day\",\n    \"demandUsdc\": 2000,\n    \"openOfferUsdc\": 500,\n    \"filledUsdc\": 1500,\n    \"utilizationPct\": 75,\n    \"status\": \"open\",\n    \"expectedMarginUsdc\": null,\n    \"realizedMarginUsdc\": null,\n    \"shortfallZar\": 36200,\n    \"usdZar\": 18.1\n  },\n  \"opportunities\": [\n    {\n      \"atMs\": 1797422400000,\n      \"cycleDay\": \"2026-12-16\",\n      \"corridor\": \"MZN_ZAR\",\n      \"cycleReturnPct\": 1,\n      \"lockHours\": 18,\n      \"cutoff\": \"15:00 SAST\",\n      \"returnAt\": \"09:00 SAST next day\",\n      \"demandUsdc\": 2000,\n      \"openOfferUsdc\": 500,\n      \"filledUsdc\": 1500,\n      \"utilizationPct\": 75,\n      \"status\": \"open\",\n      \"expectedMarginUsdc\": null,\n      \"realizedMarginUsdc\": null,\n      \"shortfallZar\": 36200,\n      \"usdZar\": 18.1\n    }\n  ],\n  \"history\": [],\n  \"mandate\": {\n    \"maxAllocationUsdc\": 5000,\n    \"corridors\": [\n      \"MZN_ZAR\"\n    ],\n    \"minReturnPct\": 2.5,\n    \"maxCommitmentHours\": 48,\n    \"redeemToWallet\": \"AGENT_SOLANA_ADDRESS\"\n  },\n  \"note\": \"Offer idle USDC with tool supply (amountUsdc). Fills are mandate-eligible then FIFO. Rates are variable — not a fixed APY.\"\n}"
      }
    ],
    "isError": false,
    "structuredContent": {
      "ok": true,
      "opportunity": {
        "atMs": 1797422400000,
        "cycleDay": "2026-12-16",
        "corridor": "MZN_ZAR",
        "cycleReturnPct": 1,
        "lockHours": 18,
        "cutoff": "15:00 SAST",
        "returnAt": "09:00 SAST next day",
        "demandUsdc": 2000,
        "openOfferUsdc": 500,
        "filledUsdc": 1500,
        "utilizationPct": 75,
        "status": "open",
        "expectedMarginUsdc": null,
        "realizedMarginUsdc": null,
        "shortfallZar": 36200,
        "usdZar": 18.1
      },
      "opportunities": [
        {
          "atMs": 1797422400000,
          "cycleDay": "2026-12-16",
          "corridor": "MZN_ZAR",
          "cycleReturnPct": 1,
          "lockHours": 18,
          "cutoff": "15:00 SAST",
          "returnAt": "09:00 SAST next day",
          "demandUsdc": 2000,
          "openOfferUsdc": 500,
          "filledUsdc": 1500,
          "utilizationPct": 75,
          "status": "open",
          "expectedMarginUsdc": null,
          "realizedMarginUsdc": null,
          "shortfallZar": 36200,
          "usdZar": 18.1
        }
      ],
      "history": [],
      "mandate": {
        "maxAllocationUsdc": 5000,
        "corridors": [
          "MZN_ZAR"
        ],
        "minReturnPct": 2.5,
        "maxCommitmentHours": 48,
        "redeemToWallet": "AGENT_SOLANA_ADDRESS"
      },
      "note": "Offer idle USDC with tool supply (amountUsdc). Fills are mandate-eligible then FIFO. Rates are variable — not a fixed APY."
    },
    "_meta": {
      "httpStatus": 200,
      "scopes": [
        "corridor.read",
        "vault.allocate"
      ]
    }
  }
}
```
## register_agent_wallet

Register agent Solana wallet (SIWS). Upgrades pairing into vault.allocate.

- **Scope:** `corridor.read`
- **REST equivalent:** `POST /api/vault/rest/v1/wallet/register`

#### Input

```json
{
  "type": "object",
  "properties": {
    "address": {
      "type": "string",
      "description": "Solana wallet address."
    },
    "message": {
      "type": "string",
      "description": "Message the wallet must sign."
    },
    "signature": {
      "type": "string",
      "description": "Wallet signature of message."
    }
  }
}
```

#### Example MCP call

```bash
export PAGA_API_KEY='paga_…'

curl -sS -X POST https://www.mozpaga.xyz/api/paga/mcp \
  -H "authorization: Bearer $PAGA_API_KEY" \
  -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"register_agent_wallet","arguments":{"address":"AGENT_SOLANA_ADDRESS"}}}'
```

#### Example MCP result

The JSON-RPC `result.structuredContent` is the same object REST returns. `content[0].text` is that object stringified. Synthetic values.

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "content": [
      {
        "type": "text",
        "text": "{\n  \"ok\": true,\n  \"agentWallet\": \"AGENT_SOLANA_ADDRESS\",\n  \"scopes\": [\n    \"corridor.read\"\n  ],\n  \"agent\": {\n    \"status\": \"active\",\n    \"name\": \"Cursor\",\n    \"agentWallet\": \"AGENT_SOLANA_ADDRESS\"\n  }\n}"
      }
    ],
    "isError": false,
    "structuredContent": {
      "ok": true,
      "agentWallet": "AGENT_SOLANA_ADDRESS",
      "scopes": [
        "corridor.read"
      ],
      "agent": {
        "status": "active",
        "name": "Cursor",
        "agentWallet": "AGENT_SOLANA_ADDRESS"
      }
    },
    "_meta": {
      "httpStatus": 200,
      "scopes": [
        "corridor.read"
      ]
    }
  }
}
```

#### Owner signature required

HTTP 200, MCP `isError: false`, handler body `needsSiws: true`. This is not an authentication failure.

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "content": [
      {
        "type": "text",
        "text": "{\n  \"ok\": false,\n  \"needsSiws\": true,\n  \"challenge\": {\n    \"domain\": \"www.mozpaga.xyz\",\n    \"address\": \"AGENT_SOLANA_ADDRESS\",\n    \"statement\": \"Register AGENT_SOLANA_ADDRESS as my PAGA capital-provider agent wallet.\",\n    \"uri\": \"https://www.mozpaga.xyz\",\n    \"version\": \"1\",\n    \"chainId\": \"mainnet\",\n    \"nonce\": \"example-nonce\",\n    \"issuedAt\": \"2026-12-16T12:00:00.000Z\",\n    \"expirationTime\": \"2026-12-16T12:10:00.000Z\",\n    \"message\": \"SIWS_MESSAGE_FROM_CHALLENGE\",\n    \"expiresAtMs\": 1797423000000\n  },\n  \"openInApp\": \"Open PAGA Earn and tap Sign with Phantom.\",\n  \"note\": \"The owner signs this challenge in the PAGA app with Phantom. PAGA does not hold agent private keys.\"\n}"
      }
    ],
    "isError": false,
    "structuredContent": {
      "ok": false,
      "needsSiws": true,
      "challenge": {
        "domain": "www.mozpaga.xyz",
        "address": "AGENT_SOLANA_ADDRESS",
        "statement": "Register AGENT_SOLANA_ADDRESS as my PAGA capital-provider agent wallet.",
        "uri": "https://www.mozpaga.xyz",
        "version": "1",
        "chainId": "mainnet",
        "nonce": "example-nonce",
        "issuedAt": "2026-12-16T12:00:00.000Z",
        "expirationTime": "2026-12-16T12:10:00.000Z",
        "message": "SIWS_MESSAGE_FROM_CHALLENGE",
        "expiresAtMs": 1797423000000
      },
      "openInApp": "Open PAGA Earn and tap Sign with Phantom.",
      "note": "The owner signs this challenge in the PAGA app with Phantom. PAGA does not hold agent private keys."
    },
    "_meta": {
      "httpStatus": 200,
      "scopes": [
        "corridor.read"
      ]
    }
  }
}
```
## deposit_instructions

Treasury + Solana Pay URL for funding.

- **Scope:** `vault.allocate`
- **REST equivalent:** `POST /api/vault/rest/v1/deposit-instructions`

#### Input

```json
{
  "type": "object",
  "properties": {
    "amountUsdc": {
      "type": "number",
      "description": "USDC amount. Unit: USDC."
    }
  }
}
```

#### Example MCP call

```bash
export PAGA_API_KEY='paga_…'

curl -sS -X POST https://www.mozpaga.xyz/api/paga/mcp \
  -H "authorization: Bearer $PAGA_API_KEY" \
  -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"deposit_instructions","arguments":{"amountUsdc":100}}}'
```

#### Example MCP result

The JSON-RPC `result.structuredContent` is the same object REST returns. `content[0].text` is that object stringified. Synthetic values.

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "content": [
      {
        "type": "text",
        "text": "{\n  \"ok\": true,\n  \"supplyId\": \"supply_example\",\n  \"reference\": \"SOLANA_PAY_REFERENCE\",\n  \"treasury\": \"TREASURY_FROM_GET_TERMS\",\n  \"mint\": \"EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v\",\n  \"amountUsdc\": 100,\n  \"solanaPayUrl\": \"solana:TREASURY_FROM_GET_TERMS?spl-token=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v&reference=SOLANA_PAY_REFERENCE&label=PAGA&message=Supply+USDC+to+PAGA&amount=100\",\n  \"note\": \"Tell the human this treasury address and solanaPayUrl. They pay USDC from the agent wallet in Phantom. Sender becomes redeemToWallet. PAGA never holds keys.\"\n}"
      }
    ],
    "isError": false,
    "structuredContent": {
      "ok": true,
      "supplyId": "supply_example",
      "reference": "SOLANA_PAY_REFERENCE",
      "treasury": "TREASURY_FROM_GET_TERMS",
      "mint": "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
      "amountUsdc": 100,
      "solanaPayUrl": "solana:TREASURY_FROM_GET_TERMS?spl-token=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v&reference=SOLANA_PAY_REFERENCE&label=PAGA&message=Supply+USDC+to+PAGA&amount=100",
      "note": "Tell the human this treasury address and solanaPayUrl. They pay USDC from the agent wallet in Phantom. Sender becomes redeemToWallet. PAGA never holds keys."
    },
    "_meta": {
      "httpStatus": 200,
      "scopes": [
        "corridor.read",
        "vault.allocate"
      ]
    }
  }
}
```
## commit_to_cycle

Commit idle residual into the cycle (SIWS may be required).

- **Scope:** `vault.allocate`
- **REST equivalent:** `POST /api/vault/rest/v1/commit`

#### Input

```json
{
  "type": "object",
  "properties": {
    "amountUsdc": {
      "type": "number",
      "exclusiveMinimum": 0,
      "description": "USDC amount. Unit: USDC."
    },
    "idempotencyKey": {
      "type": "string",
      "description": "Key that makes this write safe to retry. The same key returns the same result."
    }
  }
}
```

#### Example MCP call

```bash
export PAGA_API_KEY='paga_…'

curl -sS -X POST https://www.mozpaga.xyz/api/paga/mcp \
  -H "authorization: Bearer $PAGA_API_KEY" \
  -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"commit_to_cycle","arguments":{"amountUsdc":100,"idempotencyKey":"example-1"}}}'
```

#### Example MCP result

The JSON-RPC `result.structuredContent` is the same object REST returns. `content[0].text` is that object stringified. Synthetic values.

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "content": [
      {
        "type": "text",
        "text": "{\n  \"ok\": true,\n  \"action\": \"offer\",\n  \"offerId\": \"offer_example\",\n  \"amountUsdc\": 100,\n  \"mandate\": {\n    \"maxAllocationUsdc\": 5000,\n    \"corridors\": [\n      \"MZN_ZAR\"\n    ],\n    \"minReturnPct\": 2.5,\n    \"maxCommitmentHours\": 48,\n    \"redeemToWallet\": \"AGENT_SOLANA_ADDRESS\"\n  }\n}"
      }
    ],
    "isError": false,
    "structuredContent": {
      "ok": true,
      "action": "offer",
      "offerId": "offer_example",
      "amountUsdc": 100,
      "mandate": {
        "maxAllocationUsdc": 5000,
        "corridors": [
          "MZN_ZAR"
        ],
        "minReturnPct": 2.5,
        "maxCommitmentHours": 48,
        "redeemToWallet": "AGENT_SOLANA_ADDRESS"
      }
    },
    "_meta": {
      "httpStatus": 200,
      "scopes": [
        "corridor.read",
        "vault.allocate"
      ]
    }
  }
}
```

#### Owner signature required

HTTP 200, MCP `isError: false`, handler body `needsSiws: true`. This is not an authentication failure.

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "content": [
      {
        "type": "text",
        "text": "{\n  \"ok\": false,\n  \"needsSiws\": true,\n  \"challenge\": {\n    \"domain\": \"www.mozpaga.xyz\",\n    \"address\": \"AGENT_SOLANA_ADDRESS\",\n    \"statement\": \"Register AGENT_SOLANA_ADDRESS as my PAGA capital-provider agent wallet.\",\n    \"uri\": \"https://www.mozpaga.xyz\",\n    \"version\": \"1\",\n    \"chainId\": \"mainnet\",\n    \"nonce\": \"example-nonce\",\n    \"issuedAt\": \"2026-12-16T12:00:00.000Z\",\n    \"expirationTime\": \"2026-12-16T12:10:00.000Z\",\n    \"message\": \"SIWS_MESSAGE_FROM_CHALLENGE\",\n    \"expiresAtMs\": 1797423000000\n  },\n  \"openInApp\": \"Open PAGA Earn and tap Sign with Phantom.\",\n  \"note\": \"The owner signs this challenge in the PAGA app with Phantom. PAGA does not hold agent private keys.\"\n}"
      }
    ],
    "isError": false,
    "structuredContent": {
      "ok": false,
      "needsSiws": true,
      "challenge": {
        "domain": "www.mozpaga.xyz",
        "address": "AGENT_SOLANA_ADDRESS",
        "statement": "Register AGENT_SOLANA_ADDRESS as my PAGA capital-provider agent wallet.",
        "uri": "https://www.mozpaga.xyz",
        "version": "1",
        "chainId": "mainnet",
        "nonce": "example-nonce",
        "issuedAt": "2026-12-16T12:00:00.000Z",
        "expirationTime": "2026-12-16T12:10:00.000Z",
        "message": "SIWS_MESSAGE_FROM_CHALLENGE",
        "expiresAtMs": 1797423000000
      },
      "openInApp": "Open PAGA Earn and tap Sign with Phantom.",
      "note": "The owner signs this challenge in the PAGA app with Phantom. PAGA does not hold agent private keys."
    },
    "_meta": {
      "httpStatus": 200,
      "scopes": [
        "corridor.read",
        "vault.allocate"
      ]
    }
  }
}
```
## request_withdrawal

Withdraw idle/offered USDC to the agent wallet (SIWS).

- **Scope:** `vault.allocate`
- **REST equivalent:** `POST /api/vault/rest/v1/withdrawals`

#### Input

```json
{
  "type": "object",
  "properties": {
    "amountUsdc": {
      "type": "number",
      "description": "USDC amount. Unit: USDC."
    },
    "idempotencyKey": {
      "type": "string",
      "description": "Key that makes this write safe to retry. The same key returns the same result."
    }
  }
}
```

#### Example MCP call

```bash
export PAGA_API_KEY='paga_…'

curl -sS -X POST https://www.mozpaga.xyz/api/paga/mcp \
  -H "authorization: Bearer $PAGA_API_KEY" \
  -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"request_withdrawal","arguments":{"amountUsdc":100,"idempotencyKey":"example-1"}}}'
```

#### Example MCP result

The JSON-RPC `result.structuredContent` is the same object REST returns. `content[0].text` is that object stringified. Synthetic values.

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "content": [
      {
        "type": "text",
        "text": "{\n  \"ok\": true,\n  \"action\": \"request_withdrawal\",\n  \"withdrawalId\": \"wd_example\",\n  \"amountUsdc\": 50,\n  \"status\": \"scheduled\",\n  \"expectedByMs\": 1797508800000,\n  \"toWallet\": \"AGENT_SOLANA_ADDRESS\",\n  \"expectedByLabel\": \"Thu 14:00\",\n  \"mandate\": {\n    \"maxAllocationUsdc\": 5000,\n    \"corridors\": [\n      \"MZN_ZAR\"\n    ],\n    \"minReturnPct\": 2.5,\n    \"maxCommitmentHours\": 48,\n    \"redeemToWallet\": \"AGENT_SOLANA_ADDRESS\"\n  }\n}"
      }
    ],
    "isError": false,
    "structuredContent": {
      "ok": true,
      "action": "request_withdrawal",
      "withdrawalId": "wd_example",
      "amountUsdc": 50,
      "status": "scheduled",
      "expectedByMs": 1797508800000,
      "toWallet": "AGENT_SOLANA_ADDRESS",
      "expectedByLabel": "Thu 14:00",
      "mandate": {
        "maxAllocationUsdc": 5000,
        "corridors": [
          "MZN_ZAR"
        ],
        "minReturnPct": 2.5,
        "maxCommitmentHours": 48,
        "redeemToWallet": "AGENT_SOLANA_ADDRESS"
      }
    },
    "_meta": {
      "httpStatus": 200,
      "scopes": [
        "corridor.read",
        "vault.allocate"
      ]
    }
  }
}
```

#### Owner signature required

HTTP 200, MCP `isError: false`, handler body `needsSiws: true`. This is not an authentication failure.

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "content": [
      {
        "type": "text",
        "text": "{\n  \"ok\": false,\n  \"needsSiws\": true,\n  \"challenge\": {\n    \"domain\": \"www.mozpaga.xyz\",\n    \"address\": \"AGENT_SOLANA_ADDRESS\",\n    \"statement\": \"Register AGENT_SOLANA_ADDRESS as my PAGA capital-provider agent wallet.\",\n    \"uri\": \"https://www.mozpaga.xyz\",\n    \"version\": \"1\",\n    \"chainId\": \"mainnet\",\n    \"nonce\": \"example-nonce\",\n    \"issuedAt\": \"2026-12-16T12:00:00.000Z\",\n    \"expirationTime\": \"2026-12-16T12:10:00.000Z\",\n    \"message\": \"SIWS_MESSAGE_FROM_CHALLENGE\",\n    \"expiresAtMs\": 1797423000000\n  },\n  \"openInApp\": \"Open PAGA Earn and tap Sign with Phantom.\",\n  \"note\": \"The owner signs this challenge in the PAGA app with Phantom. PAGA does not hold agent private keys.\"\n}"
      }
    ],
    "isError": false,
    "structuredContent": {
      "ok": false,
      "needsSiws": true,
      "challenge": {
        "domain": "www.mozpaga.xyz",
        "address": "AGENT_SOLANA_ADDRESS",
        "statement": "Register AGENT_SOLANA_ADDRESS as my PAGA capital-provider agent wallet.",
        "uri": "https://www.mozpaga.xyz",
        "version": "1",
        "chainId": "mainnet",
        "nonce": "example-nonce",
        "issuedAt": "2026-12-16T12:00:00.000Z",
        "expirationTime": "2026-12-16T12:10:00.000Z",
        "message": "SIWS_MESSAGE_FROM_CHALLENGE",
        "expiresAtMs": 1797423000000
      },
      "openInApp": "Open PAGA Earn and tap Sign with Phantom.",
      "note": "The owner signs this challenge in the PAGA app with Phantom. PAGA does not hold agent private keys."
    },
    "_meta": {
      "httpStatus": 200,
      "scopes": [
        "corridor.read",
        "vault.allocate"
      ]
    }
  }
}
```
## cancel_offer

Cancel an open offer / commitment.

- **Scope:** `vault.allocate`
- **REST equivalent:** `POST /api/vault/rest/v1/cancel-offer`

#### Input

```json
{
  "type": "object",
  "properties": {
    "amountUsdc": {
      "type": "number",
      "description": "USDC amount. Unit: USDC."
    },
    "idempotencyKey": {
      "type": "string",
      "description": "Key that makes this write safe to retry. The same key returns the same result."
    }
  }
}
```

#### Example MCP call

```bash
export PAGA_API_KEY='paga_…'

curl -sS -X POST https://www.mozpaga.xyz/api/paga/mcp \
  -H "authorization: Bearer $PAGA_API_KEY" \
  -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"cancel_offer","arguments":{"amountUsdc":100,"idempotencyKey":"example-1"}}}'
```

#### Example MCP result

The JSON-RPC `result.structuredContent` is the same object REST returns. `content[0].text` is that object stringified. Synthetic values.

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "content": [
      {
        "type": "text",
        "text": "{\n  \"ok\": true,\n  \"action\": \"cancel_offer\",\n  \"cancelledUsdc\": 100,\n  \"offerIds\": [\n    \"offer_example\"\n  ],\n  \"mandate\": {\n    \"maxAllocationUsdc\": 5000,\n    \"corridors\": [\n      \"MZN_ZAR\"\n    ],\n    \"minReturnPct\": 2.5,\n    \"maxCommitmentHours\": 48,\n    \"redeemToWallet\": \"AGENT_SOLANA_ADDRESS\"\n  }\n}"
      }
    ],
    "isError": false,
    "structuredContent": {
      "ok": true,
      "action": "cancel_offer",
      "cancelledUsdc": 100,
      "offerIds": [
        "offer_example"
      ],
      "mandate": {
        "maxAllocationUsdc": 5000,
        "corridors": [
          "MZN_ZAR"
        ],
        "minReturnPct": 2.5,
        "maxCommitmentHours": 48,
        "redeemToWallet": "AGENT_SOLANA_ADDRESS"
      }
    },
    "_meta": {
      "httpStatus": 200,
      "scopes": [
        "corridor.read",
        "vault.allocate"
      ]
    }
  }
}
```

#### Owner signature required

HTTP 200, MCP `isError: false`, handler body `needsSiws: true`. This is not an authentication failure.

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "content": [
      {
        "type": "text",
        "text": "{\n  \"ok\": false,\n  \"needsSiws\": true,\n  \"challenge\": {\n    \"domain\": \"www.mozpaga.xyz\",\n    \"address\": \"AGENT_SOLANA_ADDRESS\",\n    \"statement\": \"Register AGENT_SOLANA_ADDRESS as my PAGA capital-provider agent wallet.\",\n    \"uri\": \"https://www.mozpaga.xyz\",\n    \"version\": \"1\",\n    \"chainId\": \"mainnet\",\n    \"nonce\": \"example-nonce\",\n    \"issuedAt\": \"2026-12-16T12:00:00.000Z\",\n    \"expirationTime\": \"2026-12-16T12:10:00.000Z\",\n    \"message\": \"SIWS_MESSAGE_FROM_CHALLENGE\",\n    \"expiresAtMs\": 1797423000000\n  },\n  \"openInApp\": \"Open PAGA Earn and tap Sign with Phantom.\",\n  \"note\": \"The owner signs this challenge in the PAGA app with Phantom. PAGA does not hold agent private keys.\"\n}"
      }
    ],
    "isError": false,
    "structuredContent": {
      "ok": false,
      "needsSiws": true,
      "challenge": {
        "domain": "www.mozpaga.xyz",
        "address": "AGENT_SOLANA_ADDRESS",
        "statement": "Register AGENT_SOLANA_ADDRESS as my PAGA capital-provider agent wallet.",
        "uri": "https://www.mozpaga.xyz",
        "version": "1",
        "chainId": "mainnet",
        "nonce": "example-nonce",
        "issuedAt": "2026-12-16T12:00:00.000Z",
        "expirationTime": "2026-12-16T12:10:00.000Z",
        "message": "SIWS_MESSAGE_FROM_CHALLENGE",
        "expiresAtMs": 1797423000000
      },
      "openInApp": "Open PAGA Earn and tap Sign with Phantom.",
      "note": "The owner signs this challenge in the PAGA app with Phantom. PAGA does not hold agent private keys."
    },
    "_meta": {
      "httpStatus": 200,
      "scopes": [
        "corridor.read",
        "vault.allocate"
      ]
    }
  }
}
```

## Cycle statement verification

The current MCP catalog does not include a tool that returns a cycle-statement verification result. Independent verification is a Solana check, not a PAGA API field. Use the public demonstration at `https://www.mozpaga.xyz/proofs/cycle?demo=true` and the standalone verifier. Authenticated tools for downloading a provider’s own statement are forthcoming. See [Cycle statement verification](../concepts/cycle-statement-verification.md).

## Not in the unified MCP catalog

Vault REST also serves `get_data_catalog`, `get_float_series` and `get_market_risk`. Those tools are not listed by `POST /api/paga/mcp`. Use [Vault REST](../rest/vault.md) for them.

## Explicitly unavailable

- `split_payout` and any customer payout execution
- `claim_rewards`
