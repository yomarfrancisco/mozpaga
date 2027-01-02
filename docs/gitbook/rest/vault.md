# Vault REST

Base: `https://www.mozpaga.xyz/api/vault/rest/v1`  
OpenAPI: `https://www.mozpaga.xyz/api/vault/rest/v1/openapi.json`

After pair, `GET /mandate` and `POST /wallet/register` are available. Other vault routes require `vault.allocate`. Use `Idempotency-Key` on POST writes.

REST returns the handler JSON directly. MCP wraps the same JSON in a JSON-RPC result. See [MCP tools](../mcp/tools.md).

Planned breaking changes to supported production APIs have a minimum 90-calendar-day notice, except where security, regulatory compliance, fraud prevention or financial integrity requires a faster change. No production sunset date is currently published. See [Errors, limits and versioning](../errors-and-ops.md#deprecation-and-sunset).

Cycle statement verification is not a Vault REST result. Download the proof, then check it against a Solana RPC you choose. See [Cycle statement verification](../concepts/cycle-statement-verification.md).

| Method | Path | Scope | Notes |
|---|---|---|---|
| POST | `/pair` | none | Pair with code |
| GET | `/mandate` | corridor.read | Mandate |
| GET | `/capacity` | vault.allocate | Capacity |
| GET | `/position` | vault.allocate | Position |
| GET | `/terms` | vault.allocate | Terms |
| GET | `/risk` | vault.allocate | Risk disclosure |
| GET | `/cycles` | vault.allocate | Cycle history |
| GET | `/cycles/{cycleDay}/statement` | vault.allocate | Provider cycle statement |
| GET | `/cycles/{cycleDay}/proof` | vault.allocate | Provider cycle statement proof |
| GET | `/cycles/{cycleDay}/commitments` | vault.allocate | Cycle commitment revision history |
| POST | `/cycle-binding` | vault.allocate | Register a standing provider binding key |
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

| Field | Type | Required | Description |
|---|---|---|---|
| `code` | string | required | Pairing code. |
| `name` | string | optional | Display name. |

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
| `treasury` | string | optional | Solana address that receives USDC deposits. |
| `mint` | string | optional | Native USDC mint on Solana. |
| `fundFirst` | string | optional | What to do when the vault position is empty. |
| `rest_base` | string | optional | Vault REST base URL. |
| `openapi` | string | optional | OpenAPI document for this surface. |
| `note` | string | optional | Handler note for this response. Read it with the payload. |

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

| Field | Type | Required | Description |
|---|---|---|---|
| `ok` | boolean | optional | True when the call succeeded. |
| `job` | string | optional | What this vault key is for. |
| `mandate` | object | optional | Permissions or limits on this key. |
| `status` | string | optional | Status value. Meaning depends on the object: pairing active; proof published, unpublished, not_paid, delayed, partial or not_found; vault cycle open or settled; withdrawal processing, scheduled or paid; indicator observed, configured, unavailable or stale; assessment unassessed, empirical or unavailable. |
| `name` | string \| null | optional | Display name. |
| `agentWallet` | string \| null | optional | Registered agent Solana wallet. Null until register_agent_wallet succeeds. |
| `treasury` | string | optional | Solana address that receives USDC deposits. |
| `mint` | string | optional | Native USDC mint on Solana. |
| `fundFirst` | string | optional | What to do when the vault position is empty. |
| `authMode` | string | optional | How this key authenticated. pair: pairing code. oauth: directory OAuth. |
| `firstJobTools` | array | optional | Vault tools to call first. |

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

| Field | Type | Required | Description |
|---|---|---|---|
| `ok` | boolean | optional | True when the call succeeded. |
| `current` | object | optional | Current vault cycle. |
| `next` | object | optional | Next vault cycle window. |
| `mandate` | object | optional | Permissions or limits on this key. |

##### `current`

| Field | Type | Description |
|---|---|---|
| `cycleDay` | string | Cycle date, YYYY-MM-DD. |
| `status` | string | Current cycle status, for example open. |
| `cycleReturnPct` | number | Quoted cycle return. Unit: percent. This is an opportunity quote, not realised margin. |
| `lockHours` | number | Hours capital stays locked in this cycle. |
| `cutoff` | string | Vault cycle cut-off time. |
| `returnAt` | string | Vault return reference time. |
| `demandUsdc` | number | USDC demand for the cycle. Unit: USDC. |
| `filledUsdc` | number | USDC already filled. Unit: USDC. |
| `openOfferUsdc` | number | USDC still offered and unfilled. Unit: USDC. |
| `utilizationPct` | number | filledUsdc divided by demandUsdc, as a percent. |
| `remainingDemandUsdc` | number | Observed remaining demand. demandUsdc minus filledUsdc. Unit: USDC. |
| `openCapacityUsdc` | number | USDC still open in the current cycle. Unit: USDC. |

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

| Field | Type | Required | Description |
|---|---|---|---|
| `ok` | boolean | optional | True when the call succeeded. |
| `position` | object | optional | This pairing’s vault position. |

##### `position`

| Field | Type | Description |
|---|---|---|
| `availableUsdc` | number | Idle USDC. Same as idleUsdc. Unit: USDC. |
| `committedUsdc` | number | Offered USDC not yet used. Same as offeredUsdc. Unit: USDC. |
| `inUseUsdc` | number | USDC funding deliveries. Same as usedUsdc. Unit: USDC. |
| `pendingWithdrawalUsdc` | number | USDC in a pending withdrawal. Unit: USDC. |
| `pagPoints` | number | Accrued PAG rewards. |
| `pendingWithdrawal` | object \| null | Open withdrawal, or null. |
| `idleUsdc` | number | Idle USDC. Unit: USDC. |
| `offeredUsdc` | number | Offered USDC. Unit: USDC. |
| `usedUsdc` | number | USDC in use. Unit: USDC. |
| `suppliedUsdc` | number | Total USDC supplied. Unit: USDC. |
| `redeemToWallet` | string \| null | Solana wallet that receives withdrawals. Null until a wallet is registered. |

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

| Field | Type | Required | Description |
|---|---|---|---|
| `ok` | boolean | optional | True when the call succeeded. |
| `corridor` | string | optional | Corridor code. MZN_ZAR is Mozambique to South Africa. |
| `deposit` | object | optional | How to deposit USDC. |
| `caps` | object | optional | Vault size caps. |
| `cycle` | object | optional | Cycle window. |
| `rewards` | object | optional | PAG reward rules. |
| `withdrawal` | object | optional | Withdrawal rules, or the withdrawal record. |
| `auth` | object | optional | How vault reads and writes authenticate. |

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

| Field | Type | Required | Description |
|---|---|---|---|
| `ok` | boolean | optional | True when the call succeeded. |
| `disclosures` | array | optional | Risk disclosure sentences. |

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

| Name | In | Type | Required | Description |
|---|---|---|---|---|
| `limit` | query | number | optional | Maximum number of cycle rows to return. Default 14. |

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

| Field | Type | Required | Description |
|---|---|---|---|
| `ok` | boolean | optional | True when the call succeeded. |
| `cycles` | array | optional | Cycle records. |

##### `cycles`

| Field | Type | Description |
|---|---|---|
| `cycleDay` | string | Cycle date, YYYY-MM-DD. |
| `status` | string | Cycle status, for example settled. |
| `cycleReturnPct` | number | Quoted cycle return. Unit: percent. This is an opportunity quote, not realised margin. |
| `demandUsdc` | number | USDC demand for the cycle. Unit: USDC. |
| `filledUsdc` | number | USDC already filled. Unit: USDC. |
| `utilizationPct` | number | filledUsdc divided by demandUsdc, as a percent. |
| `expectedMarginUsdc` | number \| null | Expected margin. Unit: USDC. Null when not published. |
| `realizedMarginUsdc` | number \| null | Realised margin. Unit: USDC. Null when not yet known. |
| `lockHours` | number | Hours capital stays locked in this cycle. |
| `atMs` | number | Planned or event time, as Unix milliseconds. |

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

## GET /cycles/{cycleDay}/statement

Provider cycle statement

- **Method and URL:** `GET https://www.mozpaga.xyz/api/vault/rest/v1/cycles/{cycleDay}/statement`
- **Scope:** `vault.allocate`
- **Authentication:** Bearer `api_key`

#### Parameters

| Name | In | Type | Required | Description |
|---|---|---|---|---|
| `cycleDay` | path | string | required | Cycle day YYYY-MM-DD. |
| `revision` | query | number | optional | Statement revision. Default: latest. |

#### Example request

```bash
export PAGA_API_KEY='paga_…'

curl -sS https://www.mozpaga.xyz/api/vault/rest/v1/cycles/{cycleDay}/statement \
  -H "authorization: Bearer $PAGA_API_KEY"
```

#### Example response

Synthetic values. Live amounts, rates, account numbers and wallets come from the authenticated call.

```json
{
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
}
```

#### Response fields

| Field | Type | Required | Description |
|---|---|---|---|
| `ok` | boolean | optional | True when the call succeeded. |
| `cycleDay` | string | optional | Cycle date, YYYY-MM-DD. |
| `revision` | number | optional | Statement revision. Default: latest. |
| `latestRevision` | number | optional | Highest published or snapshotted revision for this cycle. |
| `statement` | object | optional | Provider capital statement. Amounts are integer micro-USDC. |
| `presentation` | object | optional | Display amounts for the current statement. On a correction, changeFromPreviousStatement shows previous earnings, revised earnings, and the change already included in those revised earnings. |
| `publication` | string | optional | Publication state: pending, publishing, finalized, or failed. |
| `signature` | string \| null | optional | Wallet signature of message. |
| `explorerUrl` | string \| null | optional | Solana explorer link for the publication transaction. |
| `merkleRoot` | string | optional | SHA-256 Merkle root committed on Solana. |
| `previousRoot` | string \| null | optional | Merkle root of the previous revision, or null for the first commitment. |
| `publisher` | string | optional | Solana publishing authority. This key cannot move provider funds. |
| `network` | string | optional | Solana network for the commitment. |
| `history` | array | optional | Past opportunity rows. |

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

## GET /cycles/{cycleDay}/proof

Provider cycle statement proof

- **Method and URL:** `GET https://www.mozpaga.xyz/api/vault/rest/v1/cycles/{cycleDay}/proof`
- **Scope:** `vault.allocate`
- **Authentication:** Bearer `api_key`

#### Parameters

| Name | In | Type | Required | Description |
|---|---|---|---|---|
| `cycleDay` | path | string | required | Cycle day YYYY-MM-DD. |
| `revision` | query | number | optional | Statement revision. Default: latest. |

#### Example request

```bash
export PAGA_API_KEY='paga_…'

curl -sS https://www.mozpaga.xyz/api/vault/rest/v1/cycles/{cycleDay}/proof \
  -H "authorization: Bearer $PAGA_API_KEY"
```

#### Example response

Synthetic values. Live amounts, rates, account numbers and wallets come from the authenticated call.

```json
{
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
}
```

#### Response fields

| Field | Type | Required | Description |
|---|---|---|---|
| `ok` | boolean | optional | True when the call succeeded. |
| `bundle` | object | optional | Self-contained verification bundle for this provider. |
| `presentation` | object | optional | Display amounts for the current statement. On a correction, changeFromPreviousStatement shows previous earnings, revised earnings, and the change already included in those revised earnings. |
| `note` | string | optional | Handler note for this response. Read it with the payload. |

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

## GET /cycles/{cycleDay}/commitments

Cycle commitment revision history

- **Method and URL:** `GET https://www.mozpaga.xyz/api/vault/rest/v1/cycles/{cycleDay}/commitments`
- **Scope:** `vault.allocate`
- **Authentication:** Bearer `api_key`

#### Parameters

| Name | In | Type | Required | Description |
|---|---|---|---|---|
| `cycleDay` | path | string | required | Cycle day YYYY-MM-DD. |

#### Example request

```bash
export PAGA_API_KEY='paga_…'

curl -sS https://www.mozpaga.xyz/api/vault/rest/v1/cycles/{cycleDay}/commitments \
  -H "authorization: Bearer $PAGA_API_KEY"
```

#### Example response

Synthetic values. Live amounts, rates, account numbers and wallets come from the authenticated call.

```json
{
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
}
```

#### Response fields

| Field | Type | Required | Description |
|---|---|---|---|
| `ok` | boolean | optional | True when the call succeeded. |
| `cycleDay` | string | optional | Cycle date, YYYY-MM-DD. |
| `revisions` | array | optional | Commitment revisions for this cycle. No provider amounts. |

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

## POST /cycle-binding

Register a standing provider binding key

- **Method and URL:** `POST https://www.mozpaga.xyz/api/vault/rest/v1/cycle-binding`
- **Scope:** `vault.allocate`
- **Authentication:** Bearer `api_key`
- **Idempotency:** send `Idempotency-Key` on retries

#### Request

| Field | Type | Required | Description |
|---|---|---|---|
| `publicKeyHex` | string | required | 32-byte lowercase hex public key derived from the provider-retained secret. |
| `replace` | boolean | optional | Replace the registered key. The new key applies to future cycles only. |
| `effectiveFromCycleDay` | string | optional | First cycle day the key applies to. A replacement must be a future cycle day. |

#### Example request

```bash
export PAGA_API_KEY='paga_…'

curl -sS -X POST https://www.mozpaga.xyz/api/vault/rest/v1/cycle-binding \
  -H "authorization: Bearer $PAGA_API_KEY" \
  -H 'content-type: application/json' \
  -H 'idempotency-key: example-1' \
  -d '{"publicKeyHex":"cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc"}'
```

#### Example request body

```json
{
  "publicKeyHex": "cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc"
}
```

#### Example response

Synthetic values. Live amounts, rates, account numbers and wallets come from the authenticated call.

```json
{
  "ok": true,
  "publicKeyHex": "cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
  "effectiveFromCycleDay": "2026-12-21"
}
```

#### Response fields

| Field | Type | Required | Description |
|---|---|---|---|
| `ok` | boolean | optional | True when the call succeeded. |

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

| Field | Type | Required | Description |
|---|---|---|---|
| `ok` | boolean | optional | True when the call succeeded. |
| `cycles` | array | optional | Cycle records. |
| `live` | object | optional | Live cycle clock. On assessment sources: the live input came from the clock. |
| `risk` | object \| null | optional | Calibrated delivery-risk split. Null while no calibrated model is published. |
| `level` | string | optional | Delivery-risk level. unassessed: no calibrated model is published. low, moderate, high: assessed levels. |
| `drivers` | array | optional | Delivery-risk drivers. Empty while unassessed. |
| `buffer` | object | optional | First-loss buffer. |
| `assessment` | object | optional | Whether a calibrated delivery-risk model is published. |
| `indicators` | object | optional | Observed operational indicators. Missing values are null. Stale observations are marked stale. Not a risk score. |

##### `cycles`

| Field | Type | Description |
|---|---|---|
| `date` | string | Calendar date, YYYY-MM-DD. |
| `hours` | number \| null | Cycle duration. Unit: hours. |
| `onTime` | boolean \| null | True when the cycle returned on time. Null when not assessed. On the risk split: share of outcomes that returned on time. |
| `filledUsdc` | number \| null | USDC already filled. Unit: USDC. |
| `demandUsdc` | number \| null | USDC demand for the cycle. Unit: USDC. |
| `accountingIntervalHours` | number \| null | Hours from committedAtMs to settledAtMs. This is not capital-return time. |
| `durationDefinition` | string | How cycle duration is measured. |
| `capitalDeployed` | boolean | True when this cycle deployed capital. |

##### `live`

| Field | Type | Description |
|---|---|---|
| `startedAt` | number | When the live cycle started, as Unix milliseconds. |
| `elapsedHours` | number | Hours elapsed in the live cycle. |
| `dueAt` | number | When the live cycle is due, as Unix milliseconds. |

##### `risk`

| Field | Type | Description |
|---|---|---|
| `early` | number | Share of outcomes that returned early. |
| `onTime` | number | Share of outcomes that returned on time. |
| `late` | number | Share of outcomes that returned late. |
| `severe` | number | Share of outcomes that returned severely late. |
| `notReturned` | number | Share of outcomes that did not return. |

##### `drivers`

| Field | Type | Description |
|---|---|---|
| `key` | string | Driver key. |
| `status` | string | Driver status. |
| `ok` | boolean | True when the call succeeded. |

##### `buffer`

| Field | Type | Description |
|---|---|---|
| `amount` | number | Amount. On buffer: first-loss buffer in USDC. |

##### `assessment`

| Field | Type | Description |
|---|---|---|
| `status` | string | unassessed, empirical or unavailable. |
| `empirical` | boolean | True only when a calibrated empirical model is published. |
| `model` | string \| null | Model name. Null when none is published. |
| `asOfMs` | number | When this assessment was built, as Unix milliseconds. |
| `sources` | object | Where each assessment input came from. |
| `historyStatus` | string | insufficient: not enough history. observed: history is present. |
| `note` | string | Handler note for this response. Read it with the payload. |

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

| Field | Type | Required | Description |
|---|---|---|---|
| `ok` | boolean | optional | True when the call succeeded. |
| `opportunity` | object | optional | Current vault opportunity. |
| `opportunities` | array | optional | Current opportunities. |
| `history` | array | optional | Past opportunity rows. |
| `mandate` | object | optional | Permissions or limits on this key. |
| `note` | string | optional | Handler note for this response. Read it with the payload. |

##### `opportunity`

| Field | Type | Description |
|---|---|---|
| `atMs` | number | Planned or event time, as Unix milliseconds. |
| `cycleDay` | string | Cycle date, YYYY-MM-DD. |
| `corridor` | string | Corridor code. MZN_ZAR is Mozambique to South Africa. |
| `cycleReturnPct` | number | Quoted cycle return. Unit: percent. This is an opportunity quote, not realised margin. |
| `lockHours` | number | Hours capital stays locked in this cycle. |
| `cutoff` | string | Vault cycle cut-off time. |
| `returnAt` | string | Vault return reference time. |
| `demandUsdc` | number | USDC demand for the cycle. Unit: USDC. |
| `openOfferUsdc` | number | USDC still offered and unfilled. Unit: USDC. |
| `filledUsdc` | number | USDC already filled. Unit: USDC. |
| `utilizationPct` | number | filledUsdc divided by demandUsdc, as a percent. |
| `status` | string | Opportunity status, for example open. |
| `expectedMarginUsdc` | number \| null | Expected margin. Unit: USDC. Null when not published. |
| `realizedMarginUsdc` | number \| null | Realised margin. Unit: USDC. Null when not yet known. |
| `shortfallZar` | number \| null | Rand shortfall. Unit: ZAR. Null when none is published. |
| `usdZar` | number \| null | USD/ZAR rate used for the quote. Null when missing. |

##### `opportunities`

| Field | Type | Description |
|---|---|---|
| `atMs` | number | Planned or event time, as Unix milliseconds. |
| `cycleDay` | string | Cycle date, YYYY-MM-DD. |
| `corridor` | string | Corridor code. MZN_ZAR is Mozambique to South Africa. |
| `cycleReturnPct` | number | Quoted cycle return. Unit: percent. This is an opportunity quote, not realised margin. |
| `lockHours` | number | Hours capital stays locked in this cycle. |
| `cutoff` | string | Vault cycle cut-off time. |
| `returnAt` | string | Vault return reference time. |
| `demandUsdc` | number | USDC demand for the cycle. Unit: USDC. |
| `openOfferUsdc` | number | USDC still offered and unfilled. Unit: USDC. |
| `filledUsdc` | number | USDC already filled. Unit: USDC. |
| `utilizationPct` | number | filledUsdc divided by demandUsdc, as a percent. |
| `status` | string | Status value. Meaning depends on the object: pairing active; proof published, unpublished, not_paid, delayed, partial or not_found; vault cycle open or settled; withdrawal processing, scheduled or paid; indicator observed, configured, unavailable or stale; assessment unassessed, empirical or unavailable. |
| `expectedMarginUsdc` | number \| null | Expected margin. Unit: USDC. Null when not published. |
| `realizedMarginUsdc` | number \| null | Realised margin. Unit: USDC. Null when not yet known. |
| `shortfallZar` | number \| null | Rand shortfall. Unit: ZAR. Null when none is published. |
| `usdZar` | number \| null | USD/ZAR rate used for the quote. Null when missing. |

##### `history`

| Field | Type | Description |
|---|---|---|
| `atMs` | number | Planned or event time, as Unix milliseconds. |
| `cycleDay` | string | Cycle date, YYYY-MM-DD. |
| `corridor` | string | Corridor code. MZN_ZAR is Mozambique to South Africa. |
| `cycleReturnPct` | number | Quoted cycle return. Unit: percent. This is an opportunity quote, not realised margin. |
| `lockHours` | number | Hours capital stays locked in this cycle. |
| `cutoff` | string | Vault cycle cut-off time. |
| `returnAt` | string | Vault return reference time. |
| `demandUsdc` | number | USDC demand for the cycle. Unit: USDC. |
| `openOfferUsdc` | number | USDC still offered and unfilled. Unit: USDC. |
| `filledUsdc` | number | USDC already filled. Unit: USDC. |
| `utilizationPct` | number | filledUsdc divided by demandUsdc, as a percent. |
| `status` | string | Status value. Meaning depends on the object: pairing active; proof published, unpublished, not_paid, delayed, partial or not_found; vault cycle open or settled; withdrawal processing, scheduled or paid; indicator observed, configured, unavailable or stale; assessment unassessed, empirical or unavailable. |
| `expectedMarginUsdc` | number \| null | Expected margin. Unit: USDC. Null when not published. |
| `realizedMarginUsdc` | number \| null | Realised margin. Unit: USDC. Null when not yet known. |
| `shortfallZar` | number \| null | Rand shortfall. Unit: ZAR. Null when none is published. |
| `usdZar` | number \| null | USD/ZAR rate used for the quote. Null when missing. |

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

| Field | Type | Required | Description |
|---|---|---|---|
| `ok` | boolean | optional | True when the call succeeded. |
| `spec` | string | optional | Data-spec path named by the catalog. |
| `riskConfigVersion` | string \| number | optional | Version of the published risk config. |
| `rows` | array | optional | Catalog rows. |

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

| Name | In | Type | Required | Description |
|---|---|---|---|---|
| `limit` | query | number | optional | Maximum number of float samples to return. Default 96. |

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

| Field | Type | Required | Description |
|---|---|---|---|
| `ok` | boolean | optional | True when the call succeeded. |
| `latest` | object \| null | optional | Latest sample, or null. |
| `series` | array | optional | Past samples. |
| `note` | string | optional | Handler note for this response. Read it with the payload. |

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

| Field | Type | Required | Description |
|---|---|---|---|
| `ok` | boolean | optional | True when the call succeeded. |
| `latest` | object \| null | optional | Latest sample, or null. |
| `eurobond` | object \| null | optional | Latest eurobond quote, or null. |
| `usdcPeg` | object \| null | optional | Latest USDC peg quote, or null. |
| `riskConfig` | object | optional | Published risk thresholds. |
| `note` | string | optional | Handler note for this response. Read it with the payload. |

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

| Field | Type | Required | Description |
|---|---|---|---|
| `address` | string | required | Solana wallet address. |
| `message` | string | optional | Message the wallet must sign. |
| `signature` | string | optional | Wallet signature of message. |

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

| Field | Type | Required | Description |
|---|---|---|---|
| `ok` | boolean | optional | True when the call succeeded. |
| `agentWallet` | string | optional | Registered agent Solana wallet. Null until register_agent_wallet succeeds. |
| `scopes` | array | optional | Access granted to this key. corridor.read is always present after pairing. vault.allocate appears after wallet approval and an active mandate. |
| `agent` | object | optional | Agent record after wallet registration. |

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

| Field | Type | Required | Description |
|---|---|---|---|
| `amountUsdc` | number | optional | USDC amount. Unit: USDC. |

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

| Field | Type | Required | Description |
|---|---|---|---|
| `ok` | boolean | optional | True when the call succeeded. |
| `supplyId` | string | optional | Deposit instruction id. |
| `reference` | string | optional | Solana Pay reference. |
| `treasury` | string | optional | Solana address that receives USDC deposits. |
| `mint` | string | optional | Native USDC mint on Solana. |
| `amountUsdc` | number \| null | optional | USDC amount. Unit: USDC. |
| `solanaPayUrl` | string | optional | Solana Pay URL for the deposit. |
| `note` | string | optional | Handler note for this response. Read it with the payload. |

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

| Field | Type | Required | Description |
|---|---|---|---|
| `amountUsdc` | number | optional | USDC amount. Unit: USDC. |
| `idempotencyKey` | string | optional | Key that makes this write safe to retry. The same key returns the same result. |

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

| Field | Type | Required | Description |
|---|---|---|---|
| `ok` | boolean | optional | True when the call succeeded. |
| `action` | string | optional | Write action that ran. |
| `offerId` | string | optional | Offer id. |
| `amountUsdc` | number | optional | USDC amount. Unit: USDC. |
| `mandate` | object | optional | Permissions or limits on this key. |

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

| Field | Type | Required | Description |
|---|---|---|---|
| `amountUsdc` | number | optional | USDC amount. Unit: USDC. |
| `idempotencyKey` | string | optional | Key that makes this write safe to retry. The same key returns the same result. |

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

| Field | Type | Required | Description |
|---|---|---|---|
| `ok` | boolean | optional | True when the call succeeded. |
| `action` | string | optional | Write action that ran. |
| `cancelledUsdc` | number | optional | USDC released by cancelling offers. Unit: USDC. |
| `offerIds` | array | optional | Offer ids affected. |
| `mandate` | object | optional | Permissions or limits on this key. |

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

| Field | Type | Required | Description |
|---|---|---|---|
| `ok` | boolean | optional | True when the call succeeded. |
| `pending` | object \| null | optional | Open withdrawal, or null. |
| `recent` | array | optional | Recent withdrawals. |
| `note` | string | optional | Handler note for this response. Read it with the payload. |

##### `pending`

| Field | Type | Description |
|---|---|---|
| `id` | string | Withdrawal id. |
| `amountUsdc` | number | USDC amount. Unit: USDC. |
| `status` | string | Withdrawal status. processing, scheduled or paid. |
| `expectedByMs` | number | Expected completion time, as Unix milliseconds. |
| `expectedByLabel` | string | Expected completion time, as a label. |
| `toWallet` | string | Destination wallet. Withdrawals return only to the registered wallet. |
| `createdAtMs` | number | When the row was created, as Unix milliseconds. |
| `paidAtMs` | number \| null | When this part was paid, as Unix milliseconds. Null if unpaid. |
| `txHash` | string \| null | Solana transaction hash. Null until the withdrawal is paid. |

##### `recent`

| Field | Type | Description |
|---|---|---|
| `id` | string | Withdrawal id. |
| `amountUsdc` | number | USDC amount. Unit: USDC. |
| `status` | string | Withdrawal status. processing, scheduled or paid. |
| `expectedByMs` | number | Expected completion time, as Unix milliseconds. |
| `expectedByLabel` | string | Expected completion time, as a label. |
| `toWallet` | string | Destination wallet. Withdrawals return only to the registered wallet. |
| `createdAtMs` | number | When the row was created, as Unix milliseconds. |
| `paidAtMs` | number \| null | When this part was paid, as Unix milliseconds. Null if unpaid. |
| `txHash` | string \| null | Solana transaction hash. Null until the withdrawal is paid. |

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

| Field | Type | Required | Description |
|---|---|---|---|
| `amountUsdc` | number | optional | USDC amount. Unit: USDC. |
| `idempotencyKey` | string | optional | Key that makes this write safe to retry. The same key returns the same result. |
| `message` | string | optional | Message the wallet must sign. |
| `signature` | string | optional | Wallet signature of message. |
| `address` | string | optional | Solana wallet address. |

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

| Field | Type | Required | Description |
|---|---|---|---|
| `ok` | boolean | optional | True when the call succeeded. |
| `action` | string | optional | Write action that ran. |
| `withdrawalId` | string | optional | Withdrawal id. |
| `amountUsdc` | number | optional | USDC amount. Unit: USDC. |
| `status` | string | optional | Status value. Meaning depends on the object: pairing active; proof published, unpublished, not_paid, delayed, partial or not_found; vault cycle open or settled; withdrawal processing, scheduled or paid; indicator observed, configured, unavailable or stale; assessment unassessed, empirical or unavailable. |
| `expectedByMs` | number | optional | Expected completion time, as Unix milliseconds. |
| `toWallet` | string | optional | Destination wallet. Withdrawals return only to the registered wallet. |
| `expectedByLabel` | string | optional | Expected completion time, as a label. |
| `mandate` | object | optional | Permissions or limits on this key. |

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

| Name | In | Type | Required | Description |
|---|---|---|---|---|
| `id` | path | string | required | Withdrawal id. |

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

| Field | Type | Required | Description |
|---|---|---|---|
| `ok` | boolean | optional | True when the call succeeded. |
| `withdrawal` | object | optional | Withdrawal rules, or the withdrawal record. |

##### `withdrawal`

| Field | Type | Description |
|---|---|---|
| `id` | string | Withdrawal id. |
| `amountUsdc` | number | USDC amount. Unit: USDC. |
| `status` | string | Withdrawal status. processing, scheduled or paid. |
| `expectedByMs` | number | Expected completion time, as Unix milliseconds. |
| `expectedByLabel` | string | Expected completion time, as a label. |
| `toWallet` | string | Destination wallet. Withdrawals return only to the registered wallet. |
| `createdAtMs` | number | When the row was created, as Unix milliseconds. |
| `paidAtMs` | number \| null | When this part was paid, as Unix milliseconds. Null if unpaid. |
| `txHash` | string \| null | Solana transaction hash. Null until the withdrawal is paid. |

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

