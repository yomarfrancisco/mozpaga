/**
 * Recorded public output of the synthetic routing replay.
 * functions/src/engine/sandboxRoutingScenario.ts regenerates the same stages.
 */

export const sandboxRoutingScenario = {
  ok: true,
  sandbox: true,
  kind: "simulated_replay",
  paymentReference: "SANDBOX-REF",
  liveExecution: false,
  note: "Deterministic synthetic replay. The live belief filter and allocator ran on synthetic bank routes. This is not live settlement, not a live path score, and not a production bank instruction.",
  stages: [
    {
      id: "accepted",
      title: "Funded payment accepted",
      paymentReference: "SANDBOX-REF",
      totalZar: 22000,
      recordedOutcome: "The synthetic invoice is funded and accepted."
    },
    {
      id: "initial_allocation",
      title: "Initial allocation across eligible routes",
      paymentReference: "SANDBOX-REF",
      allocation: [
        {
          route: "ROUTE_NORTH",
          amountZar: 14000
        },
        {
          route: "ROUTE_SOUTH",
          amountZar: 8000
        }
      ],
      simulatedDecision: true,
      recordedOutcome: "The allocator split the obligation across the two synthetic bank routes."
    },
    {
      id: "partial_settlement",
      title: "Partial settlement",
      paymentReference: "SANDBOX-REF",
      paidZar: 10000,
      remainingZar: 12000,
      recordedOutcome: "The first R10 000 landed. R12 000 remained outstanding."
    },
    {
      id: "new_evidence",
      title: "New evidence updates available capacity",
      paymentReference: "SANDBOX-REF",
      evidence: [
        {
          route: "ROUTE_NORTH",
          outcome: "delivered",
          amountZar: 10000
        },
        {
          route: "ROUTE_NORTH",
          outcome: "declined",
          cause: "liquidity",
          amountZar: 7000
        },
        {
          route: "ROUTE_NORTH",
          outcome: "declined",
          cause: "liquidity",
          amountZar: 5000
        }
      ],
      recordedOutcome: "ROUTE_NORTH delivered the first part, then later attempts on that route declined for liquidity. Delivery records that the route completed a payment. A liquidity decline says the route could not take that later amount in the same cycle. The R7 000 decline is the observation that changes the capacity belief. The later R5 000 decline does not move the next allocation further."
    },
    {
      id: "reallocation",
      title: "Outstanding amount reallocated",
      paymentReference: "SANDBOX-REF",
      previousAllocation: [
        {
          route: "ROUTE_NORTH",
          amountZar: 14000
        },
        {
          route: "ROUTE_SOUTH",
          amountZar: 8000
        }
      ],
      allocationWithoutNewEvidence: [
        {
          route: "ROUTE_NORTH",
          amountZar: 12000
        }
      ],
      allocation: [
        {
          route: "ROUTE_NORTH",
          amountZar: 5000
        },
        {
          route: "ROUTE_SOUTH",
          amountZar: 7000
        }
      ],
      simulatedDecision: true,
      recordedOutcome: "The outstanding R12 000 is allocated again. It is not the unused remainder of the first split. Without the new evidence, the allocator would place all R12 000 on ROUTE_NORTH. After the liquidity evidence, it redistributes the outstanding R12 000 across eligible routes: R5 000 on ROUTE_NORTH and R7 000 on ROUTE_SOUTH. The next allocation uses the updated belief after capacity is predicted forward one cycle. A decline lowers the amount a route can still carry. It does not remove the route."
    },
    {
      id: "completed",
      title: "Completion and published proofs",
      paymentReference: "SANDBOX-REF",
      complete: true,
      proofs: [
        {
          id: "SANDBOX-PROOF-1",
          partNo: 1,
          partTotal: 3,
          amountZar: 10000
        },
        {
          id: "SANDBOX-PROOF-2",
          partNo: 2,
          partTotal: 3,
          amountZar: 7000
        },
        {
          id: "SANDBOX-PROOF-3",
          partNo: 3,
          partTotal: 3,
          amountZar: 5000
        }
      ],
      recordedOutcome: "The recorded replay completes the remaining parts and publishes a proof for each paid part. The live sandbox snapshot in get_payments still shows SANDBOX-REF at the partial stage."
    }
  ]
} as const
