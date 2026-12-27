# Errors, test mode, status

## Errors

| Class | Typical meaning |
|---|---|
| 401 / unauthorized | Missing/invalid/revoked `api_key` |
| 403 / forbidden | Scope missing (e.g. vault tool without `vault.allocate`) |
| 4xx validation | Bad SIWS, amounts, idempotency replay conflicts |
| 5xx | Retry with backoff; use Idempotency-Key on writes |

There is no single published error-code table. Read the HTTP status and JSON body from the route you called.

## Idempotency

Vault POSTs: `Idempotency-Key` header (and/or body field where tools accept `idempotencyKey`).

## Rate limits

There are no published numeric rate limits. Retry with backoff on 5xx, and send `Idempotency-Key` on writes.

## Sandbox / test mode

There is no public sandbox. Use read-only tools against the live corridor.

## Status page

There is no public status page. Email `hello@mozpaga.xyz` for incidents.
