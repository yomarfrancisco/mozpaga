# Build with PAGA

Live on Mozambique–South Africa.

PAGA routes cross-border payments through banks with hidden and shifting dollar liquidity. Monitor payments, verify settlement and allocate USDC through REST and MCP.

US$1.5m settled on US$10k of working float · Aug–Nov 2026. These are reported commercial operations, not a live figure.

PAGA learns hidden bank liquidity from settlement outcomes, routes payments across competing banks, and sources additional capital through Solana when demand exceeds available float.

One pairing gives your agent or backend live corridor rates and payment state, over MCP and REST. With the owner's mandate, it can allocate USDC into the vault. Agents cannot move customer payouts.

Machine-readable index: [llms.txt](https://docs.mozpaga.xyz/llms.txt). Markdown for this page: [README.md](https://docs.mozpaga.xyz/index.md).

[Try the sandbox](quickstart/sandbox.md) · [Connect an agent](quickstart/cursor.md) · [REST quickstart](quickstart/rest.md)

```bash
# 1. Pair once, with the code from the app
curl -sS -X POST https://www.mozpaga.xyz/api/paga/pair \
  -H 'content-type: application/json' \
  -d '{"code":"ABCD-EFGH","name":"Cursor"}'

# 2. Read live corridor rates
export PAGA_API_KEY='paga_…'
curl -sS -X POST https://www.mozpaga.xyz/api/desk/get_rates \
  -H 'content-type: application/json' \
  -H "authorization: Bearer $PAGA_API_KEY" \
  -d '{}'
```

## Start here

| | |
|---|---|
| **[Try the sandbox](quickstart/sandbox.md)** | Inspect a synthetic invoice, routing replay, settlement and proof. No sign-up. |
| **[Connect an AI agent](quickstart/cursor.md)** | Cursor, Claude Code, OpenClaw or any MCP client. |
| **[Integrate the REST API](quickstart/rest.md)** | Live rates, payment state and proof of payment. |
| **[Supply settlement capital](vault-and-capital.md)** | Allocate USDC on Solana under an owner's mandate. |
| **[Understand the engine](concepts/how-settlement-works.md)** | Bayesian routing, capital allocation and bank evidence. |

## One payment, end to end

From pay-in reference to proof of payment.

1. **Pay-in reference.** The customer receives a reference and bank details (`get_rates`).
2. **Meticais received.** They pay the operator account with that reference.
3. **Converted.** At the live sell quote. Fees are included in the rate.
4. **Paid out in parts.** Split across bank windows and delivered (`get_payments`).
5. **Proof of payment.** A link anyone can verify (`/v/{id}`).

Timing depends on bank windows and calendars. Read `get_calendar` for the published release times and holiday lists, and `get_payments` for the case at hand. See [Payments and guarantees](payments-and-guarantees.md).

## How settlement works

Every settlement teaches the router.

![How PAGA settles a payment: licensed FX operators submit funded payment obligations. The Bayesian router infers hidden bank capacity and allocates each payment across scored paths. Bank-liaison agents instruct 15 banks without APIs, and the beneficiary is paid. Authenticated bank evidence returns to the router. The SAC controller allocates proprietary float, with the Solana USDC vault as residual capital when demand exceeds float.](paga-architecture.png)

## MCP or REST?

One pairing. Two ways in.

| | Use it for | Base |
|---|---|---|
| **MCP** | Agent hosts that speak MCP: Cursor, OpenClaw, Claude Code. | `https://www.mozpaga.xyz/api/paga/mcp` |
| **REST** | Your own backend, scripts and ChatGPT Actions. | `https://www.mozpaga.xyz/api/desk` and `https://www.mozpaga.xyz/api/vault/rest/v1` |

The same `api_key` works for both. See [Pairing and scopes](pairing-and-scopes.md).

## Get a key without a sales call

1. Sign up at [mozpaga.xyz](https://www.mozpaga.xyz).
2. Open Routing or Phantom, then the header spark, **Connect Cursor**, **Copy prompt**.
3. Paste it into Cursor, or call `/api/paga/pair` with the code.
4. Save the returned `api_key`.

Pairing codes expire in 15 minutes.

## Research

[Settlement Under Hidden Liquidity](https://zenodo.org/records/24773733) sets out the original mathematics. The current research programme, including path information, shared liquidity, capital recovery and customer commitments, is summarised in [Research overview](research/README.md). Synthetic results are distinct from production operating metrics.
