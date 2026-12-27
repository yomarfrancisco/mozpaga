# Changelog

## 2026-12-27

- Developer documentation rewritten for agents and API consumers.
- Settlement, capital-agent and local replay guides added.
- Desk and vault OpenAPI documents now include request, response and error shapes.
- REST reference generated from those OpenAPI documents.

## 2026-12-09

- Developer documentation published at docs.mozpaga.xyz.
- Corridor sell margin set to **12% above base cost** (sell = mid × 1.176).
- Agent connect sheets Cursor-only; header spark/avatar journey.

## Earlier (product)

- Unified MCP `/api/paga/mcp` + `/api/paga/pair` with `corridor.read` / `vault.allocate`.
- Vault facility return rule: 40% of vault-attributable margin on used capital (see facility definition).
