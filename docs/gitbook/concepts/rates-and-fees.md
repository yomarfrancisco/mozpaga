# Rates and fees

## Sell quote (customer / corridor)

```text
API mid (ExchangeRate-API, ZAR→MZN)
  × 1.05          # base cost (BCI / receive markup)
  × 1.12          # margin on cost (MARGIN_ON_COST)
  = mid × 1.176   # sell Mt per 1 ZAR
```

Bank-specific **cost** markups on mid (for restock / recycle accounting):

| Bank class | Cost markup |
|---|---|
| BCI / default | 1.05 |
| FNB / Standard | 1.06 |
| Millennium BIM | 1.07 |

## Where to read live

- MCP/REST: **`get_rates`**
- App FX: `GET /api/fx/latest` — the `MZN` field is already the **sell** quote

## Fees

Corridor **fees are in the rate** (markup over mid). There is no separate MCP “fee” tool. Always display the live Mt/R from `get_rates`.

## Quote versus realised

The live sell quote is:

```text
API mid × 1.05 × 1.12 = mid × 1.176
```

The `1.12` factor is a **12% margin on the BCI cost rate** (`mid × 1.05`). As a share of what the customer pays, that same margin is `0.12 / 1.12 ≈ 10.7%`. Published pages and the app describe the corridor fee as about **10%**. That 10% figure is a commercial description of the quote. It is not a separate fee line.

`get_rates` and `GET /api/fx/latest` return the live **quote**. That quote is an estimate of the price offered to the customer.

Realised rates are booked later from bank evidence. Realised margin is what settlement actually produced. Vault provider rewards are paid from realised margin on vault-funded legs, not from the quote.

## Quote validity

There is **no agent-facing sell-quote expiry field**. Treat quotes as **live** — re-fetch before advising amounts. Server FX cache for `/api/fx/latest` is about **120 seconds**.
