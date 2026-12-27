# Desk float vs vault float — margin and provider rewards

## Intent (aligned)

PAGA prefers to **keep routing margin** without consuming supplier capital: route to banks/merchants, convert, outsource floating to them.

We still have a **daily capacity** for same-day / immediate payouts we can cover with **desk float** (routing + own books). Above that, or when we choose concurrent / same-day experiments that need more cash, we draw **vault float** (supplier USDC).

Providers are rewarded **only** on the vault float they funded that was **actually used** — never on margin earned under the desk-float ceiling.

That ceiling **moves over time** (start **R100 000 / day**). Margin retained under the desk path funds infrastructure that raises the ceiling, so more volume can clear without vault float.

---

## Naming

| Name | Meaning | Reward vault providers? |
|---|---|---|
| **Desk float** | Floatless routing + own desk float. Same-day / immediate payouts up to the daily ceiling. | **No** — PAGA keeps this margin |
| **Vault float** | Supplier USDC in the Earn vault (`offered` → `used`). Augments capacity beyond the desk ceiling / for vault-backed legs. | **Yes** — only on **used** vault USDC, pro-rata |

Avoid “internal / external” in product copy if possible; **desk float** vs **vault float** matches the Earn UI.

---

## Starting numbers (v1)

| Knob | v1 value | Notes |
|---|---|---|
| **Desk same-day ceiling** | **R100 000 / user / day** | Keep `DAILY_LIQUID_ZAR_CAP`. Vault augments **beyond each user’s** R100k. Ceiling raised later (R150k → R1M…). |
| **Vault same-day cutoff** | **15:00 SAST** | Banking hours: USDC → cash must clear while banks can still move money. After cutoff, vault supply joins the **next cycle** (24–48h return), not same-day desk augmentation. |
| **Standard vault cycle** | Open **09:00** → cutoff **15:00** → return **09:00** next cycle morning | Already delivery-note schedule; may span ~18–48h depending on when funded. |
| **Provider share of vault-attributable margin** | **40%** (config) | Applies only to realised margin on legs tagged as vault-backed — not to desk-float margin. |
| **v1 ship** | Same-day vault beyond R100k **in first cut** | Plus settle attribution from tagged legs. |

Hard rule: **reward ≤ 40% of realised margin on vault-funded legs.** It must be impossible to pay a provider a share of desk margin, or a calculated return when no margin was earned.

---

## How volume is covered (bottom-up)

```text
Same-day / immediate ZAR demand
        │
        ├─ up to deskCeilingZar (R100k/day v1)
        │     → desk float (routing + own books)
        │     → PAGA keeps 100% of that margin
        │
        └─ above ceiling (or explicit vault-backed experiment)
              → draw vault float (if supplied before same-day cutoff)
              → vault-attributable margin split with providers
```

**Same-day vault path:** USDC in before **15:00 SAST** can be converted and used to extend same-day payout beyond the desk ceiling.  
**Standard vault path:** after cutoff / normal cycle → capital locks into the delivery note and returns next morning(s); reward still only if that capital was **used**.

If vault capital sits idle or is committed but **not deployed** onto a settlement leg → **zero rewards**, even if desk margin was large.

---

## Settlement leg tags

Every new `reserve_instant` and `reserve_early_clear` leg records:

- `floatSource`: `desk` | `vault` | `mixed`
- `deskFundedZar` / `vaultFundedZar`
- `vaultCycleDay` when any vault USDC funded the leg

Desk fills first up to the per-user daily ceiling. Residual ZAR may be tagged vault, up to remaining committed vault capacity on that cycle.

Past legs written before tagging stay as they were. Past settled cycles are not re-settled.

---

## Reward math

Per cycle / day:

1. `marginDeskUsdc` — realised margin on desk-funded legs. → **PAGA 100%**.
2. `marginVaultUsdc` — net realised margin on vault-funded legs (mixed legs split by ZAR share). Profit and loss on the same cycle are netted. → split with providers.
3. `providerPool = marginVaultUsdc × providerSharePct` (v1: **0.40**)
4. For each provider with `usedUsdc > 0`:  
   `reward = providerPool × (usedUsdc / totalVaultUsedUsdc)`
5. If vault USDC was not deployed onto tagged legs → `reward = 0`.
6. If realised vault margin is 0 → `reward = 0`.
7. No `filled × cycleReturnPct` formula stands in for realised margin.

Principal: return used principal to idle at settle. **Add only `reward`**.

If settlement evidence for the cycle is missing (book failed, untagged legs, missing sell/cost rates, a truncated query, vault capital attributed with no matching vault legs, or attributed vault ZAR that does not match the vault ZAR on those legs), **principal still returns** and **rewards stay pending** until complete tagged evidence arrives. Confirmed zero margin and confirmed realised loss pay zero. Cycle membership is applied before margin is counted.

A manual admin settlement remains possible. It is recorded as `marginSource: manual` with `settledByUid`.

### Dust example

- Desk margin ≈ $1 319, vault used ≈ $0.01, sole provider, no vault-funded leg margin.  
- Correct: provider reward = **$0**. Desk margin stays with PAGA.

---

## Cycle / config fields to persist

`vaultSafety` or desk config:

- `deskFloatCeilingZar` (start `100000`)
- `vaultSameDayCutoffHourSast` (start `15`)
- `providerSharePct` (start `0.4`)

`vaultCycles/{cycleDay}`:

- `deskFloatCeilingZar` (snapshot that day)
- `marginTotalUsdc`
- `marginDeskUsdc`
- `marginVaultUsdc`
- `totalVaultUsedUsdc`
- `deployedVaultUsdc`
- `providerSharePct`
- `providerPoolUsdc`
- `evidenceComplete`
- `rewardsPending` / `rewardsStatus`
- `marginSource` (`corridor_spread` | `pending` | `manual` | `empty`)
- `manual`, `settledByUid` when an admin settled by hand

Settlement legs (`transactions`):

- `floatSource`, `deskFundedZar`, `vaultFundedZar`, `vaultCycleDay`

---

## Confirmed

1. **Ceiling:** per-user R100k; vault beyond each user’s liquid cap.  
2. **Provider share:** **40%** of realised vault-attributable margin only.  
3. **Attribution:** measured from legs tagged `floatSource: desk | vault | mixed`.  
4. **No formula fallback** for realised margin.
