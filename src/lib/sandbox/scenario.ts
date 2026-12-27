/**
 * Recorded public output of the synthetic routing replay.
 * functions/src/engine/sandboxRoutingScenario.ts regenerates the same stages.
 */

export const sandboxRoutingScenario = {
  ok: true,
  sandbox: true,
  kind: 'simulated_replay',
  paymentReference: 'SANDBOX-REF',
  liveExecution: false,
  note:
    'Deterministic synthetic replay. The live belief filter and allocator ran on made-up routes. This is not live settlement, not a live path score, and not a production bank instruction.',
  stages: [
    {
      id: 'accepted',
      title: 'Funded payment accepted',
      paymentReference: 'SANDBOX-REF',
      totalZar: 22000,
      recordedOutcome: 'The synthetic invoice is funded and accepted.',
    },
    {
      id: 'initial_allocation',
      title: 'Initial allocation across eligible routes',
      paymentReference: 'SANDBOX-REF',
      allocation: [
        { route: 'ROUTE_NORTH', amountZar: 14000 },
        { route: 'ROUTE_SOUTH', amountZar: 8000 },
      ],
      simulatedDecision: true,
      recordedOutcome: 'The allocator split the obligation across the two synthetic routes.',
    },
    {
      id: 'partial_settlement',
      title: 'Partial settlement',
      paymentReference: 'SANDBOX-REF',
      paidZar: 10000,
      remainingZar: 12000,
      recordedOutcome: 'The first R10 000 landed. R12 000 remained outstanding.',
    },
    {
      id: 'new_evidence',
      title: 'New evidence updates available capacity',
      paymentReference: 'SANDBOX-REF',
      evidence: [
        { route: 'ROUTE_NORTH', outcome: 'delivered', amountZar: 10000 },
        { route: 'ROUTE_NORTH', outcome: 'declined', cause: 'liquidity', amountZar: 7000 },
        { route: 'ROUTE_NORTH', outcome: 'declined', cause: 'liquidity', amountZar: 5000 },
      ],
      recordedOutcome:
        'ROUTE_NORTH delivered the first part, then later attempts on that route declined for liquidity. That evidence updates the capacity belief used by the next allocation.',
    },
    {
      id: 'reallocation',
      title: 'Outstanding amount reallocated',
      paymentReference: 'SANDBOX-REF',
      previousAllocation: [
        { route: 'ROUTE_NORTH', amountZar: 14000 },
        { route: 'ROUTE_SOUTH', amountZar: 8000 },
      ],
      allocation: [
        { route: 'ROUTE_NORTH', amountZar: 5000 },
        { route: 'ROUTE_SOUTH', amountZar: 7000 },
      ],
      simulatedDecision: true,
      recordedOutcome: 'The allocator placed the outstanding R12 000 again after the new evidence.',
    },
    {
      id: 'completed',
      title: 'Completion and published proofs',
      paymentReference: 'SANDBOX-REF',
      complete: true,
      proofs: [
        { id: 'SANDBOX-PROOF-1', partNo: 1, partTotal: 3, amountZar: 10000 },
        { id: 'SANDBOX-PROOF-2', partNo: 2, partTotal: 3, amountZar: 7000 },
        { id: 'SANDBOX-PROOF-3', partNo: 3, partTotal: 3, amountZar: 5000 },
      ],
      recordedOutcome:
        'The recorded replay completes the remaining parts and publishes a proof for each paid part. The live sandbox snapshot in get_payments still shows SANDBOX-REF at the partial stage.',
    },
  ],
} as const
