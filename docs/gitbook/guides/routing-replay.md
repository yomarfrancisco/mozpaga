# Routing replay

A R22 000 payment. After R10 000 settles, new bank evidence arrives and the engine allocates the outstanding R12 000 again.

This page is the recorded synthetic routing replay for `SANDBOX-REF`. Every number comes from `GET /api/sandbox/scenario`. The live belief filter and allocator ran on synthetic bank routes `ROUTE_NORTH` and `ROUTE_SOUTH`. It is not live settlement, not a live path score, and not a production bank instruction.

```bash
curl -sS https://www.mozpaga.xyz/api/sandbox/scenario
```

<!-- routing-replay -->

## Stages

1. **Accepted.** The synthetic invoice is funded and accepted.
2. **Initial split.** The allocator splits R22 000 across the two synthetic bank routes: R14 000 on `ROUTE_NORTH` and R8 000 on `ROUTE_SOUTH`.
3. **Partial settlement.** The first R10 000 landed. R12 000 remained outstanding.
4. **New evidence.** `ROUTE_NORTH` delivered the first part, then later attempts on that route declined for liquidity.
5. **Reallocation.** After two liquidity declines on North, PAGA redirects R7 000 of the remaining R12 000 to South. Without the new evidence, the allocator would place all R12 000 on `ROUTE_NORTH`. After the evidence it places R5 000 on `ROUTE_NORTH` and R7 000 on `ROUTE_SOUTH`. That is 58.3% of the outstanding payment redirected.
6. **Complete.** The recorded replay completes the remaining parts and publishes a proof for each paid part.

The current sandbox snapshot in `get_payments` still shows `SANDBOX-REF` at the partial stage. Follow [Try the sandbox](../quickstart/sandbox.md) for the current payment state, and [`get_proof`](/docs/rest/desk/get_proof) for the published first-part proof `SANDBOX-PROOF-1`.

A decline lowers the amount a route can still carry. It does not remove the route.
