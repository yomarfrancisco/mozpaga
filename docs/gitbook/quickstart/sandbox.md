# Try the sandbox

The sandbox is a public, synthetic copy of the desk and vault APIs. It needs no sign-up, no pairing from the app, and no capital. Nothing here moves live money.

Pairing code: `SANDBOX`  
Sandbox key: `sandbox_demo`

## Two-minute path

### 1. Pair

```bash
curl -sS -X POST https://www.mozpaga.xyz/api/sandbox/pair \
  -H 'content-type: application/json' \
  -d '{"code":"SANDBOX","name":"Cursor"}'
```

The response includes `api_key: sandbox_demo`.

### 2. Inspect the funded invoice

```bash
export PAGA_SANDBOX_KEY='sandbox_demo'

curl -sS -X POST https://www.mozpaga.xyz/api/sandbox/desk/get_payments \
  -H 'content-type: application/json' \
  -H "authorization: Bearer $PAGA_SANDBOX_KEY" \
  -d '{}'
```

Read `journeys[]`. `SANDBOX-REF` is the open invoice. `SANDBOX-DONE` is complete.

### 3. Follow partial settlement and reallocation

On `SANDBOX-REF`:

- part 1 is `paid`
- part 2 is `moved` to the next release window
- part 3 is `planned`

`journeys[].routingDecision` is the synthetic routing record for that invoice.

### 4. Retrieve the proof

```bash
curl -sS -X POST https://www.mozpaga.xyz/api/sandbox/desk/get_proof \
  -H 'content-type: application/json' \
  -H "authorization: Bearer $PAGA_SANDBOX_KEY" \
  -d '{"paymentReference":"SANDBOX-REF"}'
```

Part 1 is `published`. The public proof is `GET https://www.mozpaga.xyz/api/sandbox/public/payout-proof?id=SANDBOX-PROOF-1`.

## Bases

| | URL |
|---|---|
| Pair | `POST /api/sandbox/pair` |
| Desk REST | `POST /api/sandbox/desk/{tool}` |
| Vault REST | `/api/sandbox/vault/rest/v1` |
| MCP | `POST /api/sandbox/mcp` |

Sandbox vault reads include `GET /cycle-risk`. `risk` is `null` and `level` is `unassessed`. Sandbox writes return `sandbox: true` and do not move USDC.

## Limits

The sandbox allows 60 requests per minute per sandbox key. Production handlers still do not enforce a numeric application rate limit. See [Errors, limits and versioning](../errors-and-ops.md).
