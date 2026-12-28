# Docs v2 migration inventory

Internal working inventory for the documentation redesign. Not part of the published GitBook book.

Canonical sources remain:

- `docs/gitbook/*.md` and `SUMMARY.md`
- production handlers, OpenAPI documents, and the MCP catalogue
- sandbox fixtures and `GET /api/sandbox/scenario`
- generated REST/MCP reference pages

## Published pages and destinations

| Current URL | Source | Redesign destination | Notes |
|---|---|---|---|
| `/` | `README.md` + `DocsHome` | `/` | New homepage composition. Markdown homepage remains for agents. |
| `/quickstart/sandbox` | `quickstart/sandbox.md` | same | Replay visual upgraded in place. |
| `/quickstart/cursor` | `quickstart/cursor.md` | same | Becomes the three-step “Build with an AI agent” page. Existing Cursor pairing steps stay below. |
| `/quickstart/rest` | `quickstart/rest.md` | same | Restyled article. |
| `/guides/monitor-settlement` | `guides/monitor-settlement.md` | same | Sidebar: Monitor a payment. |
| `/guides/build-capital-agent` | `guides/build-capital-agent.md` | same | Kept under programmable capital. |
| `/guides/replay-settlement-cycle` | `guides/replay-settlement-cycle.md` | same | Distinct from the routing replay. |
| `/guides/routing-replay` | new `guides/routing-replay.md` | new | Dedicated routing-replay experience. Sandbox page keeps the embed. |
| `/pairing-and-scopes` | `pairing-and-scopes.md` | same | Sidebar: Mandates and scopes. |
| `/faq` | `faq.md` | same | |
| `/concepts/how-settlement-works` | same | same | |
| `/concepts/pay-in` | same | same | |
| `/concepts/parts-windows-routes` | same | same | |
| `/concepts/rates-and-fees` | same | same | |
| `/concepts/proof-of-payment` | same | same | Sidebar: Verify settlement. |
| `/concepts/mandate` | same | same | |
| `/concepts/vault-and-cycle` | same | same | |
| `/concepts/pag-rewards` | same | same | |
| `/payments-and-guarantees` | same | same | |
| `/vault-and-capital` | same | same | Sidebar: Allocate USDC. |
| `/mcp/overview` | same | same | |
| `/mcp/tools` | generated `mcp/tools.md` | same | Generated catalogue remains. Per-tool MCP pages were not added; REST operations have dedicated pages. |
| `/rest/overview` | same | same | |
| `/rest/desk` | generated `rest/desk.md` | same, plus `/rest/desk/{tool}` | Generated reference remains. |
| `/rest/vault` | generated `rest/vault.md` | same, plus `/rest/vault/{tool}` | Generated reference remains. |
| `/errors-and-ops` | same | same | |
| `/security-and-compliance` | same | same | |
| `/changelog` | same | same | |
| `/support` | same | same | |
| Research paper | external Zenodo | same | |
| GitHub | external repo | same | |

## Machine-readable resources

| Resource | Before | After |
|---|---|---|
| HTML pages | yes | yes, server-rendered |
| GitHub raw Markdown | yes | yes |
| `Accept: text/markdown` | no | yes |
| `/{page}.md` | no | yes |
| `/llms.txt` | 404 | generated index |
| `/llms-full.txt` | 404 | concatenated published Markdown |
| Desk OpenAPI | `/api/desk/openapi` | unchanged |
| Vault OpenAPI | `/api/vault/rest/v1/openapi.json` | unchanged |
| MCP | `/api/paga/mcp`, `/api/sandbox/mcp` | unchanged |
| Sandbox scenario | `/api/sandbox/scenario` | unchanged |
| Sitemap / robots | yes | includes new operation and replay URLs |

## Capabilities that must survive

- Pairing, scopes, mandates, SIWS owner signatures
- Desk REST: pair, get_rates, get_calendar, get_payments, get_events, get_proof, get_linked_banks, get_mandate, split_payout
- Vault REST operations listed in `VAULT_REST_OPERATIONS`
- MCP tools in `CORRIDOR_TOOLS` and `VAULT_ALLOCATE_TOOLS`
- Sandbox pair, desk, vault, MCP, public proof, recorded scenario
- Settlement calendar and event feed
- Proof retrieval and public `/v/{id}`
- Risk disclosures: `get_cycle_risk` remains unassessed
- 90-day deprecation policy, usage measurement, no published numeric production limits
- Security, compliance, regulatory wording
- Search, previous/next, heading anchors, generated examples
- `scripts/docsAccuracy.test.ts` and docs unit tests
