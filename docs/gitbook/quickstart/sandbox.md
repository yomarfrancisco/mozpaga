# Try the sandbox

The sandbox is a public, synthetic copy of the desk and vault APIs. It needs no sign-up, no pairing from the app, and no capital. Nothing here moves live money.

Pairing code: `SANDBOX`  
Sandbox key: `sandbox_demo`

`get_payments` returns the current sandbox snapshot. `GET /api/sandbox/scenario` returns a recorded routing replay of the same payment reference, including the chance that each considered split lands. `GET /api/sandbox/scenario?payment=SANDBOX-WIDE` returns the recorded R600 000 replay.

## Two-minute path

### 1. Pair

```bash
curl -sS -X POST https://www.mozpaga.xyz/api/sandbox/pair \
  -H 'content-type: application/json' \
  -d '{"code":"SANDBOX","name":"Cursor"}'
```

Expected response, shortened:

```json
{
  "ok": true,
  "api_key": "sandbox_demo",
  "scopes": ["corridor.read", "vault.allocate"]
}
```

The response includes `api_key: sandbox_demo`. Sandbox pairing includes `vault.allocate` so capital reads work without a wallet signature.

### 2. Inspect the funded invoice

```bash
export PAGA_SANDBOX_KEY='sandbox_demo'

curl -sS -X POST https://www.mozpaga.xyz/api/sandbox/desk/get_payments \
  -H 'content-type: application/json' \
  -H "authorization: Bearer $PAGA_SANDBOX_KEY" \
  -d '{}'
```

Expected response, shortened:

```json
{
  "ok": true,
  "journeys": [{
    "paymentReference": "SANDBOX-REF",
    "totalZar": 22000,
    "paidZar": 10000,
    "remainingZar": 12000,
    "complete": false
  }]
}
```

Read `journeys[]`. `SANDBOX-REF` is the open invoice. `SANDBOX-DONE` is complete.

Published release times and committed holiday lists:

```bash
curl -sS -X POST https://www.mozpaga.xyz/api/sandbox/desk/get_calendar \
  -H 'content-type: application/json' \
  -H "authorization: Bearer $PAGA_SANDBOX_KEY" \
  -d '{}'
```

Recorded events for the same journeys:

```bash
curl -sS -X POST https://www.mozpaga.xyz/api/sandbox/desk/get_events \
  -H 'content-type: application/json' \
  -H "authorization: Bearer $PAGA_SANDBOX_KEY" \
  -d '{"paymentReference":"SANDBOX-REF"}'
```

`SANDBOX-REF` events are acceptance, the first paid part, and the recorded move of part 2. `get_payments` remains the current snapshot.

### 3. Follow partial settlement

On `SANDBOX-REF`:

- part 1 is `paid` for R10 000
- part 2 is `moved` for R7 000
- part 3 is `planned` for R5 000

Those amounts and statuses are the current snapshot. They match `get_proof` and the public proof.

### 4. Retrieve the proof

```bash
curl -sS -X POST https://www.mozpaga.xyz/api/sandbox/desk/get_proof \
  -H 'content-type: application/json' \
  -H "authorization: Bearer $PAGA_SANDBOX_KEY" \
  -d '{"paymentReference":"SANDBOX-REF"}'
```

Expected response, shortened:

```json
{
  "ok": true,
  "paymentReference": "SANDBOX-REF",
  "status": "partial",
  "parts": [
    {"partNo": 1, "proofStatus": "published", "proof": {"id": "SANDBOX-PROOF-1"}},
    {"partNo": 2, "proofStatus": "delayed"},
    {"partNo": 3, "proofStatus": "not_paid"}
  ]
}
```

The lookup `status` is `partial`. Part 1 is `published` with `partTotal: 3`. Part 2 is `delayed` because the slot is `moved`. Part 3 is `not_paid`.

```bash
curl -sS "https://www.mozpaga.xyz/api/sandbox/public/payout-proof?id=SANDBOX-PROOF-1"
```

The public proof is part 1 of 3.

A `partNo: 2` query returns `status: delayed`. A `partNo: 3` query returns `status: not_paid`.

## Adaptive routing replay

```bash
curl -sS https://www.mozpaga.xyz/api/sandbox/scenario
curl -sS "https://www.mozpaga.xyz/api/sandbox/scenario?payment=SANDBOX-WIDE"
```

Expected response, shortened, for `SANDBOX-REF`:

```json
{
  "ok": true,
  "paymentReference": "SANDBOX-REF",
  "liveExecution": false,
  "stages": ["accepted", "initial_allocation", "partial_settlement", "new_evidence", "reallocation", "completed"]
}
```

<!-- routing-replay -->

This is a deterministic synthetic replay. The live belief filter and allocator ran on synthetic bank routes `ROUTE_NORTH` and `ROUTE_SOUTH`. It is not live settlement, not a live path score, and not a production bank instruction.

Follow `SANDBOX-REF` through the stages:

1. The funded payment is accepted.
2. The allocator splits R22 000 across the two synthetic bank routes: R14 000 on `ROUTE_NORTH` and R8 000 on `ROUTE_SOUTH`.
3. The first R10 000 lands. R12 000 remains outstanding.
4. Later attempts on `ROUTE_NORTH` decline for liquidity. Delivery of the first part records that the route completed a payment. A liquidity decline says the route could not take that later amount in the same cycle. The R7 000 decline is the observation that changes the capacity belief. The later R5 000 decline does not move the next allocation further.
5. The outstanding R12 000 is allocated again. It is not the unused remainder of the first split. Without the new evidence, the allocator would place all R12 000 on `ROUTE_NORTH`. After the evidence, it redistributes the outstanding R12 000 across eligible routes: R5 000 on `ROUTE_NORTH` and R7 000 on `ROUTE_SOUTH`.
6. The recorded replay completes the remaining parts and names a proof for each paid part.

The next allocation uses the updated belief after capacity is predicted forward one cycle. A decline lowers the amount a route can still carry. It does not remove the route. `ROUTE_SOUTH` does not take the full remainder, so the updated split still uses a smaller amount on `ROUTE_NORTH`.

Read `allocationWithoutNewEvidence` beside `allocation` on the reallocation stage. That comparison is the effect of the new settlement evidence.

`get_payments` still shows the current snapshot at the partial stage. The replay is the recorded history of how the allocation changed.

Bank liquidity is the hidden capacity those routes can deliver. Proprietary float is PAGA working capital for concurrent settlement. Residual USDC is optional vault capital when demand exceeds desk capacity.

## Settlement agent over MCP

```bash
curl -sS -X POST https://www.mozpaga.xyz/api/sandbox/mcp \
  -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{}}'

curl -sS -X POST https://www.mozpaga.xyz/api/sandbox/mcp \
  -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/list","params":{}}'

curl -sS -X POST https://www.mozpaga.xyz/api/sandbox/mcp \
  -H "authorization: Bearer $PAGA_SANDBOX_KEY" \
  -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":3,"method":"tools/list","params":{}}'

curl -sS -X POST https://www.mozpaga.xyz/api/sandbox/mcp \
  -H "authorization: Bearer $PAGA_SANDBOX_KEY" \
  -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":4,"method":"tools/call","params":{"name":"get_payments","arguments":{}}}'

curl -sS -X POST https://www.mozpaga.xyz/api/sandbox/mcp \
  -H "authorization: Bearer $PAGA_SANDBOX_KEY" \
  -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":5,"method":"tools/call","params":{"name":"get_proof","arguments":{"paymentReference":"SANDBOX-REF"}}}'
```

Without a key, `tools/list` shows `pair` and the corridor tools. Once authenticated with the sandbox key, vault tools appear. Read the journey from `result.structuredContent.journeys`. `SANDBOX-REF` is incomplete: R10 000 paid, R12 000 remaining. Then read the published first-part proof from `get_proof`. REST and MCP return the same handler JSON; MCP wraps it.

## Capital agent

These reads are synthetic. They do not require a wallet signature or live capital.

```bash
curl -sS https://www.mozpaga.xyz/api/sandbox/vault/rest/v1/capacity \
  -H "authorization: Bearer $PAGA_SANDBOX_KEY"
```

Expected response, shortened:

```json
{
  "ok": true,
  "sandbox": true,
  "current": {
    "status": "open",
    "demandUsdc": 2000,
    "filledUsdc": 1500,
    "remainingDemandUsdc": 500
  }
}
```

```bash
curl -sS https://www.mozpaga.xyz/api/sandbox/vault/rest/v1/opportunity \
  -H "authorization: Bearer $PAGA_SANDBOX_KEY"

curl -sS https://www.mozpaga.xyz/api/sandbox/vault/rest/v1/cycle-risk \
  -H "authorization: Bearer $PAGA_SANDBOX_KEY"

curl -sS https://www.mozpaga.xyz/api/sandbox/vault/rest/v1/position \
  -H "authorization: Bearer $PAGA_SANDBOX_KEY"

curl -sS https://www.mozpaga.xyz/api/sandbox/vault/rest/v1/terms \
  -H "authorization: Bearer $PAGA_SANDBOX_KEY"
```

`get_capacity` and `get_opportunity` show synthetic cycle demand, fill and remaining residual USDC demand. `get_cycle_risk.risk` is `null` and `level` is `unassessed`. `assessment.empirical` is `false`. No calibrated delivery-risk model is published. Read `indicators` for observed operational data. An empirical assessment would set `assessment.empirical` to `true` and publish a calibrated `risk`; that is not available here.

`get_position` separates idle, offered and in-use USDC. Idle capital earns nothing. Providers participate only in realised net settlement margin attributable to deployed provider capital, at 40% of that slice. `cycleReturnPct` is an opportunity quote, not realised margin.

The same reads work over MCP once authenticated with the sandbox key: `get_capacity`, `get_cycle_risk`, `get_position`, `get_terms`.

## API base URLs

| | URL |
|---|---|
| Pair | `POST /api/sandbox/pair` |
| Desk REST | `POST /api/sandbox/desk/{tool}` |
| Vault REST | `/api/sandbox/vault/rest/v1` |
| MCP | `POST /api/sandbox/mcp` |
| Routing replay | `GET /api/sandbox/scenario` |
| Public proof | `GET /api/sandbox/public/payout-proof?id=` |

Sandbox writes return `sandbox: true` and do not move USDC.

## From sandbox to production

1. Use the sandbox to learn the payloads.
2. Pair from the app for live corridor reads. See [Connect with Cursor](cursor.md) or [REST with curl](rest.md).
3. Production vault writes still need an approved wallet, an active mandate and owner signatures.

## Limits

The sandbox allows 60 requests per minute per client IP on each server instance. The shared demonstration key does not pool developers onto one allowance. The counter is held in memory, so it is a demo protection rather than a global quota. Production handlers still do not enforce a numeric application rate limit. See [Errors, limits and versioning](../errors-and-ops.md).
