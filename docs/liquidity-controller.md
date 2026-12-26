# Liquidity controller

PAGA’s scarce resource is float. The router answers where a payment can settle. The controller answers where money should sit, and how much to hold back, so settlement can continue.

## What is in the repo

- Three ledgers keep assets, obligations and restrictions apart. Free float is calculated, never stored.
- A capacity belief estimates hidden path capacity, uncertainty and the corridor regime. Authorisation and delivery are separate. A documents or compliance decline does not lower estimated capacity.
- A regime-aware allocator can score a split. It is not yet running beside the live desk router, and it does not send instructions or move live float.
- A corridor simulator drives the paper’s capacity process, with weekends, holidays, late messages and the 18-hour deadline.
- Soft Actor-Critic training is offline. Production does not learn from live money. The controller switch is off.

## Reward

Settlement income is 0.03 per unit settled. Undelivered value past the 18-hour deadline is charged at 0.03. Each missed deadline is charged at 0.25. Projection distance is charged at 0.05.

## First comparison

On 24 simulator seeds, Soft Actor-Critic settled less on-time value per unit of capital than policies 0, A and B. B’s lead over policy 0 sat inside the seed spread. Under a forced freeze, A led. No float policy from this work is setting live reserves. Testing continues.

The controller has not set float for a real cycle. There is no first live date.

## Guesses still open

Live decline causes are unclassified, delivery evidence is thin, and regime changes are not labelled. Regime transitions, replenishment delay and cost, missing bank messages, demand bursts and MZN carry loss are varied as guesses. History from 13 December 2026 is held out.
