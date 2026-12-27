# Changelog

## 2026-12-27

- Developer documentation rewritten for agents and API consumers.
- Settlement, capital-agent and local replay guides added.
- Desk and vault OpenAPI documents now include request, response and error shapes.
- REST reference generated from those OpenAPI documents.
- REST operations now include complete synthetic JSON examples.
- MCP tools reference generated from the unified catalog, with JSON-RPC envelopes.
- Settlement monitoring tutorial added.
- `get_cycle_risk` now returns `assessment`, so agents can distinguish a default risk split from an empirical one.
- `get_cycle_risk` no longer publishes placeholder probabilities or a `low` risk level. `risk` is `null`, `level` is `unassessed`, and observed `indicators` are included. Cycle rows are accounting records, not capital-return performance.
- Pay-in recognition now matches the monitored `paymentReference` to a journey. `lastPayIn` is recent account activity only.
- Capital-agent tutorial includes a labelled illustrative provider-allocation example.
- `get_proof` reads already published payout proofs for the paired account by `paymentReference` and optional `partNo`.

## 2026-12-09

- Developer documentation published at docs.mozpaga.xyz.
- Corridor sell margin set to **12% above base cost** (sell = mid × 1.176).
- Agent connect sheets are Cursor-only. The header spark starts the pairing journey.

## Earlier (product)

- Unified MCP `/api/paga/mcp` + `/api/paga/pair` with `corridor.read` / `vault.allocate`.
- Vault facility return rule: 40% of vault-attributable margin on used capital (see facility definition).
