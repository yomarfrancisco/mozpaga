---
description: "How PAGA updates capacity and timing beliefs from settlement outcomes."
---

# How PAGA learns

The production router infers hidden bank capacity from successful, partial and failed settlement attempts. Soft Actor-Critic uses a compressed belief to set reserves, replenishment and route budgets. Training stays offline. Production does not learn from live money.

Research experiments separate several information states:

- No path information
- Bank-level learning
- Independent path learning
- Hierarchical borrowing from sibling paths
- Clairvoyant current state
- Offline day plans

Learned policies see observations. Hidden capacities and clocks stay inside the simulator.

Path information has value only when the allocator can use path differences. Customer-first ranking can lock capital into fast-payment, slow-recovery paths. Recovery-aware ranking can then change the result.

These statements describe synthetic experiments. They are not a live routing change.
