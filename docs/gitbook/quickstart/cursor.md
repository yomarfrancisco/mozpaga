# Quickstart: Cursor

Time: a few minutes. Always use **`www.mozpaga.xyz`** — do not call `*.cloudfunctions.net` first.

## 1. Create a pairing

1. Sign in at [mozpaga.xyz](https://www.mozpaga.xyz).
2. Open **Routing** or **Phantom**.
3. Tap the header **spark** → **Connect Cursor** → **Copy prompt**.
4. Paste the prompt into Cursor.

The prompt includes the MCP URL and a one-time code (expires in **15 minutes**).

## 2. Register MCP (if Cursor asks)

- MCP URL: `https://www.mozpaga.xyz/api/paga/mcp`
- Auth: none for `pair`; then **Bearer** `api_key`

## 3. Pair

Cursor should call the `pair` tool (or you can curl):

```bash
curl -sS -X POST https://www.mozpaga.xyz/api/paga/pair \
  -H 'content-type: application/json' \
  -d '{"code":"YOUR-CODE","name":"Cursor"}'
```

Expected response, shortened:

```json
{
  "ok": true,
  "api_key": "paga_…",
  "scopes": ["corridor.read"]
}
```

Save `api_key` from the response. Scopes include `corridor.read`. `vault.allocate` appears only after wallet + mandate unlock.

## 4. First calls

```bash
export PAGA_API_KEY='paga_…'

# Rates (same payload as MCP get_rates)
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

Or MCP `tools/call` → `get_rates`.

## Hosts tested

Cursor, OpenClaw, Claude Code (same prompt/MCP). Claude also has a **public OAuth** read-only connector: `https://www.mozpaga.xyz/api/desk/public/mcp` — corridor reads only.

## Next

- Watch a payment: [Build a settlement monitoring agent](../guides/monitor-settlement.md)
- Unlock capital: [Build a settlement capital agent](../guides/build-capital-agent.md)
- Full tool list: [MCP tools](../mcp/tools.md)
