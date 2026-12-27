# Vault REST

Base: `https://www.mozpaga.xyz/api/vault/rest/v1`  
OpenAPI: `https://www.mozpaga.xyz/api/vault/rest/v1/openapi.json`

Allocate routes require `vault.allocate`. Use `Idempotency-Key` on POST writes.

| Method | Path | Scope | Notes |
|---|---|---|---|
| POST | `/pair` | none | Pair with code |
| GET | `/mandate` | vault.allocate | Mandate |
| GET | `/capacity` | vault.allocate | Capacity |
| GET | `/position` | vault.allocate | Position |
| GET | `/terms` | vault.allocate | Terms |
| GET | `/risk` | vault.allocate | Risk disclosure |
| GET | `/cycles` | vault.allocate | Cycle history |
| GET | `/cycle-risk` | vault.allocate | Cycle risk |
| GET | `/opportunity` | vault.allocate | Opportunity feed |
| GET | `/catalog` | vault.allocate | Data catalog |
| GET | `/float` | vault.allocate | Float series |
| GET | `/market-risk` | vault.allocate | Market risk |
| POST | `/wallet/register` | corridor.read | Register agent wallet (SIWS) |
| POST | `/deposit-instructions` | vault.allocate | Deposit instructions |
| POST | `/commit` | vault.allocate | Commit to cycle |
| POST | `/cancel-offer` | vault.allocate | Cancel offer |
| GET | `/withdrawals` | vault.allocate | List withdrawals |
| POST | `/withdrawals` | vault.allocate | Request withdrawal |
| GET | `/withdrawals/{id}` | vault.allocate | Get withdrawal by id |


## POST /pair

Pair with code

- **Method and URL:** `POST https://www.mozpaga.xyz/api/vault/rest/v1/pair`
- **Scope:** `none`
- **Authentication:** none

#### Request

| Field | Type | Required |
|---|---|---|
| `code` | string | required |
| `name` | string | optional |

#### Example request

```bash
export PAGA_API_KEY='paga_…'

curl -sS -X POST https://www.mozpaga.xyz/api/vault/rest/v1/pair \
  -H 'content-type: application/json' \
  -d '{"code":"ABCD-EFGH","name":"Cursor"}'
```

#### Example response

```json
{
  "ok": true,
  "api_key": "paga_…",
  "agent_name": "Cursor",
  "scopes": [
    "corridor.read"
  ],
  "mcp_server": "https://www.mozpaga.xyz/api/paga/mcp",
  "note": "Store api_key. One key for corridor + vault (when scoped)."
}
```

## GET /mandate

Mandate

- **Method and URL:** `GET https://www.mozpaga.xyz/api/vault/rest/v1/mandate`
- **Scope:** `vault.allocate`
- **Authentication:** Bearer `api_key`

#### Example request

```bash
export PAGA_API_KEY='paga_…'

curl -sS https://www.mozpaga.xyz/api/vault/rest/v1/mandate \
  -H "authorization: Bearer $PAGA_API_KEY"
```

#### Example response

| Field | Type |
|---|---|
| `ok` | boolean |
| `job` | string |
| `mandate` | object |
| `status` | string |
| `name` | string |
| `agentWallet` | string |
| `treasury` | string |
| `mint` | string |
| `fundFirst` | string |
| `authMode` | string |
| `firstJobTools` | array |

#### Errors

| Status | Meaning |
|---|---|
| 401 | Missing, invalid or revoked api_key |
| 403 | Scope missing or mandate inactive |

## GET /capacity

Capacity

- **Method and URL:** `GET https://www.mozpaga.xyz/api/vault/rest/v1/capacity`
- **Scope:** `vault.allocate`
- **Authentication:** Bearer `api_key`

#### Example request

```bash
export PAGA_API_KEY='paga_…'

curl -sS https://www.mozpaga.xyz/api/vault/rest/v1/capacity \
  -H "authorization: Bearer $PAGA_API_KEY"
```

#### Example response

| Field | Type |
|---|---|
| `ok` | boolean |
| `current` | object |
| `next` | object |
| `mandate` | object |

#### Errors

| Status | Meaning |
|---|---|
| 401 | Missing, invalid or revoked api_key |
| 403 | Scope missing or mandate inactive |

## GET /position

Position

- **Method and URL:** `GET https://www.mozpaga.xyz/api/vault/rest/v1/position`
- **Scope:** `vault.allocate`
- **Authentication:** Bearer `api_key`

#### Example request

```bash
export PAGA_API_KEY='paga_…'

curl -sS https://www.mozpaga.xyz/api/vault/rest/v1/position \
  -H "authorization: Bearer $PAGA_API_KEY"
```

#### Example response

```json
{
  "ok": true,
  "position": {
    "availableUsdc": 0,
    "committedUsdc": 0,
    "inUseUsdc": 0,
    "pendingWithdrawalUsdc": 0,
    "pagPoints": 0
  }
}
```

#### Errors

| Status | Meaning |
|---|---|
| 401 | Missing, invalid or revoked api_key |
| 403 | Scope missing or mandate inactive |

## GET /terms

Terms

- **Method and URL:** `GET https://www.mozpaga.xyz/api/vault/rest/v1/terms`
- **Scope:** `vault.allocate`
- **Authentication:** Bearer `api_key`

#### Example request

```bash
export PAGA_API_KEY='paga_…'

curl -sS https://www.mozpaga.xyz/api/vault/rest/v1/terms \
  -H "authorization: Bearer $PAGA_API_KEY"
```

#### Example response

| Field | Type |
|---|---|
| `ok` | boolean |
| `corridor` | string |
| `deposit` | object |
| `caps` | object |
| `cycle` | object |
| `rewards` | object |
| `withdrawal` | object |
| `auth` | object |

#### Errors

| Status | Meaning |
|---|---|
| 401 | Missing, invalid or revoked api_key |
| 403 | Scope missing or mandate inactive |

## GET /risk

Risk disclosure

- **Method and URL:** `GET https://www.mozpaga.xyz/api/vault/rest/v1/risk`
- **Scope:** `vault.allocate`
- **Authentication:** Bearer `api_key`

#### Example request

```bash
export PAGA_API_KEY='paga_…'

curl -sS https://www.mozpaga.xyz/api/vault/rest/v1/risk \
  -H "authorization: Bearer $PAGA_API_KEY"
```

#### Example response

| Field | Type |
|---|---|
| `ok` | boolean |
| `disclosures` | array |

#### Errors

| Status | Meaning |
|---|---|
| 401 | Missing, invalid or revoked api_key |
| 403 | Scope missing or mandate inactive |

## GET /cycles

Cycle history

- **Method and URL:** `GET https://www.mozpaga.xyz/api/vault/rest/v1/cycles`
- **Scope:** `vault.allocate`
- **Authentication:** Bearer `api_key`

#### Parameters

| Name | In | Type | Required |
|---|---|---|---|
| `limit` | query | number | optional |

#### Example request

```bash
export PAGA_API_KEY='paga_…'

curl -sS https://www.mozpaga.xyz/api/vault/rest/v1/cycles \
  -H "authorization: Bearer $PAGA_API_KEY"
```

#### Example response

| Field | Type |
|---|---|
| `ok` | boolean |
| `cycles` | array |

#### Errors

| Status | Meaning |
|---|---|
| 401 | Missing, invalid or revoked api_key |
| 403 | Scope missing or mandate inactive |

## GET /cycle-risk

Cycle risk

- **Method and URL:** `GET https://www.mozpaga.xyz/api/vault/rest/v1/cycle-risk`
- **Scope:** `vault.allocate`
- **Authentication:** Bearer `api_key`

#### Example request

```bash
export PAGA_API_KEY='paga_…'

curl -sS https://www.mozpaga.xyz/api/vault/rest/v1/cycle-risk \
  -H "authorization: Bearer $PAGA_API_KEY"
```

#### Example response

| Field | Type |
|---|---|
| `ok` | boolean |
| `cycles` | array |
| `live` | object |
| `risk` | number |
| `level` | string |
| `drivers` | array |
| `buffer` | object |

#### Errors

| Status | Meaning |
|---|---|
| 401 | Missing, invalid or revoked api_key |
| 403 | Scope missing or mandate inactive |

## GET /opportunity

Opportunity feed

- **Method and URL:** `GET https://www.mozpaga.xyz/api/vault/rest/v1/opportunity`
- **Scope:** `vault.allocate`
- **Authentication:** Bearer `api_key`

#### Example request

```bash
export PAGA_API_KEY='paga_…'

curl -sS https://www.mozpaga.xyz/api/vault/rest/v1/opportunity \
  -H "authorization: Bearer $PAGA_API_KEY"
```

#### Example response

| Field | Type |
|---|---|
| `ok` | boolean |
| `opportunity` | object |
| `opportunities` | array |
| `history` | array |
| `mandate` | object |
| `note` | string |

#### Errors

| Status | Meaning |
|---|---|
| 401 | Missing, invalid or revoked api_key |
| 403 | Scope missing or mandate inactive |

## GET /catalog

Data catalog

- **Method and URL:** `GET https://www.mozpaga.xyz/api/vault/rest/v1/catalog`
- **Scope:** `vault.allocate`
- **Authentication:** Bearer `api_key`

#### Example request

```bash
export PAGA_API_KEY='paga_…'

curl -sS https://www.mozpaga.xyz/api/vault/rest/v1/catalog \
  -H "authorization: Bearer $PAGA_API_KEY"
```

#### Example response

| Field | Type |
|---|---|
| `ok` | boolean |
| `spec` | string |
| `riskConfigVersion` | string |
| `rows` | array |

#### Errors

| Status | Meaning |
|---|---|
| 401 | Missing, invalid or revoked api_key |
| 403 | Scope missing or mandate inactive |

## GET /float

Float series

- **Method and URL:** `GET https://www.mozpaga.xyz/api/vault/rest/v1/float`
- **Scope:** `vault.allocate`
- **Authentication:** Bearer `api_key`

#### Parameters

| Name | In | Type | Required |
|---|---|---|---|
| `limit` | query | number | optional |

#### Example request

```bash
export PAGA_API_KEY='paga_…'

curl -sS https://www.mozpaga.xyz/api/vault/rest/v1/float \
  -H "authorization: Bearer $PAGA_API_KEY"
```

#### Example response

| Field | Type |
|---|---|
| `ok` | boolean |
| `latest` | object |
| `series` | array |
| `note` | string |

#### Errors

| Status | Meaning |
|---|---|
| 401 | Missing, invalid or revoked api_key |
| 403 | Scope missing or mandate inactive |

## GET /market-risk

Market risk

- **Method and URL:** `GET https://www.mozpaga.xyz/api/vault/rest/v1/market-risk`
- **Scope:** `vault.allocate`
- **Authentication:** Bearer `api_key`

#### Example request

```bash
export PAGA_API_KEY='paga_…'

curl -sS https://www.mozpaga.xyz/api/vault/rest/v1/market-risk \
  -H "authorization: Bearer $PAGA_API_KEY"
```

#### Example response

| Field | Type |
|---|---|
| `ok` | boolean |
| `latest` | object |
| `eurobond` | object |
| `usdcPeg` | object |
| `riskConfig` | object |
| `note` | string |

#### Errors

| Status | Meaning |
|---|---|
| 401 | Missing, invalid or revoked api_key |
| 403 | Scope missing or mandate inactive |

## POST /wallet/register

Register agent wallet (SIWS)

- **Method and URL:** `POST https://www.mozpaga.xyz/api/vault/rest/v1/wallet/register`
- **Scope:** `corridor.read`
- **Authentication:** Bearer `api_key`
- **Idempotency:** send `Idempotency-Key` on retries

#### Request

| Field | Type | Required |
|---|---|---|
| `address` | string | required |
| `message` | string | optional |
| `signature` | string | optional |

#### Example request

```bash
export PAGA_API_KEY='paga_…'

curl -sS -X POST https://www.mozpaga.xyz/api/vault/rest/v1/wallet/register \
  -H "authorization: Bearer $PAGA_API_KEY" \
  -H 'content-type: application/json' \
  -H 'idempotency-key: example-1' \
  -d '{"address":"AGENT_SOLANA_ADDRESS"}'
```

#### Example response

| Field | Type |
|---|---|
| `ok` | boolean |
| `agentWallet` | string |
| `scopes` | array |
| `agent` | object |

#### Errors

| Status | Meaning |
|---|---|
| 400 | Validation failed |
| 401 | Missing, invalid or revoked api_key |
| 403 | Scope missing or mandate inactive |

#### State transitions

A write may return `needsSiws` with a challenge. The owner signs in the PAGA app. Do not invent a signature.

## POST /deposit-instructions

Deposit instructions

- **Method and URL:** `POST https://www.mozpaga.xyz/api/vault/rest/v1/deposit-instructions`
- **Scope:** `vault.allocate`
- **Authentication:** Bearer `api_key`
- **Idempotency:** send `Idempotency-Key` on retries

#### Request

| Field | Type | Required |
|---|---|---|
| `amountUsdc` | number | optional |

#### Example request

```bash
export PAGA_API_KEY='paga_…'

curl -sS -X POST https://www.mozpaga.xyz/api/vault/rest/v1/deposit-instructions \
  -H "authorization: Bearer $PAGA_API_KEY" \
  -H 'content-type: application/json' \
  -H 'idempotency-key: example-1' \
  -d '{"amountUsdc":100}'
```

#### Example response

```json
{
  "ok": true,
  "treasury": "TREASURY_FROM_RESPONSE",
  "mint": "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  "amountUsdc": 100,
  "solanaPayUrl": "solana:…"
}
```

#### Errors

| Status | Meaning |
|---|---|
| 400 | Validation failed |
| 401 | Missing, invalid or revoked api_key |
| 403 | Scope missing or mandate inactive |

## POST /commit

Commit to cycle

- **Method and URL:** `POST https://www.mozpaga.xyz/api/vault/rest/v1/commit`
- **Scope:** `vault.allocate`
- **Authentication:** Bearer `api_key`
- **Idempotency:** send `Idempotency-Key` on retries

#### Request

| Field | Type | Required |
|---|---|---|
| `amountUsdc` | number | optional |
| `idempotencyKey` | string | optional |

#### Example request

```bash
export PAGA_API_KEY='paga_…'

curl -sS -X POST https://www.mozpaga.xyz/api/vault/rest/v1/commit \
  -H "authorization: Bearer $PAGA_API_KEY" \
  -H 'content-type: application/json' \
  -H 'idempotency-key: example-1' \
  -d '{"amountUsdc":100,"idempotencyKey":"example-1"}'
```

#### Example response

| Field | Type |
|---|---|
| `ok` | boolean |
| `action` | string |
| `offerId` | string |
| `amountUsdc` | number |
| `mandate` | object |

#### Errors

| Status | Meaning |
|---|---|
| 400 | Validation failed |
| 401 | Missing, invalid or revoked api_key |
| 403 | Scope missing or mandate inactive |

#### State transitions

A write may return `needsSiws` with a challenge. The owner signs in the PAGA app. Do not invent a signature.

## POST /cancel-offer

Cancel offer

- **Method and URL:** `POST https://www.mozpaga.xyz/api/vault/rest/v1/cancel-offer`
- **Scope:** `vault.allocate`
- **Authentication:** Bearer `api_key`
- **Idempotency:** send `Idempotency-Key` on retries

#### Request

| Field | Type | Required |
|---|---|---|
| `amountUsdc` | number | optional |
| `idempotencyKey` | string | optional |

#### Example request

```bash
export PAGA_API_KEY='paga_…'

curl -sS -X POST https://www.mozpaga.xyz/api/vault/rest/v1/cancel-offer \
  -H "authorization: Bearer $PAGA_API_KEY" \
  -H 'content-type: application/json' \
  -H 'idempotency-key: example-1' \
  -d '{"amountUsdc":100,"idempotencyKey":"example-1"}'
```

#### Example response

| Field | Type |
|---|---|
| `ok` | boolean |
| `action` | string |
| `cancelledUsdc` | number |
| `offerIds` | array |
| `mandate` | object |

#### Errors

| Status | Meaning |
|---|---|
| 400 | Validation failed |
| 401 | Missing, invalid or revoked api_key |
| 403 | Scope missing or mandate inactive |

#### State transitions

A write may return `needsSiws` with a challenge. The owner signs in the PAGA app. Do not invent a signature.

## GET /withdrawals

List withdrawals

- **Method and URL:** `GET https://www.mozpaga.xyz/api/vault/rest/v1/withdrawals`
- **Scope:** `vault.allocate`
- **Authentication:** Bearer `api_key`

#### Example request

```bash
export PAGA_API_KEY='paga_…'

curl -sS https://www.mozpaga.xyz/api/vault/rest/v1/withdrawals \
  -H "authorization: Bearer $PAGA_API_KEY"
```

#### Example response

| Field | Type |
|---|---|
| `ok` | boolean |
| `pending` | object |
| `recent` | array |
| `note` | string |

#### Errors

| Status | Meaning |
|---|---|
| 401 | Missing, invalid or revoked api_key |
| 403 | Scope missing or mandate inactive |

## POST /withdrawals

Request withdrawal

- **Method and URL:** `POST https://www.mozpaga.xyz/api/vault/rest/v1/withdrawals`
- **Scope:** `vault.allocate`
- **Authentication:** Bearer `api_key`
- **Idempotency:** send `Idempotency-Key` on retries

#### Request

| Field | Type | Required |
|---|---|---|
| `amountUsdc` | number | optional |
| `idempotencyKey` | string | optional |
| `message` | string | optional |
| `signature` | string | optional |
| `address` | string | optional |

#### Example request

```bash
export PAGA_API_KEY='paga_…'

curl -sS -X POST https://www.mozpaga.xyz/api/vault/rest/v1/withdrawals \
  -H "authorization: Bearer $PAGA_API_KEY" \
  -H 'content-type: application/json' \
  -H 'idempotency-key: example-1' \
  -d '{"amountUsdc":100,"idempotencyKey":"example-1"}'
```

#### Example response

| Field | Type |
|---|---|
| `ok` | boolean |
| `action` | string |
| `withdrawalId` | string |
| `amountUsdc` | number |
| `status` | string |
| `expectedByMs` | number |
| `toWallet` | string |
| `expectedByLabel` | string |
| `mandate` | object |

#### Errors

| Status | Meaning |
|---|---|
| 400 | Validation failed |
| 401 | Missing, invalid or revoked api_key |
| 403 | Scope missing or mandate inactive |

#### State transitions

A write may return `needsSiws` with a challenge. The owner signs in the PAGA app. Do not invent a signature.

## GET /withdrawals/{id}

Get withdrawal by id

- **Method and URL:** `GET https://www.mozpaga.xyz/api/vault/rest/v1/withdrawals/{id}`
- **Scope:** `vault.allocate`
- **Authentication:** Bearer `api_key`

#### Parameters

| Name | In | Type | Required |
|---|---|---|---|
| `id` | path | string | required |

#### Example request

```bash
export PAGA_API_KEY='paga_…'

curl -sS https://www.mozpaga.xyz/api/vault/rest/v1/withdrawals/WITHDRAWAL_ID \
  -H "authorization: Bearer $PAGA_API_KEY"
```

#### Example response

| Field | Type |
|---|---|
| `ok` | boolean |
| `withdrawal` | object |

#### Errors

| Status | Meaning |
|---|---|
| 400 | Validation failed |
| 401 | Missing, invalid or revoked api_key |
| 403 | Scope missing or mandate inactive |
| 404 | Not found |

