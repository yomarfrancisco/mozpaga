# Errors, test mode, status

## Errors

| HTTP | `error` | Meaning |
|---|---|---|
| 401 | `Missing Bearer token` | No `Authorization` header |
| 401 | `Invalid agent key` | Unknown `api_key` |
| 401 | `Agent key revoked` | Key document is revoked |
| 401 | `Invalid token` | Owner session token is missing or invalid |
| 401 | `unauthorized` | ChatGPT Actions auth failure |
| 400 | `pairing code required` | Pair body has no code |
| 400 | `Invalid or used pairing code` | Code is unknown or already used |
| 400 | `Pairing code expired` | Code is older than 15 minutes |
| 400 | `paymentReference required` | `get_proof` body has no `paymentReference` |
| 400 | `partNo must be a positive integer` | `get_proof` `partNo` is not a positive integer |
| 400 | `cursor is invalid` | `get_events` `cursor` is not a cursor from a previous page |
| 400 | `limit must be an integer from 1 to 50` | `get_events` `limit` is outside 1 to 50 |
| 400 | `year is not published` | `get_calendar` `year` is not a committed calendar year |
| 400 | `Unknown tool` | Desk REST path is not a tool |
| 500 | `Settlement events unavailable` | `get_events` could not read this pairing’s journeys |
| 403 | `Mandate does not allow reading rates` | Desk mandate blocks `get_rates` or `get_calendar` |
| 403 | `Mandate does not allow reading payments` | Desk mandate blocks payments or proofs |
| 403 | `Mandate does not allow split payouts` | Agent keys cannot split payouts |
| 403 | `Rotate requires a signed-in owner session` | Rotate was called with an `api_key` |
| 403 | `Confirm a fresh SMS code first` | Rotate needs the account-page SMS step-up |
| 403 | `Account is not an approved operator yet` | Owner account is not approved |
| 404 | `Not found` | Unknown ChatGPT Actions path |
| 404 | `Withdrawal not found` | Vault withdrawal id is unknown |
| 405 | `Method not allowed` | Wrong HTTP method |
| 429 | `Sandbox rate limit exceeded` | Client IP exceeded 60 sandbox requests in one minute on that server instance |
| 502 | `Desk tool proxy unavailable` | Public desk proxy could not reach the handler |
| 503 | `Desk routing AI is disabled` | Desk routing is switched off |

MCP scope failures stay HTTP 200 with JSON-RPC `isError: true`. Read the HTTP status and JSON body from the route you called.

## Idempotency

Vault POSTs: `Idempotency-Key` header (and/or body field where tools accept `idempotencyKey`).

## Rate limits

Production desk, vault and MCP handlers do not enforce an application numeric rate limit. There is no published production numeric rate limit. Current production protections are Bearer authentication, 15-minute pairing codes, scope checks, owner-session plus fresh SMS for rotate, vault write idempotency, and the Vercel and Firebase hosting layers. Retry with backoff on 5xx, and send `Idempotency-Key` on writes.

Public production handlers record anonymised usage aggregates: endpoint, HTTP status, latency, and a SHA-256 hash prefix of the credential. Raw API keys, wallet signatures, request bodies and customer financial fields are not stored in those aggregates. The measurement does not reject traffic. Sandbox traffic is excluded from the production sample. Numeric production limits will be reviewed only after representative telemetry exists. Thirty days alone is not enough if the sample is inadequate. Review the aggregates with `pnpm exec tsx functions/scripts/reviewApiUsage.ts`.

The sandbox enforces 60 requests per minute per client IP on each server instance and returns HTTP 429 with `Retry-After: 60` when that cap is exceeded. The shared demonstration key does not pool developers onto one allowance. The counter is held in memory, so it is a demo protection rather than a global quota.

## Versioning

Desk OpenAPI is version `1.0.0`. Vault REST is under `/api/vault/rest/v1`. Additive fields may appear without a path change. Removing or renaming a documented field, changing a documented status meaning, or changing authentication is a breaking change and is recorded in the [changelog](changelog.md). Clients should ignore unknown fields.

## Deprecation and sunset

Supported production interfaces are the published desk REST API, vault REST `/api/vault/rest/v1`, unified MCP `/api/paga/mcp`, and the documented authentication contracts.

A planned breaking change to a supported production REST endpoint, MCP tool, published request or response field, documented status value, authentication or authorisation contract, or versioned interface is announced at least **90 calendar days** before the sunset date.

Exceptions are allowed only when a faster change is necessary for security, regulatory compliance, fraud prevention or financial integrity. An exception is recorded with the announcement.

The sandbox is not a supported production interface. Sandbox behaviour may change without a production sunset window. No experimental production surface is currently published.

Developers discover a deprecation from:

- the [changelog](changelog.md)
- this page
- the generated REST and MCP references
- the published OpenAPI documents
- `Deprecation` and, when a sunset date exists, `Sunset` HTTP headers, with a `Link` to the migration note

`Sunset` is sent only when a sunset date is published. No production interface currently has a published sunset date. `split_payout` remains unavailable to agent keys. That is an authorisation rule, not a sunset.

Legacy MCP URLs `/api/desk/mcp` and `/api/vault/mcp` remain supported aliases of `/api/paga/mcp`. Legacy MCP `POST {"tool":"…"}` still works. Prefer JSON-RPC.

## Sandbox / test mode

The public sandbox is at [Try the sandbox](quickstart/sandbox.md). Pair with code `SANDBOX`. All sandbox data is synthetic. Live corridor tools still use a production pairing.

## Status page

A public infrastructure status page is implemented at `/status`, with JSON at `GET /api/status`. It is not yet the live production page. The preferred host is `status.mozpaga.xyz` once that domain is attached to the application. Until the page is deployed and verified, email `hello@mozpaga.xyz` for incidents.

The page reports infrastructure checks for the application, desk REST, MCP, settlement engine, vault services, public proof verification and developer documentation. A component is not marked operational merely because a homepage returns HTTP 200. Missing or stale monitoring is `unknown` or `degraded`.

The page does not report bank liquidity, settlement windows, holidays, compliance holds or corridor constraints. It publishes no uptime percentage, SLA or recovery commitment. History starts when snapshots are first stored.

The status page is served by the same application. A full application outage can also make the page unavailable.
