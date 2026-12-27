# Desk REST

Base: `https://www.mozpaga.xyz/api/desk`  
OpenAPI: `https://www.mozpaga.xyz/api/desk/openapi`

All desk tools are **POST**. Prefer `Authorization: Bearer`. ChatGPT Actions may pass `api_key` in the JSON body.

| Method | Path | Scope | Notes |
|---|---|---|---|
| POST | `/pair` | none | Pair with a pairing code and receive an api_key |
| POST | `/get_rates` | corridor.read | Live sell rate, payout rules, pay-in accounts and conversion helpers |
| POST | `/get_payments` | corridor.read | Operator reference, balances, payout journeys and recent activity |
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

| Field | Type | Required |
|---|---|---|
| `code` | string | required |
| `name` | string | optional |

#### Example request

```bash
export PAGA_API_KEY='paga_…'

curl -sS -X POST https://www.mozpaga.xyz/api/desk/pair \
  -H 'content-type: application/json' \
  -d '{"code":"ABCD-EFGH","name":"Cursor"}'
```

#### Example response

```json
{
  "ok": true,
  "api_key": "paga_…",
  "scopes": [
    "corridor.read"
  ],
  "mcp_server": "https://www.mozpaga.xyz/api/paga/mcp"
}
```

#### Errors

| Status | Meaning |
|---|---|
| 400 | Validation failed |

## POST /get_rates

Live sell rate, payout rules, pay-in accounts and conversion helpers

- **Method and URL:** `POST https://www.mozpaga.xyz/api/desk/get_rates`
- **Scope:** `corridor.read`
- **Authentication:** Bearer `api_key`

#### Request

| Field | Type | Required |
|---|---|---|
| `api_key` | string | optional |

#### Example request

```bash
export PAGA_API_KEY='paga_…'

curl -sS -X POST https://www.mozpaga.xyz/api/desk/get_rates \
  -H "authorization: Bearer $PAGA_API_KEY" \
  -H 'content-type: application/json' \
  -d '{}'
```

#### Example response

| Field | Type |
|---|---|
| `ok` | boolean |
| `corridor` | string |
| `sellRateMZNperZAR` | number |
| `sellRateDisplay` | string |
| `payoutRules` | object |
| `payByBanks` | string |
| `payInAccounts` | array |
| `convert` | object |
| `howToAnswerLanding` | string |
| `note` | string |

#### Errors

| Status | Meaning |
|---|---|
| 400 | Validation failed |
| 401 | Missing, invalid or revoked api_key |
| 403 | Mandate does not allow this tool |

## POST /get_payments

Operator reference, balances, payout journeys and recent activity

- **Method and URL:** `POST https://www.mozpaga.xyz/api/desk/get_payments`
- **Scope:** `corridor.read`
- **Authentication:** Bearer `api_key`

#### Request

| Field | Type | Required |
|---|---|---|
| `api_key` | string | optional |

#### Example request

```bash
export PAGA_API_KEY='paga_…'

curl -sS -X POST https://www.mozpaga.xyz/api/desk/get_payments \
  -H "authorization: Bearer $PAGA_API_KEY" \
  -H 'content-type: application/json' \
  -d '{}'
```

#### Example response

| Field | Type |
|---|---|
| `ok` | boolean |
| `paymentReference` | string |
| `fundAccountNumber` | string |
| `fundBankShort` | string |
| `payInAccounts` | array |
| `yourWallet` | object |
| `payoutRules` | object |
| `payoutBudget` | object |
| `journeys` | array |
| `thisPayment` | object |
| `lastPayIn` | object |
| `lastPayout` | object |
| `payments` | array |
| `howToAnswerLanding` | string |
| `note` | string |

#### Errors

| Status | Meaning |
|---|---|
| 400 | Validation failed |
| 401 | Missing, invalid or revoked api_key |
| 403 | Mandate does not allow this tool |

## POST /get_linked_banks

Verified payout bank accounts, masked

- **Method and URL:** `POST https://www.mozpaga.xyz/api/desk/get_linked_banks`
- **Scope:** `corridor.read`
- **Authentication:** Bearer `api_key`

#### Request

| Field | Type | Required |
|---|---|---|
| `api_key` | string | optional |

#### Example request

```bash
export PAGA_API_KEY='paga_…'

curl -sS -X POST https://www.mozpaga.xyz/api/desk/get_linked_banks \
  -H "authorization: Bearer $PAGA_API_KEY" \
  -H 'content-type: application/json' \
  -d '{}'
```

#### Example response

| Field | Type |
|---|---|
| `ok` | boolean |
| `banks` | array |

#### Errors

| Status | Meaning |
|---|---|
| 400 | Validation failed |
| 401 | Missing, invalid or revoked api_key |
| 403 | Mandate does not allow this tool |

## POST /get_mandate

Scopes and desk or vault mandates for this pairing

- **Method and URL:** `POST https://www.mozpaga.xyz/api/desk/get_mandate`
- **Scope:** `corridor.read`
- **Authentication:** Bearer `api_key`

#### Request

| Field | Type | Required |
|---|---|---|
| `api_key` | string | optional |

#### Example request

```bash
export PAGA_API_KEY='paga_…'

curl -sS -X POST https://www.mozpaga.xyz/api/desk/get_mandate \
  -H "authorization: Bearer $PAGA_API_KEY" \
  -H 'content-type: application/json' \
  -d '{}'
```

#### Example response

| Field | Type |
|---|---|
| `ok` | boolean |
| `mandate` | object |
| `desk_mandate` | object |
| `vault_mandate` | object |
| `scopes` | array |
| `status` | string |
| `name` | string |
| `authMode` | string |
| `mcp_server` | string |
| `note` | string |

#### Errors

| Status | Meaning |
|---|---|
| 400 | Validation failed |
| 401 | Missing, invalid or revoked api_key |
| 403 | Mandate does not allow this tool |

## POST /split_payout

Split a ZAR payout across verified linked banks

- **Method and URL:** `POST https://www.mozpaga.xyz/api/desk/split_payout`
- **Scope:** `unavailable`
- **Authentication:** Bearer `api_key`
- **Availability:** unavailable to agent keys

Unavailable to agent keys. Agent mandates keep canSplitPayouts off. Calls return 403.

#### Request

| Field | Type | Required |
|---|---|---|
| `api_key` | string | optional |
| `legs` | array | required |

#### Example request

```bash
export PAGA_API_KEY='paga_…'

curl -sS -X POST https://www.mozpaga.xyz/api/desk/split_payout \
  -H "authorization: Bearer $PAGA_API_KEY" \
  -H 'content-type: application/json' \
  -d '{"legs":[{"amountZar":1000,"linkedBankId":"LINKED_BANK_ID"}]}'
```

#### Example response

```json
{
  "error": "Mandate does not allow split payouts"
}
```

#### Errors

| Status | Meaning |
|---|---|
| 401 | Missing, invalid or revoked api_key |
| 403 | Mandate does not allow split payouts |

