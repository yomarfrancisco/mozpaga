# Pairing and scopes

## One MCP, one pairing

| | URL |
|---|---|
| MCP | `https://www.mozpaga.xyz/api/paga/mcp` |
| Pair | `https://www.mozpaga.xyz/api/paga/pair` |

Legacy aliases: `/api/desk/mcp`, `/api/vault/mcp` → unified server. Desk/vault REST twins remain.

## Scopes

| Scope | When |
|---|---|
| `corridor.read` | Every successful pair |
| `vault.allocate` | Approved **agent wallet** + **active** capital mandate + agent status `active` |

**Payouts:** never granted to agents.

## Upgrade

If the owner already has an active/paused pairing, **Copy prompt** returns an **upgrade prompt** (`upgraded: true`, no new code). Same `api_key`; re-fetch `tools/list` / `get_mandate`.

## Pairing code lifetime

**15 minutes** from creation.

## API key lifetime

API keys do not expire. They remain valid until revoked. Prefix `paga_…`.

## Revoke / disconnect

Disconnect in the app: **Disconnect** on Your agent sheet. That revokes the pairing. The header returns to the spark.

There is no public HTTP revoke endpoint.

## Rotate

There is no dedicated rotate endpoint. Revoke, then create a new pairing code and `pair` again.
