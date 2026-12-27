# Changelog

## 2026-12-27

- Developer documentation rewritten for agents and API consumers.
- Settlement, capital-agent and local replay guides added.
- Desk and vault OpenAPI documents now include request, response and error shapes.
- REST reference generated from those OpenAPI documents.
- REST operations now include complete synthetic JSON examples.
- MCP tools reference generated from the unified catalog, with JSON-RPC envelopes.
- Settlement monitoring tutorial added.

## 2026-12-09

- Developer documentation published at docs.mozpaga.xyz.
- Corridor sell margin set to **12% above base cost** (sell = mid × 1.176).
- Agent connect sheets are Cursor-only. The header spark starts the pairing journey.

## Earlier (product)

- Unified MCP `/api/paga/mcp` + `/api/paga/pair` with `corridor.read` / `vault.allocate`.
- Vault facility return rule: 40% of vault-attributable margin on used capital (see facility definition).
