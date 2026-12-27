# Pairing and scopes

## One MCP, one pairing

| | URL |
|---|---|
| MCP | `https://www.mozpaga.xyz/api/paga/mcp` |
| Pair | `https://www.mozpaga.xyz/api/paga/pair` |

Legacy aliases `/api/desk/mcp` and `/api/vault/mcp` point at the unified server. Desk and vault REST remain available at `/api/desk` and `/api/vault/rest/v1`.

## Scopes

| Scope | When |
|---|---|
| `corridor.read` | Every successful pair |
| `vault.allocate` | Approved **agent wallet** + **active** capital mandate + agent status `active` |

**Payouts:** never granted to agents.

## From corridor.read to vault.allocate

1. **Pair.** `POST /api/paga/pair` or MCP `pair`. The key receives `corridor.read`. Save `api_key`.
2. **Discover tools.** Unauthenticated `tools/list` already shows `pair` and corridor tools, including `register_agent_wallet`. After pair, send the Bearer key and call `get_mandate`. `scopes` is `["corridor.read"]`.
3. **Register the wallet.** Call `register_agent_wallet` / `POST /api/vault/rest/v1/wallet/register`. The first call returns HTTP 200 with `needsSiws` and a challenge. The owner signs in the PAGA app with Phantom. Retry with `address`, `message` and `signature`.
4. **Owner authorises the mandate.** The owner sets limits in the app and approves them. There is no agent tool that activates the mandate.
5. **Confirm scopes.** Call desk `get_mandate` again. `vault.allocate` appears only when the wallet is approved, the capital mandate is active, and agent status is `active`.
6. **Re-fetch `tools/list`.** Vault allocate tools appear on the same key. No second pairing.

Vault REST `GET /mandate` can be called after pair. It returns the vault mandate, treasury and mint. MCP `get_mandate` returns the desk pairing payload. Read `scopes` from the desk payload.

## Upgrade

If the owner already has an active/paused pairing, **Copy prompt** returns an **upgrade prompt** (`upgraded: true`, no new code). Same `api_key`; re-fetch `tools/list` / `get_mandate`.

## Pairing code lifetime

**15 minutes** from creation.

## API key lifetime

API keys do not expire. They remain valid until revoked. Prefix `paga_…`.

## Revoke / disconnect

Disconnect in the app: **Disconnect** on Your agent sheet. That revokes the pairing. The header returns to the spark.

HTTP revoke:

```bash
curl -sS -X POST https://www.mozpaga.xyz/api/paga/revoke \
  -H "authorization: Bearer $PAGA_API_KEY"
```

A signed-in owner session token can also call the same endpoint. Revoke deletes every stored key for that pairing. After revoke, the old `api_key` returns 401.

## Rotate

Rotate issues a replacement `api_key` and revokes every previous key for that owner. It requires a signed-in owner session and the same fresh SMS confirmation as the account page. An `api_key` cannot rotate itself, mint a replacement, or widen scopes.

```bash
curl -sS -X POST https://www.mozpaga.xyz/api/paga/rotate \
  -H "authorization: Bearer $PAGA_OWNER_ID_TOKEN"
```

The response includes the new `api_key` once. Store it. The previous key stops working.
