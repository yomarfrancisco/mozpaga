/**
 * Recorded public output of the synthetic routing replay.
 * functions/src/engine/sandboxRoutingScenario.ts regenerates the same stages.
 */

export const sandboxRoutingScenario = {
  "ok": true,
  "sandbox": true,
  "kind": "simulated_replay",
  "paymentReference": "SANDBOX-REF",
  "liveExecution": false,
  "note": "Deterministic synthetic replay. The live belief filter and allocator ran on synthetic bank routes. This is not live settlement, not a live path score, and not a production bank instruction.",
  "stages": [
    {
      "id": "accepted",
      "title": "Funded payment accepted",
      "paymentReference": "SANDBOX-REF",
      "totalZar": 22000,
      "recordedOutcome": "The synthetic invoice is funded and accepted."
    },
    {
      "id": "initial_allocation",
      "title": "Initial allocation across eligible routes",
      "paymentReference": "SANDBOX-REF",
      "allocation": [
        {
          "route": "ROUTE_NORTH",
          "amountZar": 14000
        },
        {
          "route": "ROUTE_SOUTH",
          "amountZar": 8000
        }
      ],
      "consideredSplits": [
        {
          "allocation": [
            {
              "route": "ROUTE_SOUTH",
              "amountZar": 22000
            }
          ],
          "chance": 0.0756
        },
        {
          "allocation": [
            {
              "route": "ROUTE_NORTH",
              "amountZar": 1000
            },
            {
              "route": "ROUTE_SOUTH",
              "amountZar": 21000
            }
          ],
          "chance": 0.0648
        },
        {
          "allocation": [
            {
              "route": "ROUTE_NORTH",
              "amountZar": 2000
            },
            {
              "route": "ROUTE_SOUTH",
              "amountZar": 20000
            }
          ],
          "chance": 0.0881
        },
        {
          "allocation": [
            {
              "route": "ROUTE_NORTH",
              "amountZar": 3000
            },
            {
              "route": "ROUTE_SOUTH",
              "amountZar": 19000
            }
          ],
          "chance": 0.0933
        },
        {
          "allocation": [
            {
              "route": "ROUTE_NORTH",
              "amountZar": 4000
            },
            {
              "route": "ROUTE_SOUTH",
              "amountZar": 18000
            }
          ],
          "chance": 0.1115
        },
        {
          "allocation": [
            {
              "route": "ROUTE_NORTH",
              "amountZar": 5000
            },
            {
              "route": "ROUTE_SOUTH",
              "amountZar": 17000
            }
          ],
          "chance": 0.1348
        },
        {
          "allocation": [
            {
              "route": "ROUTE_NORTH",
              "amountZar": 6000
            },
            {
              "route": "ROUTE_SOUTH",
              "amountZar": 16000
            }
          ],
          "chance": 0.1633
        },
        {
          "allocation": [
            {
              "route": "ROUTE_NORTH",
              "amountZar": 7000
            },
            {
              "route": "ROUTE_SOUTH",
              "amountZar": 15000
            }
          ],
          "chance": 0.1908
        },
        {
          "allocation": [
            {
              "route": "ROUTE_NORTH",
              "amountZar": 8000
            },
            {
              "route": "ROUTE_SOUTH",
              "amountZar": 14000
            }
          ],
          "chance": 0.2159
        },
        {
          "allocation": [
            {
              "route": "ROUTE_NORTH",
              "amountZar": 9000
            },
            {
              "route": "ROUTE_SOUTH",
              "amountZar": 13000
            }
          ],
          "chance": 0.2417
        },
        {
          "allocation": [
            {
              "route": "ROUTE_NORTH",
              "amountZar": 10000
            },
            {
              "route": "ROUTE_SOUTH",
              "amountZar": 12000
            }
          ],
          "chance": 0.2976
        },
        {
          "allocation": [
            {
              "route": "ROUTE_NORTH",
              "amountZar": 11000
            },
            {
              "route": "ROUTE_SOUTH",
              "amountZar": 11000
            }
          ],
          "chance": 0.3124
        },
        {
          "allocation": [
            {
              "route": "ROUTE_NORTH",
              "amountZar": 12000
            },
            {
              "route": "ROUTE_SOUTH",
              "amountZar": 10000
            }
          ],
          "chance": 0.338
        },
        {
          "allocation": [
            {
              "route": "ROUTE_NORTH",
              "amountZar": 13000
            },
            {
              "route": "ROUTE_SOUTH",
              "amountZar": 9000
            }
          ],
          "chance": 0.3629
        },
        {
          "allocation": [
            {
              "route": "ROUTE_NORTH",
              "amountZar": 14000
            },
            {
              "route": "ROUTE_SOUTH",
              "amountZar": 8000
            }
          ],
          "chance": 0.3688
        },
        {
          "allocation": [
            {
              "route": "ROUTE_NORTH",
              "amountZar": 15000
            },
            {
              "route": "ROUTE_SOUTH",
              "amountZar": 7000
            }
          ],
          "chance": 0.3522
        },
        {
          "allocation": [
            {
              "route": "ROUTE_NORTH",
              "amountZar": 16000
            },
            {
              "route": "ROUTE_SOUTH",
              "amountZar": 6000
            }
          ],
          "chance": 0.3303
        },
        {
          "allocation": [
            {
              "route": "ROUTE_NORTH",
              "amountZar": 17000
            },
            {
              "route": "ROUTE_SOUTH",
              "amountZar": 5000
            }
          ],
          "chance": 0.3017
        },
        {
          "allocation": [
            {
              "route": "ROUTE_NORTH",
              "amountZar": 18000
            },
            {
              "route": "ROUTE_SOUTH",
              "amountZar": 4000
            }
          ],
          "chance": 0.2685
        },
        {
          "allocation": [
            {
              "route": "ROUTE_NORTH",
              "amountZar": 19000
            },
            {
              "route": "ROUTE_SOUTH",
              "amountZar": 3000
            }
          ],
          "chance": 0.2385
        },
        {
          "allocation": [
            {
              "route": "ROUTE_NORTH",
              "amountZar": 20000
            },
            {
              "route": "ROUTE_SOUTH",
              "amountZar": 2000
            }
          ],
          "chance": 0.2125
        },
        {
          "allocation": [
            {
              "route": "ROUTE_NORTH",
              "amountZar": 21000
            },
            {
              "route": "ROUTE_SOUTH",
              "amountZar": 1000
            }
          ],
          "chance": 0.1788
        },
        {
          "allocation": [
            {
              "route": "ROUTE_NORTH",
              "amountZar": 22000
            }
          ],
          "chance": 0.2088
        }
      ],
      "chosenSplit": {
        "allocation": [
          {
            "route": "ROUTE_NORTH",
            "amountZar": 14000
          },
          {
            "route": "ROUTE_SOUTH",
            "amountZar": 8000
          }
        ],
        "chance": 0.3688
      },
      "simulatedDecision": true,
      "recordedOutcome": "The allocator split the obligation across the two synthetic bank routes."
    },
    {
      "id": "partial_settlement",
      "title": "Partial settlement",
      "paymentReference": "SANDBOX-REF",
      "paidZar": 10000,
      "remainingZar": 12000,
      "recordedOutcome": "The first R10 000 landed. R12 000 remained outstanding."
    },
    {
      "id": "new_evidence",
      "title": "New evidence updates available capacity",
      "paymentReference": "SANDBOX-REF",
      "evidence": [
        {
          "route": "ROUTE_NORTH",
          "outcome": "delivered",
          "amountZar": 10000
        },
        {
          "route": "ROUTE_NORTH",
          "outcome": "declined",
          "cause": "liquidity",
          "amountZar": 7000
        },
        {
          "route": "ROUTE_NORTH",
          "outcome": "declined",
          "cause": "liquidity",
          "amountZar": 5000
        }
      ],
      "recordedOutcome": "ROUTE_NORTH delivered the first part, then later attempts on that route declined for liquidity. Delivery records that the route completed a payment. A liquidity decline says the route could not take that later amount in the same cycle. The R7 000 decline is the observation that changes the capacity belief. The later R5 000 decline does not move the next allocation further."
    },
    {
      "id": "reallocation",
      "title": "Outstanding amount reallocated",
      "paymentReference": "SANDBOX-REF",
      "previousAllocation": [
        {
          "route": "ROUTE_NORTH",
          "amountZar": 14000
        },
        {
          "route": "ROUTE_SOUTH",
          "amountZar": 8000
        }
      ],
      "allocationWithoutNewEvidence": [
        {
          "route": "ROUTE_NORTH",
          "amountZar": 12000
        }
      ],
      "consideredSplitsWithoutNewEvidence": [
        {
          "allocation": [
            {
              "route": "ROUTE_SOUTH",
              "amountZar": 12000
            }
          ],
          "chance": 0.378
        },
        {
          "allocation": [
            {
              "route": "ROUTE_NORTH",
              "amountZar": 1000
            },
            {
              "route": "ROUTE_SOUTH",
              "amountZar": 11000
            }
          ],
          "chance": 0.2981
        },
        {
          "allocation": [
            {
              "route": "ROUTE_NORTH",
              "amountZar": 2000
            },
            {
              "route": "ROUTE_SOUTH",
              "amountZar": 10000
            }
          ],
          "chance": 0.3318
        },
        {
          "allocation": [
            {
              "route": "ROUTE_NORTH",
              "amountZar": 3000
            },
            {
              "route": "ROUTE_SOUTH",
              "amountZar": 9000
            }
          ],
          "chance": 0.3681
        },
        {
          "allocation": [
            {
              "route": "ROUTE_NORTH",
              "amountZar": 4000
            },
            {
              "route": "ROUTE_SOUTH",
              "amountZar": 8000
            }
          ],
          "chance": 0.4147
        },
        {
          "allocation": [
            {
              "route": "ROUTE_NORTH",
              "amountZar": 5000
            },
            {
              "route": "ROUTE_SOUTH",
              "amountZar": 7000
            }
          ],
          "chance": 0.4562
        },
        {
          "allocation": [
            {
              "route": "ROUTE_NORTH",
              "amountZar": 6000
            },
            {
              "route": "ROUTE_SOUTH",
              "amountZar": 6000
            }
          ],
          "chance": 0.485
        },
        {
          "allocation": [
            {
              "route": "ROUTE_NORTH",
              "amountZar": 7000
            },
            {
              "route": "ROUTE_SOUTH",
              "amountZar": 5000
            }
          ],
          "chance": 0.4955
        },
        {
          "allocation": [
            {
              "route": "ROUTE_NORTH",
              "amountZar": 8000
            },
            {
              "route": "ROUTE_SOUTH",
              "amountZar": 4000
            }
          ],
          "chance": 0.5005
        },
        {
          "allocation": [
            {
              "route": "ROUTE_NORTH",
              "amountZar": 9000
            },
            {
              "route": "ROUTE_SOUTH",
              "amountZar": 3000
            }
          ],
          "chance": 0.4925
        },
        {
          "allocation": [
            {
              "route": "ROUTE_NORTH",
              "amountZar": 10000
            },
            {
              "route": "ROUTE_SOUTH",
              "amountZar": 2000
            }
          ],
          "chance": 0.4821
        },
        {
          "allocation": [
            {
              "route": "ROUTE_NORTH",
              "amountZar": 11000
            },
            {
              "route": "ROUTE_SOUTH",
              "amountZar": 1000
            }
          ],
          "chance": 0.464
        },
        {
          "allocation": [
            {
              "route": "ROUTE_NORTH",
              "amountZar": 12000
            }
          ],
          "chance": 0.6048
        }
      ],
      "chosenSplitWithoutNewEvidence": {
        "allocation": [
          {
            "route": "ROUTE_NORTH",
            "amountZar": 12000
          }
        ],
        "chance": 0.6048
      },
      "allocation": [
        {
          "route": "ROUTE_NORTH",
          "amountZar": 5000
        },
        {
          "route": "ROUTE_SOUTH",
          "amountZar": 7000
        }
      ],
      "consideredSplits": [
        {
          "allocation": [
            {
              "route": "ROUTE_SOUTH",
              "amountZar": 12000
            }
          ],
          "chance": 0.0972
        },
        {
          "allocation": [
            {
              "route": "ROUTE_NORTH",
              "amountZar": 1000
            },
            {
              "route": "ROUTE_SOUTH",
              "amountZar": 11000
            }
          ],
          "chance": 0.3057
        },
        {
          "allocation": [
            {
              "route": "ROUTE_NORTH",
              "amountZar": 2000
            },
            {
              "route": "ROUTE_SOUTH",
              "amountZar": 10000
            }
          ],
          "chance": 0.4651
        },
        {
          "allocation": [
            {
              "route": "ROUTE_NORTH",
              "amountZar": 3000
            },
            {
              "route": "ROUTE_SOUTH",
              "amountZar": 9000
            }
          ],
          "chance": 0.486
        },
        {
          "allocation": [
            {
              "route": "ROUTE_NORTH",
              "amountZar": 4000
            },
            {
              "route": "ROUTE_SOUTH",
              "amountZar": 8000
            }
          ],
          "chance": 0.5121
        },
        {
          "allocation": [
            {
              "route": "ROUTE_NORTH",
              "amountZar": 5000
            },
            {
              "route": "ROUTE_SOUTH",
              "amountZar": 7000
            }
          ],
          "chance": 0.5147
        },
        {
          "allocation": [
            {
              "route": "ROUTE_NORTH",
              "amountZar": 6000
            },
            {
              "route": "ROUTE_SOUTH",
              "amountZar": 6000
            }
          ],
          "chance": 0.3475
        },
        {
          "allocation": [
            {
              "route": "ROUTE_NORTH",
              "amountZar": 7000
            },
            {
              "route": "ROUTE_SOUTH",
              "amountZar": 5000
            }
          ],
          "chance": 0.0601
        },
        {
          "allocation": [
            {
              "route": "ROUTE_NORTH",
              "amountZar": 8000
            },
            {
              "route": "ROUTE_SOUTH",
              "amountZar": 4000
            }
          ],
          "chance": 0
        },
        {
          "allocation": [
            {
              "route": "ROUTE_NORTH",
              "amountZar": 9000
            },
            {
              "route": "ROUTE_SOUTH",
              "amountZar": 3000
            }
          ],
          "chance": 0
        },
        {
          "allocation": [
            {
              "route": "ROUTE_NORTH",
              "amountZar": 10000
            },
            {
              "route": "ROUTE_SOUTH",
              "amountZar": 2000
            }
          ],
          "chance": 0
        },
        {
          "allocation": [
            {
              "route": "ROUTE_NORTH",
              "amountZar": 11000
            },
            {
              "route": "ROUTE_SOUTH",
              "amountZar": 1000
            }
          ],
          "chance": 0
        },
        {
          "allocation": [
            {
              "route": "ROUTE_NORTH",
              "amountZar": 12000
            }
          ],
          "chance": 0
        }
      ],
      "chosenSplit": {
        "allocation": [
          {
            "route": "ROUTE_NORTH",
            "amountZar": 5000
          },
          {
            "route": "ROUTE_SOUTH",
            "amountZar": 7000
          }
        ],
        "chance": 0.5147
      },
      "simulatedDecision": true,
      "recordedOutcome": "The outstanding R12 000 is allocated again. It is not the unused remainder of the first split. Without the new evidence, the allocator would place all R12 000 on ROUTE_NORTH. After the liquidity evidence, it redistributes the outstanding R12 000 across eligible routes: R5 000 on ROUTE_NORTH and R7 000 on ROUTE_SOUTH. The next allocation uses the updated belief after capacity is predicted forward one cycle. A decline lowers the amount a route can still carry. It does not remove the route."
    },
    {
      "id": "completed",
      "title": "Completion and published proofs",
      "paymentReference": "SANDBOX-REF",
      "complete": true,
      "proofs": [
        {
          "id": "SANDBOX-PROOF-1",
          "partNo": 1,
          "partTotal": 3,
          "amountZar": 10000
        },
        {
          "id": "SANDBOX-PROOF-2",
          "partNo": 2,
          "partTotal": 3,
          "amountZar": 7000
        },
        {
          "id": "SANDBOX-PROOF-3",
          "partNo": 3,
          "partTotal": 3,
          "amountZar": 5000
        }
      ],
      "recordedOutcome": "The recorded replay completes the remaining parts and publishes a proof for each paid part. The live sandbox snapshot in get_payments still shows SANDBOX-REF at the partial stage."
    }
  ]
} as const
