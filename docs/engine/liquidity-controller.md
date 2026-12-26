# Liquidity controller

PAGA’s scarce resource is float. The router answers where a payment can settle. The controller answers where money should sit, and how much to hold back, so settlement can continue.

## What runs

- Three ledgers keep assets, obligations and restrictions apart. Free float is calculated, never stored.
- A capacity belief estimates hidden path capacity, uncertainty and the corridor regime from settlement outcomes. Sparse paths borrow long-run capacity and regime shift from the same bank or rail. Authorisation and delivery are separate. A documents or compliance decline does not lower estimated capacity.
- The live desk scores 22,400 potential paths across 15 banks, then the regime-aware allocator partitions the cycle obligation across legal card and POS pairs. Paths that share an issuer, card, acquirer or POS terminal cannot count the same liquidity twice.
- Soft Actor-Critic sets reserves, replenishment and route budgets. The controller encodes a compressed belief: regime, path capacity, delivery odds, balances, obligations, limits and demand. Training stays offline. Production does not learn from live money. The controller switch can turn the engine off.
- LLM bank-liaison drafts carry ledger-fixed amounts and beneficiaries. Settlement is established through deterministic reconciliation against authenticated bank evidence. Instructions above US$5,000 need compliance approval.

## Reward

Settlement income is 0.03 per unit settled. Undelivered value past the 18-hour deadline is charged at 0.03. Each missed deadline is charged at 0.25. Projection distance is charged at 0.05.

## Comparison

On the held-out simulator seeds, Soft Actor-Critic settled 0.449 on-time value per unit of capital, against 0.396 for policy B. Testing and improvement continue.

## Guesses still open

Delivery evidence is thin, and regime changes are not labelled. Regime transitions, replenishment delay and cost, missing bank messages, demand bursts and MZN carry loss are varied as guesses. History from 13 December 2026 is held out.
