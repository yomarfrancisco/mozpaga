# MCP overview

There is no official SDK. Use REST or MCP.

## Endpoint

`POST https://www.mozpaga.xyz/api/paga/mcp`

Sandbox MCP: `POST https://www.mozpaga.xyz/api/sandbox/mcp`. Pair with code `SANDBOX`. See [Try the sandbox](../quickstart/sandbox.md).

JSON-RPC MCP (`initialize`, `tools/list`, `tools/call`). Auth: none for `pair`; **Bearer `api_key`** thereafter.

REST returns the handler JSON directly. MCP wraps that JSON. Keep the two shapes distinct.

## Initialize

```bash
curl -sS -X POST https://www.mozpaga.xyz/api/paga/mcp \
  -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{}}'
```

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "protocolVersion": "2024-11-05",
    "capabilities": { "tools": { "listChanged": true } },
    "serverInfo": { "name": "paga-unified-agent", "version": "1.0.0" },
    "instructions": "PAGA one MCP for routing + Phantom. Pair once. Corridor reads always. USDC allocation tools appear when the key has vault.allocate (approved wallet + active mandate). Payouts disabled. Prefer Cursor, OpenClaw, or Claude. Payouts: R10 000 immediately; the rest at 09:00/11:00/13:00/15:00/17:00 SAST. When money lands, quote get_payments.journeys — not a 15:00 cut-off."
  }
}
```

## Discover tools

Without a key, `tools/list` shows `pair` and the corridor tools, including `register_agent_wallet`.

```bash
curl -sS -X POST https://www.mozpaga.xyz/api/paga/mcp \
  -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/list","params":{}}'
```

After pair, send `Authorization: Bearer $PAGA_API_KEY`. If the key still has only `corridor.read`, vault allocate tools stay hidden. After the owner registers a wallet and activates a capital mandate, re-fetch `tools/list`. The same key then includes `vault.allocate` tools.

| Stage | What the key can do | `tools/list` |
|---|---|---|
| Unpaired | `pair` | `pair` + corridor tools |
| Paired | Corridor reads and `register_agent_wallet` | Same corridor set |
| Wallet registered, owner signed | Still `corridor.read` until the mandate is active | Re-fetch after the owner approves |
| `vault.allocate` | Vault reads and writes | Corridor + vault allocate tools |

`GET /api/vault/rest/v1/mandate` is available after pair. MCP `get_mandate` is the desk pairing payload (`scopes`, `desk_mandate`, `vault_mandate`). Those are different responses.

## Call a tool

```bash
export PAGA_API_KEY='paga_…'

curl -sS -X POST https://www.mozpaga.xyz/api/paga/mcp \
  -H "authorization: Bearer $PAGA_API_KEY" \
  -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"get_payments","arguments":{}}}'
```

A successful tool call returns HTTP 200 with:

- `result.content[0].text` — stringified handler JSON
- `result.structuredContent` — the same handler JSON
- `result.isError` — `true` when the upstream HTTP status is 400 or higher
- `result._meta.httpStatus` and `result._meta.scopes`

## Failures and owner intervention

| Kind | What you see |
|---|---|
| Protocol error | JSON-RPC `error` (`-32602` missing tool name, `-32601` unknown method) |
| Authentication failure | MCP `result.isError: true`, `_meta.httpStatus: 401`, body such as `{ "error": "Missing Bearer token" }` |
| Tool not in scope | MCP `result.isError: true`, text body `Tool not available for this pairing scopes: …`. This is not an HTTP 403 envelope |
| REST/handler 403 | MCP `result.isError: true`, `_meta.httpStatus: 403` |
| Owner must sign | HTTP 200, `isError: false`, handler body `ok: false`, `needsSiws: true`, plus a SIWS `challenge`. The owner signs in the PAGA app |

`needsSiws` is an owner-intervention state. The agent waits for the owner to sign in the PAGA app.

## Transport notes

- Prefer mozpaga.xyz over Cloud Functions URLs (many hosts 403 CF).
- `tools/list` without auth shows pair + corridor tools; vault allocate tools appear when scoped.

## When to use MCP vs REST

| MCP | REST |
|---|---|
| Cursor / OpenClaw / Claude Code | Your servers, CI, Actions |

Same credentials. See [REST overview](../rest/overview.md) and [MCP tools](tools.md).

## Hosts tested

- **Cursor** (recommended in-app)
- **OpenClaw**
- **Claude Code**
- Claude **directory** OAuth MCP (read-only corridor): `/api/desk/public/mcp`
