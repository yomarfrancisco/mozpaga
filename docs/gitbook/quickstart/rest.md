# Quickstart: REST

Same pairing as MCP. Prefer Bearer auth.

## Pair

```bash
curl -sS -X POST https://www.mozpaga.xyz/api/paga/pair \
  -H 'content-type: application/json' \
  -d '{"code":"ABCD-EFGH","name":"Cursor"}'
```

Expected response, shortened:

```json
{
  "ok": true,
  "api_key": "paga_…",
  "scopes": ["corridor.read"]
}
```

Aliases: `POST /api/desk/pair` (same backend family).

## Desk

Base: `https://www.mozpaga.xyz/api/desk`

```bash
export PAGA_API_KEY='paga_…'

curl -sS -X POST https://www.mozpaga.xyz/api/desk/get_rates \
  -H 'content-type: application/json' \
  -H "authorization: Bearer $PAGA_API_KEY" \
  -d '{}'
```

Expected response, shortened, using the sandbox quote. A live call returns the current sell rate in the same fields:

```json
{
  "ok": true,
  "corridor": "MZN_ZAR",
  "sellRateMZNperZAR": 4.25,
  "sellRateDisplay": "4.25 Mt/R"
}
```

```bash
curl -sS -X POST https://www.mozpaga.xyz/api/desk/get_calendar \
  -H 'content-type: application/json' \
  -H "authorization: Bearer $PAGA_API_KEY" \
  -d '{}'

# ChatGPT Actions style (api_key in body) also works:
curl -sS -X POST https://www.mozpaga.xyz/api/desk/get_payments \
  -H 'content-type: application/json' \
  -d "{\"api_key\":\"$PAGA_API_KEY\"}"

curl -sS -X POST https://www.mozpaga.xyz/api/desk/get_events \
  -H 'content-type: application/json' \
  -H "authorization: Bearer $PAGA_API_KEY" \
  -d '{}'
```

OpenAPI: `https://www.mozpaga.xyz/api/desk/openapi`

## Vault

Base: `https://www.mozpaga.xyz/api/vault/rest/v1`

```bash
export PAGA_API_KEY='paga_…'

curl -sS https://www.mozpaga.xyz/api/vault/rest/v1/mandate \
  -H "authorization: Bearer $PAGA_API_KEY"

curl -sS -X POST https://www.mozpaga.xyz/api/vault/rest/v1/deposit-instructions \
  -H "authorization: Bearer $PAGA_API_KEY" \
  -H 'content-type: application/json' \
  -H 'idempotency-key: dep-1' \
  -d '{"amountUsdc":100}'
```

OpenAPI: `https://www.mozpaga.xyz/api/vault/rest/v1/openapi.json`

> Vault allocate routes require the `vault.allocate` scope. See [Pairing and scopes](../pairing-and-scopes.md).

## Revoke

Keys last until you revoke them. Disconnect in the app, or revoke from your backend. The old key then returns `401`.

```bash
curl -sS -X POST https://www.mozpaga.xyz/api/paga/revoke \
  -H "authorization: Bearer $PAGA_API_KEY"
```

Expected response:

```json
{
  "ok": true,
  "revoked": true
}
```

To replace a key, the owner rotates it while signed in. A key cannot rotate itself.
