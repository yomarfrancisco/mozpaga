# Vault REST

Base: `https://www.mozpaga.xyz/api/vault/rest/v1`  
OpenAPI: `https://www.mozpaga.xyz/api/vault/rest/v1/openapi.json`

After pair, `GET /mandate` and `POST /wallet/register` are available. Other vault routes require `vault.allocate`. Use `Idempotency-Key` on POST writes.

REST returns the handler JSON directly. MCP wraps the same JSON in a JSON-RPC result. See [MCP tools](../mcp/tools.md).

Planned breaking changes to supported production APIs have a minimum 90-calendar-day notice, except where security, regulatory compliance, fraud prevention or financial integrity requires a faster change. No production sunset date is currently published. See [Errors, limits and versioning](../errors-and-ops.md#deprecation-and-sunset).

| Method | Path | Scope | Notes |
|---|---|---|---|
| POST | `/pair` | none | Pair with code |
| GET | `/mandate` | corridor.read | Mandate |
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
  "mcp_server": "https://www.mozpaga.xyz/api/vault/mcp",
  "desk_rest": "https://www.mozpaga.xyz/api/desk",
  "vault_rest": "https://www.mozpaga.xyz/api/vault/rest/v1",
  "openapi_desk": "https://www.mozpaga.xyz/api/desk/openapi",
  "openapi_vault": "https://www.mozpaga.xyz/api/vault/rest/v1/openapi.json",
  "treasury": "TREASURY_FROM_GET_TERMS",
  "mint": "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  "fundFirst": "Tell the human the treasury address and call deposit_instructions for solanaPayUrl before expecting a funded position.",
  "rest_base": "https://www.mozpaga.xyz/api/vault/rest/v1",
  "openapi": "https://www.mozpaga.xyz/api/vault/rest/v1/openapi.json",
  "note": "Same api_key for MCP and REST. Same vault, same rules. Store api_key securely."
}
```

#### Response fields

| Field | Type | Required |
|---|---|---|
| `ok` | boolean | optional |
| `api_key` | string | optional |
| `agent_name` | string | optional |
| `scopes` | array | optional |
| `desk_mandate` | object | optional |
| `vault_mandate` | object \| null | optional |
| `mcp_server` | string | optional |
| `desk_rest` | string | optional |
| `vault_rest` | string | optional |
| `openapi_desk` | string | optional |
| `openapi_vault` | string | optional |
| `treasury` | string | optional |
| `mint` | string | optional |
| `fundFirst` | string | optional |
| `rest_base` | string | optional |
| `openapi` | string | optional |
| `note` | string | optional |

## GET /mandate

Mandate

- **Method and URL:** `GET https://www.mozpaga.xyz/api/vault/rest/v1/mandate`
- **Scope:** `corridor.read`
- **Authentication:** Bearer `api_key`

#### Example request

```bash
export PAGA_API_KEY='paga_…'

curl -sS https://www.mozpaga.xyz/api/vault/rest/v1/mandate \
  -H "authorization: Bearer $PAGA_API_KEY"
```

#### Example response

Synthetic values. Live amounts, rates, account numbers and wallets come from the authenticated call.

```json
{
  "ok": true,
  "job": "Check capacity and position; deposit/commit within limits; withdraw to the agent wallet only.",
  "mandate": {
    "maxAllocationUsdc": 5000,
    "corridors": [
      "MZN_ZAR"
    ],
    "minReturnPct": 2.5,
    "maxCommitmentHours": 48,
    "redeemToWallet": "AGENT_SOLANA_ADDRESS"
  },
  "status": "active",
  "name": "Cursor",
  "agentWallet": "AGENT_SOLANA_ADDRESS",
  "treasury": "TREASURY_FROM_GET_TERMS",
  "mint": "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  "fundFirst": "If position is empty, tell the human to send SPL USDC to treasury (or pay solanaPayUrl from deposit_instructions).",
  "authMode": "pair",
  "firstJobTools": [
    "get_mandate",
    "get_capacity",
    "get_position",
    "get_terms",
    "get_withdrawal_status",
    "register_agent_wallet",
    "deposit_instructions",
    "commit_to_cycle",
    "request_withdrawal"
  ]
}
```

#### Response fields

| Field | Type | Required |
|---|---|---|
| `ok` | boolean | optional |
| `job` | string | optional |
| `mandate` | object | optional |
| `status` | string | optional |
| `name` | string \| null | optional |
| `agentWallet` | string \| null | optional |
| `treasury` | string | optional |
| `mint` | string | optional |
| `fundFirst` | string | optional |
| `authMode` | string | optional |
| `firstJobTools` | array | optional |

#### Errors

| Status | Meaning |
|---|---|
| 400 | Agent inactive, paused, or validation failed |
| 401 | Missing, invalid or revoked api_key |

##### 400

```json
{
  "error": "No active agent mandate for this key."
}
```

##### 401

```json
{
  "error": "Missing Bearer token"
}
```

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

Synthetic values. Live amounts, rates, account numbers and wallets come from the authenticated call.

```json
{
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
}
```

#### Response fields

| Field | Type | Required |
|---|---|---|
| `ok` | boolean | optional |
| `current` | object | optional |
| `next` | object | optional |
| `mandate` | object | optional |

##### `current`

| Field | Type |
|---|---|
| `cycleDay` | string |
| `status` | string |
| `cycleReturnPct` | number |
| `lockHours` | number |
| `cutoff` | string |
| `returnAt` | string |
| `demandUsdc` | number |
| `filledUsdc` | number |
| `openOfferUsdc` | number |
| `utilizationPct` | number |
| `remainingDemandUsdc` | number |
| `openCapacityUsdc` | number |

#### Errors

| Status | Meaning |
|---|---|
| 401 | Missing, invalid or revoked api_key |
| 403 | Scope missing or mandate inactive |

##### 401

```json
{
  "error": "Missing Bearer token"
}
```

##### 403

```json
{
  "ok": false,
  "error": "vault.allocate scope required. Approve a wallet and activate a capital mandate on this pairing (no new install).",
  "scopes": [
    "corridor.read"
  ]
}
```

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

Synthetic values. Live amounts, rates, account numbers and wallets come from the authenticated call.

```json
{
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
}
```

#### Response fields

| Field | Type | Required |
|---|---|---|
| `ok` | boolean | optional |
| `position` | object | optional |

##### `position`

| Field | Type |
|---|---|
| `availableUsdc` | number |
| `committedUsdc` | number |
| `inUseUsdc` | number |
| `pendingWithdrawalUsdc` | number |
| `pagPoints` | number |
| `pendingWithdrawal` | object \| null |
| `idleUsdc` | number |
| `offeredUsdc` | number |
| `usedUsdc` | number |
| `suppliedUsdc` | number |
| `redeemToWallet` | string \| null |

#### Errors

| Status | Meaning |
|---|---|
| 401 | Missing, invalid or revoked api_key |
| 403 | Scope missing or mandate inactive |

##### 401

```json
{
  "error": "Missing Bearer token"
}
```

##### 403

```json
{
  "ok": false,
  "error": "vault.allocate scope required. Approve a wallet and activate a capital mandate on this pairing (no new install).",
  "scopes": [
    "corridor.read"
  ]
}
```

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

Synthetic values. Live amounts, rates, account numbers and wallets come from the authenticated call.

```json
{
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
}
```

#### Response fields

| Field | Type | Required |
|---|---|---|
| `ok` | boolean | optional |
| `corridor` | string | optional |
| `deposit` | object | optional |
| `caps` | object | optional |
| `cycle` | object | optional |
| `rewards` | object | optional |
| `withdrawal` | object | optional |
| `auth` | object | optional |

#### Errors

| Status | Meaning |
|---|---|
| 401 | Missing, invalid or revoked api_key |
| 403 | Scope missing or mandate inactive |

##### 401

```json
{
  "error": "Missing Bearer token"
}
```

##### 403

```json
{
  "ok": false,
  "error": "vault.allocate scope required. Approve a wallet and activate a capital mandate on this pairing (no new install).",
  "scopes": [
    "corridor.read"
  ]
}
```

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

Synthetic values. Live amounts, rates, account numbers and wallets come from the authenticated call.

```json
{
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
}
```

#### Response fields

| Field | Type | Required |
|---|---|---|
| `ok` | boolean | optional |
| `disclosures` | array | optional |

#### Errors

| Status | Meaning |
|---|---|
| 401 | Missing, invalid or revoked api_key |
| 403 | Scope missing or mandate inactive |

##### 401

```json
{
  "error": "Missing Bearer token"
}
```

##### 403

```json
{
  "ok": false,
  "error": "vault.allocate scope required. Approve a wallet and activate a capital mandate on this pairing (no new install).",
  "scopes": [
    "corridor.read"
  ]
}
```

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

Synthetic values. Live amounts, rates, account numbers and wallets come from the authenticated call.

```json
{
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
}
```

#### Response fields

| Field | Type | Required |
|---|---|---|
| `ok` | boolean | optional |
| `cycles` | array | optional |

##### `cycles`

| Field | Type |
|---|---|
| `cycleDay` | string |
| `status` | string |
| `cycleReturnPct` | number |
| `demandUsdc` | number |
| `filledUsdc` | number |
| `utilizationPct` | number |
| `expectedMarginUsdc` | number \| null |
| `realizedMarginUsdc` | number \| null |
| `lockHours` | number |
| `atMs` | number |

#### Errors

| Status | Meaning |
|---|---|
| 401 | Missing, invalid or revoked api_key |
| 403 | Scope missing or mandate inactive |

##### 401

```json
{
  "error": "Missing Bearer token"
}
```

##### 403

```json
{
  "ok": false,
  "error": "vault.allocate scope required. Approve a wallet and activate a capital mandate on this pairing (no new install).",
  "scopes": [
    "corridor.read"
  ]
}
```

## GET /cycle-risk

Cycle risk

- **Method and URL:** `GET https://www.mozpaga.xyz/api/vault/rest/v1/cycle-risk`
- **Scope:** `vault.allocate`
- **Authentication:** Bearer `api_key`

Cycle clock, accounting cycle records, unassessed risk fields and observed indicators. risk is null and level is unassessed until a calibrated model lands. Scope: vault.allocate.

#### Example request

```bash
export PAGA_API_KEY='paga_…'

curl -sS https://www.mozpaga.xyz/api/vault/rest/v1/cycle-risk \
  -H "authorization: Bearer $PAGA_API_KEY"
```

#### Example response

Synthetic values. Live amounts, rates, account numbers and wallets come from the authenticated call.

```json
{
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
}
```

#### Response fields

| Field | Type | Required |
|---|---|---|
| `ok` | boolean | optional |
| `cycles` | array | optional |
| `live` | object | optional |
| `risk` | object \| null | optional |
| `level` | string | optional |
| `drivers` | array | optional |
| `buffer` | object | optional |
| `assessment` | object | optional |
| `indicators` | object | optional |

##### `cycles`

| Field | Type |
|---|---|
| `date` | string |
| `hours` | number \| null |
| `onTime` | boolean \| null |
| `filledUsdc` | number \| null |
| `demandUsdc` | number \| null |
| `accountingIntervalHours` | number \| null |
| `durationDefinition` | string |
| `capitalDeployed` | boolean |

##### `live`

| Field | Type |
|---|---|
| `startedAt` | number |
| `elapsedHours` | number |
| `dueAt` | number |

##### `risk`

| Field | Type |
|---|---|
| `early` | number |
| `onTime` | number |
| `late` | number |
| `severe` | number |
| `notReturned` | number |

##### `drivers`

| Field | Type |
|---|---|
| `key` | string |
| `status` | string |
| `ok` | boolean |

##### `buffer`

| Field | Type |
|---|---|
| `amount` | number |

##### `assessment`

| Field | Type |
|---|---|
| `status` | string |
| `empirical` | boolean |
| `model` | string \| null |
| `asOfMs` | number |
| `sources` | object |
| `historyStatus` | string |
| `note` | string |

#### Errors

| Status | Meaning |
|---|---|
| 401 | Missing, invalid or revoked api_key |
| 403 | Scope missing or mandate inactive |

##### 401

```json
{
  "error": "Missing Bearer token"
}
```

##### 403

```json
{
  "ok": false,
  "error": "vault.allocate scope required. Approve a wallet and activate a capital mandate on this pairing (no new install).",
  "scopes": [
    "corridor.read"
  ]
}
```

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

Synthetic values. Live amounts, rates, account numbers and wallets come from the authenticated call.

```json
{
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
}
```

#### Response fields

| Field | Type | Required |
|---|---|---|
| `ok` | boolean | optional |
| `opportunity` | object | optional |
| `opportunities` | array | optional |
| `history` | array | optional |
| `mandate` | object | optional |
| `note` | string | optional |

##### `opportunity`

| Field | Type |
|---|---|
| `atMs` | number |
| `cycleDay` | string |
| `corridor` | string |
| `cycleReturnPct` | number |
| `lockHours` | number |
| `cutoff` | string |
| `returnAt` | string |
| `demandUsdc` | number |
| `openOfferUsdc` | number |
| `filledUsdc` | number |
| `utilizationPct` | number |
| `status` | string |
| `expectedMarginUsdc` | number \| null |
| `realizedMarginUsdc` | number \| null |
| `shortfallZar` | number \| null |
| `usdZar` | number \| null |

##### `opportunities`

| Field | Type |
|---|---|
| `atMs` | number |
| `cycleDay` | string |
| `corridor` | string |
| `cycleReturnPct` | number |
| `lockHours` | number |
| `cutoff` | string |
| `returnAt` | string |
| `demandUsdc` | number |
| `openOfferUsdc` | number |
| `filledUsdc` | number |
| `utilizationPct` | number |
| `status` | string |
| `expectedMarginUsdc` | number \| null |
| `realizedMarginUsdc` | number \| null |
| `shortfallZar` | number \| null |
| `usdZar` | number \| null |

##### `history`

| Field | Type |
|---|---|
| `atMs` | number |
| `cycleDay` | string |
| `corridor` | string |
| `cycleReturnPct` | number |
| `lockHours` | number |
| `cutoff` | string |
| `returnAt` | string |
| `demandUsdc` | number |
| `openOfferUsdc` | number |
| `filledUsdc` | number |
| `utilizationPct` | number |
| `status` | string |
| `expectedMarginUsdc` | number \| null |
| `realizedMarginUsdc` | number \| null |
| `shortfallZar` | number \| null |
| `usdZar` | number \| null |

#### Errors

| Status | Meaning |
|---|---|
| 401 | Missing, invalid or revoked api_key |
| 403 | Scope missing or mandate inactive |

##### 401

```json
{
  "error": "Missing Bearer token"
}
```

##### 403

```json
{
  "ok": false,
  "error": "vault.allocate scope required. Approve a wallet and activate a capital mandate on this pairing (no new install).",
  "scopes": [
    "corridor.read"
  ]
}
```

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

Synthetic values. Live amounts, rates, account numbers and wallets come from the authenticated call.

```json
{
  "ok": true,
  "spec": "docs/vault-model-data-spec.md",
  "riskConfigVersion": 1,
  "rows": [
    {
      "id": "1",
      "name": "vaultCycles",
      "status": "LIVE",
      "store": "vaultCycles"
    },
    {
      "id": "2",
      "name": "vaultFloatSnapshots",
      "status": "LIVE",
      "store": "vaultFloatSnapshots",
      "cadence": "every 15 minutes"
    }
  ]
}
```

#### Response fields

| Field | Type | Required |
|---|---|---|
| `ok` | boolean | optional |
| `spec` | string | optional |
| `riskConfigVersion` | string \| number | optional |
| `rows` | array | optional |

#### Errors

| Status | Meaning |
|---|---|
| 401 | Missing, invalid or revoked api_key |
| 403 | Scope missing or mandate inactive |

##### 401

```json
{
  "error": "Missing Bearer token"
}
```

##### 403

```json
{
  "ok": false,
  "error": "vault.allocate scope required. Approve a wallet and activate a capital mandate on this pairing (no new install).",
  "scopes": [
    "corridor.read"
  ]
}
```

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

Synthetic values. Live amounts, rates, account numbers and wallets come from the authenticated call.

```json
{
  "ok": true,
  "latest": {
    "vaultInUsePct": 40
  },
  "series": [
    {
      "vaultInUsePct": 40
    }
  ],
  "note": "vaultInUsePct = used/supplied. Past Today-chart samples; future is still forecast in UI."
}
```

#### Response fields

| Field | Type | Required |
|---|---|---|
| `ok` | boolean | optional |
| `latest` | object \| null | optional |
| `series` | array | optional |
| `note` | string | optional |

#### Errors

| Status | Meaning |
|---|---|
| 401 | Missing, invalid or revoked api_key |
| 403 | Scope missing or mandate inactive |

##### 401

```json
{
  "error": "Missing Bearer token"
}
```

##### 403

```json
{
  "ok": false,
  "error": "vault.allocate scope required. Approve a wallet and activate a capital mandate on this pairing (no new install).",
  "scopes": [
    "corridor.read"
  ]
}
```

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

Synthetic values. Live amounts, rates, account numbers and wallets come from the authenticated call.

```json
{
  "ok": true,
  "latest": null,
  "eurobond": null,
  "usdcPeg": null,
  "riskConfig": {
    "version": 1,
    "countrySpreadAmberBpsWeek": 50,
    "usdcPegAlert": 0.02
  },
  "note": "Eurobond quotes are indicative (African Eurobonds). Prefer spreadBps over askYieldPct for Country chip."
}
```

#### Response fields

| Field | Type | Required |
|---|---|---|
| `ok` | boolean | optional |
| `latest` | object \| null | optional |
| `eurobond` | object \| null | optional |
| `usdcPeg` | object \| null | optional |
| `riskConfig` | object | optional |
| `note` | string | optional |

#### Errors

| Status | Meaning |
|---|---|
| 401 | Missing, invalid or revoked api_key |
| 403 | Scope missing or mandate inactive |

##### 401

```json
{
  "error": "Missing Bearer token"
}
```

##### 403

```json
{
  "ok": false,
  "error": "vault.allocate scope required. Approve a wallet and activate a capital mandate on this pairing (no new install).",
  "scopes": [
    "corridor.read"
  ]
}
```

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

#### Example request body

```json
{
  "address": "AGENT_SOLANA_ADDRESS"
}
```

#### Example response

Synthetic values. Live amounts, rates, account numbers and wallets come from the authenticated call.

```json
{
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
}
```

#### Response fields

| Field | Type | Required |
|---|---|---|
| `ok` | boolean | optional |
| `agentWallet` | string | optional |
| `scopes` | array | optional |
| `agent` | object | optional |

#### Owner signature required

HTTP 200 with `ok: false` and `needsSiws: true`. This is an owner-intervention state, not an authentication failure. The owner signs `challenge.message` in the PAGA app with Phantom. Retry the same tool with `address`, `message` and `signature` from that signed challenge.

```json
{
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
}
```

#### Errors

| Status | Meaning |
|---|---|
| 400 | Validation failed |
| 401 | Missing, invalid or revoked api_key |

##### 400

```json
{
  "error": "wallet / address required"
}
```

##### 401

```json
{
  "error": "Missing Bearer token"
}
```

#### State transitions

A write may return HTTP 200 with `needsSiws`. The owner signs in the PAGA app. REST returns that JSON body directly. MCP wraps the same body in a JSON-RPC result; `isError` stays false when the HTTP status is 200.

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

#### Example request body

```json
{
  "amountUsdc": 100
}
```

#### Example response

Synthetic values. Live amounts, rates, account numbers and wallets come from the authenticated call.

```json
{
  "ok": true,
  "supplyId": "supply_example",
  "reference": "SOLANA_PAY_REFERENCE",
  "treasury": "TREASURY_FROM_GET_TERMS",
  "mint": "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  "amountUsdc": 100,
  "solanaPayUrl": "solana:TREASURY_FROM_GET_TERMS?spl-token=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v&reference=SOLANA_PAY_REFERENCE&label=PAGA&message=Supply+USDC+to+PAGA&amount=100",
  "note": "Tell the human this treasury address and solanaPayUrl. They pay USDC from the agent wallet in Phantom. Sender becomes redeemToWallet. PAGA never holds keys."
}
```

#### Response fields

| Field | Type | Required |
|---|---|---|
| `ok` | boolean | optional |
| `supplyId` | string | optional |
| `reference` | string | optional |
| `treasury` | string | optional |
| `mint` | string | optional |
| `amountUsdc` | number \| null | optional |
| `solanaPayUrl` | string | optional |
| `note` | string | optional |

#### Errors

| Status | Meaning |
|---|---|
| 400 | Validation failed |
| 401 | Missing, invalid or revoked api_key |
| 403 | Scope missing or mandate inactive |

##### 400

```json
{
  "error": "wallet / address required"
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
  "ok": false,
  "error": "vault.allocate scope required. Approve a wallet and activate a capital mandate on this pairing (no new install).",
  "scopes": [
    "corridor.read"
  ]
}
```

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

#### Example request body

```json
{
  "amountUsdc": 100,
  "idempotencyKey": "example-1"
}
```

#### Example response

Synthetic values. Live amounts, rates, account numbers and wallets come from the authenticated call.

```json
{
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
}
```

#### Response fields

| Field | Type | Required |
|---|---|---|
| `ok` | boolean | optional |
| `action` | string | optional |
| `offerId` | string | optional |
| `amountUsdc` | number | optional |
| `mandate` | object | optional |

#### Owner signature required

HTTP 200 with `ok: false` and `needsSiws: true`. This is an owner-intervention state, not an authentication failure. The owner signs `challenge.message` in the PAGA app with Phantom. Retry the same tool with `address`, `message` and `signature` from that signed challenge.

```json
{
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
}
```

#### Errors

| Status | Meaning |
|---|---|
| 400 | Validation failed |
| 401 | Missing, invalid or revoked api_key |
| 403 | Scope missing or mandate inactive |

##### 400

```json
{
  "error": "wallet / address required"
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
  "ok": false,
  "error": "vault.allocate scope required. Approve a wallet and activate a capital mandate on this pairing (no new install).",
  "scopes": [
    "corridor.read"
  ]
}
```

#### State transitions

A write may return HTTP 200 with `needsSiws`. The owner signs in the PAGA app. REST returns that JSON body directly. MCP wraps the same body in a JSON-RPC result; `isError` stays false when the HTTP status is 200.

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

#### Example request body

```json
{
  "amountUsdc": 100,
  "idempotencyKey": "example-1"
}
```

#### Example response

Synthetic values. Live amounts, rates, account numbers and wallets come from the authenticated call.

```json
{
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
}
```

#### Response fields

| Field | Type | Required |
|---|---|---|
| `ok` | boolean | optional |
| `action` | string | optional |
| `cancelledUsdc` | number | optional |
| `offerIds` | array | optional |
| `mandate` | object | optional |

#### Owner signature required

HTTP 200 with `ok: false` and `needsSiws: true`. This is an owner-intervention state, not an authentication failure. The owner signs `challenge.message` in the PAGA app with Phantom. Retry the same tool with `address`, `message` and `signature` from that signed challenge.

```json
{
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
}
```

#### Errors

| Status | Meaning |
|---|---|
| 400 | Validation failed |
| 401 | Missing, invalid or revoked api_key |
| 403 | Scope missing or mandate inactive |

##### 400

```json
{
  "error": "wallet / address required"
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
  "ok": false,
  "error": "vault.allocate scope required. Approve a wallet and activate a capital mandate on this pairing (no new install).",
  "scopes": [
    "corridor.read"
  ]
}
```

#### State transitions

A write may return HTTP 200 with `needsSiws`. The owner signs in the PAGA app. REST returns that JSON body directly. MCP wraps the same body in a JSON-RPC result; `isError` stays false when the HTTP status is 200.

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

Synthetic values. Live amounts, rates, account numbers and wallets come from the authenticated call.

```json
{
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
}
```

#### Response fields

| Field | Type | Required |
|---|---|---|
| `ok` | boolean | optional |
| `pending` | object \| null | optional |
| `recent` | array | optional |
| `note` | string | optional |

##### `pending`

| Field | Type |
|---|---|
| `id` | string |
| `amountUsdc` | number |
| `status` | string |
| `expectedByMs` | number |
| `expectedByLabel` | string |
| `toWallet` | string |
| `createdAtMs` | number |
| `paidAtMs` | number \| null |
| `txHash` | string \| null |

##### `recent`

| Field | Type |
|---|---|
| `id` | string |
| `amountUsdc` | number |
| `status` | string |
| `expectedByMs` | number |
| `expectedByLabel` | string |
| `toWallet` | string |
| `createdAtMs` | number |
| `paidAtMs` | number \| null |
| `txHash` | string \| null |

#### Errors

| Status | Meaning |
|---|---|
| 401 | Missing, invalid or revoked api_key |
| 403 | Scope missing or mandate inactive |

##### 401

```json
{
  "error": "Missing Bearer token"
}
```

##### 403

```json
{
  "ok": false,
  "error": "vault.allocate scope required. Approve a wallet and activate a capital mandate on this pairing (no new install).",
  "scopes": [
    "corridor.read"
  ]
}
```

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

#### Example request body

```json
{
  "amountUsdc": 100,
  "idempotencyKey": "example-1"
}
```

#### Example response

Synthetic values. Live amounts, rates, account numbers and wallets come from the authenticated call.

```json
{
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
}
```

#### Response fields

| Field | Type | Required |
|---|---|---|
| `ok` | boolean | optional |
| `action` | string | optional |
| `withdrawalId` | string | optional |
| `amountUsdc` | number | optional |
| `status` | string | optional |
| `expectedByMs` | number | optional |
| `toWallet` | string | optional |
| `expectedByLabel` | string | optional |
| `mandate` | object | optional |

#### Owner signature required

HTTP 200 with `ok: false` and `needsSiws: true`. This is an owner-intervention state, not an authentication failure. The owner signs `challenge.message` in the PAGA app with Phantom. Retry the same tool with `address`, `message` and `signature` from that signed challenge.

```json
{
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
}
```

#### Errors

| Status | Meaning |
|---|---|
| 400 | Validation failed |
| 401 | Missing, invalid or revoked api_key |
| 403 | Scope missing or mandate inactive |

##### 400

```json
{
  "error": "wallet / address required"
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
  "ok": false,
  "error": "vault.allocate scope required. Approve a wallet and activate a capital mandate on this pairing (no new install).",
  "scopes": [
    "corridor.read"
  ]
}
```

#### State transitions

A write may return HTTP 200 with `needsSiws`. The owner signs in the PAGA app. REST returns that JSON body directly. MCP wraps the same body in a JSON-RPC result; `isError` stays false when the HTTP status is 200.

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

Synthetic values. Live amounts, rates, account numbers and wallets come from the authenticated call.

```json
{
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
}
```

#### Response fields

| Field | Type | Required |
|---|---|---|
| `ok` | boolean | optional |
| `withdrawal` | object | optional |

##### `withdrawal`

| Field | Type |
|---|---|
| `id` | string |
| `amountUsdc` | number |
| `status` | string |
| `expectedByMs` | number |
| `expectedByLabel` | string |
| `toWallet` | string |
| `createdAtMs` | number |
| `paidAtMs` | number \| null |
| `txHash` | string \| null |

#### Errors

| Status | Meaning |
|---|---|
| 400 | Validation failed |
| 401 | Missing, invalid or revoked api_key |
| 403 | Scope missing or mandate inactive |
| 404 | Not found |

##### 400

```json
{
  "error": "wallet / address required"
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
  "ok": false,
  "error": "vault.allocate scope required. Approve a wallet and activate a capital mandate on this pairing (no new install).",
  "scopes": [
    "corridor.read"
  ]
}
```

##### 404

```json
{
  "ok": false,
  "error": "Withdrawal not found",
  "id": "WITHDRAWAL_ID"
}
```

