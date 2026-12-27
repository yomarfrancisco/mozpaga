# REST overview

## Bases

| API | Base |
|---|---|
| Desk | `https://www.mozpaga.xyz/api/desk` |
| Vault | `https://www.mozpaga.xyz/api/vault/rest/v1` |
| Pair (unified) | `https://www.mozpaga.xyz/api/paga/pair` |

## Auth

```http
Authorization: Bearer paga_…
```

Desk also accepts `"api_key"` in JSON body (ChatGPT Actions).

## Idempotency

On vault **POST** writes, send:

```http
Idempotency-Key: <unique string>
```

## OpenAPI

- Desk: `https://www.mozpaga.xyz/api/desk/openapi`
- Vault: `https://www.mozpaga.xyz/api/vault/rest/v1/openapi.json`

The [desk](desk.md) and [vault](vault.md) references are generated from those documents.

## Errors

Non-2xx with JSON body where implemented. **401/403** → missing scope or revoked key. There is no consolidated error catalogue. Read the status and JSON body from the route you called.

## Pagination

Vault list tools take `limit` where noted. Desk `get_payments` returns a curated operator snapshot. There is no cursor pagination API.

## Rate limits

There are no published numeric rate limits. Retry with backoff on 5xx, and send `Idempotency-Key` on writes.

## Versioning

Vault paths are under `/rest/v1`. There is no formal breaking-change policy. Watch the [changelog](../changelog.md).
