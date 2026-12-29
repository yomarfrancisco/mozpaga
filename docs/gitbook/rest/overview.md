# REST overview

There is no official SDK. Use REST or MCP.

## API base URLs

| API | Base |
|---|---|
| Desk | `https://www.mozpaga.xyz/api/desk` |
| Vault | `https://www.mozpaga.xyz/api/vault/rest/v1` |
| Pair (unified) | `https://www.mozpaga.xyz/api/paga/pair` |
| Sandbox | `https://www.mozpaga.xyz/api/sandbox` |
| Revoke | `https://www.mozpaga.xyz/api/paga/revoke` |
| Rotate | `https://www.mozpaga.xyz/api/paga/rotate` |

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

Non-2xx with JSON body where implemented. **401/403** → missing scope or revoked key. See [Errors, limits and versioning](../errors-and-ops.md).

## Pagination

Vault list tools take `limit` where noted. Desk `get_payments` returns every payment journey for the pairing. Desk `get_calendar` publishes release times and committed holiday lists; optional `year` filters to one published year. Desk `get_events` is a cursor-based settlement feed: start each poll with no cursor, then pass `nextCursor` while `hasMore` is true, and `limit` from 1 to 50. Keep the event ids you have already handled.

## Rate limits

Production desk, vault and MCP handlers do not enforce an application numeric rate limit. There is no published production numeric rate limit. Public handlers record anonymised usage aggregates and do not reject traffic for volume. Those aggregates are not yet an adequate sample for numeric limits. The sandbox allows 60 requests per minute per client IP on each server instance. Retry with backoff on 5xx, and send `Idempotency-Key` on writes.

## Versioning

Desk OpenAPI is version `1.0.0`. Vault REST is under `/api/vault/rest/v1`. Additive fields may appear without a path change. Removing or renaming a documented field, changing a documented status meaning, or changing authentication is a breaking change and is recorded in the [changelog](../changelog.md). Clients should ignore unknown fields.

## Deprecation and sunset

Planned breaking changes to supported production APIs have a minimum 90-calendar-day notice, except where security, regulatory compliance, fraud prevention or financial integrity requires a faster change. No production sunset date is currently published. See [Errors, limits and versioning](../errors-and-ops.md#deprecation-and-sunset).
