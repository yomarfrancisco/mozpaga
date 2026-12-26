/**
 * Three ledgers for corridor float.
 *
 * Assets, obligations and restrictions stay separate. Free float is calculated
 * from them on every read. It is never stored.
 *
 * Paper §3: Ldisc = L − h(O) − g(Γ), per account and currency.
 */

export const LEDGER_CURRENCIES = ['MZN', 'ZAR', 'USD', 'USDC'] as const
export type LedgerCurrency = (typeof LEDGER_CURRENCIES)[number]

export type AssetStage = 'liquid' | 'in_flight' | 'unconfirmed' | 'receivable'

export type LedgerAsset = {
  id: string
  accountId: string
  currency: LedgerCurrency
  amount: number
  stage: AssetStage
}

export type ObligationKind = 'operator_prefund' | 'beneficiary' | 'refund'

export type LedgerObligation = {
  id: string
  accountId: string
  currency: LedgerCurrency
  amount: number
  dueAtMs: number
  kind: ObligationKind
  /** In-flight or receivable asset already covering this obligation. */
  coveredByAssetId?: string | null
}

export type RestrictionKind = 'reserve' | 'hold' | 'vault_promised' | 'compliance' | 'path_budget'

export type LedgerRestriction = {
  id: string
  accountId: string
  currency: LedgerCurrency
  amount: number
  kind: RestrictionKind
}

export type LedgerBooks = {
  assets: LedgerAsset[]
  obligations: LedgerObligation[]
  restrictions: LedgerRestriction[]
}

export type AccountFloat = {
  accountId: string
  currency: LedgerCurrency
  liquid: number
  owed: number
  restricted: number
  free: number
  shortfall: number
}

const SCALE: Record<LedgerCurrency, number> = {
  MZN: 100,
  ZAR: 100,
  USD: 100,
  USDC: 1_000_000,
}

export function roundLedger(currency: LedgerCurrency, amount: number): number {
  const scale = SCALE[currency]
  return Math.round((Number(amount) || 0) * scale) / scale
}

function assertCurrency(currency: string): asserts currency is LedgerCurrency {
  if (!LEDGER_CURRENCIES.includes(currency as LedgerCurrency)) {
    throw new Error(`Unsupported ledger currency ${currency}`)
  }
}

function assertAmount(currency: LedgerCurrency, amount: number, label: string): number {
  const rounded = roundLedger(currency, amount)
  if (!(rounded >= 0) || !Number.isFinite(rounded)) {
    throw new Error(`${label} must be a non-negative ${currency} amount`)
  }
  return rounded
}

export function emptyBooks(): LedgerBooks {
  return { assets: [], obligations: [], restrictions: [] }
}

export function cloneBooks(books: LedgerBooks): LedgerBooks {
  return {
    assets: books.assets.map((row) => ({ ...row })),
    obligations: books.obligations.map((row) => ({ ...row })),
    restrictions: books.restrictions.map((row) => ({ ...row })),
  }
}

function assertUniqueIds(books: LedgerBooks): void {
  const seen = new Set<string>()
  for (const row of [...books.assets, ...books.obligations, ...books.restrictions]) {
    if (!row.id) throw new Error('Ledger row is missing an id')
    if (seen.has(row.id)) throw new Error(`Ledger id ${row.id} is used twice`)
    seen.add(row.id)
  }
}

/** Total assets by currency. Stages stay inside this total; they are not extra money. */
export function assetTotals(books: LedgerBooks): Record<LedgerCurrency, number> {
  const totals = { MZN: 0, ZAR: 0, USD: 0, USDC: 0 }
  for (const asset of books.assets) {
    assertCurrency(asset.currency)
    totals[asset.currency] = roundLedger(asset.currency, totals[asset.currency] + asset.amount)
  }
  return totals
}

export function assertBooks(books: LedgerBooks): void {
  assertUniqueIds(books)
  for (const asset of books.assets) {
    assertCurrency(asset.currency)
    assertAmount(asset.currency, asset.amount, `Asset ${asset.id}`)
    if (!asset.accountId) throw new Error(`Asset ${asset.id} has no account`)
  }
  for (const obligation of books.obligations) {
    assertCurrency(obligation.currency)
    assertAmount(obligation.currency, obligation.amount, `Obligation ${obligation.id}`)
    if (!obligation.accountId) throw new Error(`Obligation ${obligation.id} has no account`)
    if (!Number.isFinite(obligation.dueAtMs)) throw new Error(`Obligation ${obligation.id} has no deadline`)
  }
  for (const restriction of books.restrictions) {
    assertCurrency(restriction.currency)
    assertAmount(restriction.currency, restriction.amount, `Restriction ${restriction.id}`)
    if (!restriction.accountId) throw new Error(`Restriction ${restriction.id} has no account`)
  }

  const assetsById = new Map(books.assets.map((asset) => [asset.id, asset]))
  const covered = new Map<string, number>()
  for (const obligation of books.obligations) {
    if (!obligation.coveredByAssetId) continue
    const asset = assetsById.get(obligation.coveredByAssetId)
    if (!asset) throw new Error(`Obligation ${obligation.id} points at a missing asset`)
    if (asset.currency !== obligation.currency || asset.accountId !== obligation.accountId) {
      throw new Error(`Obligation ${obligation.id} is covered in the wrong account or currency`)
    }
    if (asset.stage === 'liquid' || asset.stage === 'unconfirmed') {
      throw new Error(`Obligation ${obligation.id} cannot be covered by ${asset.stage} money`)
    }
    const next = roundLedger(asset.currency, (covered.get(asset.id) || 0) + obligation.amount)
    if (next - asset.amount > 1 / SCALE[asset.currency]) {
      throw new Error(`Asset ${asset.id} covers more than it holds`)
    }
    covered.set(asset.id, next)
  }
}

function key(accountId: string, currency: LedgerCurrency): string {
  return `${accountId}:${currency}`
}

/**
 * Free float per account and currency.
 * Liquid cash is reduced by uncovered obligations and by restrictions.
 * In-flight, receivable and unconfirmed assets never enter free float.
 * An obligation already covered by in-flight money is not subtracted again.
 */
export function freeFloat(books: LedgerBooks): AccountFloat[] {
  assertBooks(books)
  const rows = new Map<string, AccountFloat>()

  const touch = (accountId: string, currency: LedgerCurrency): AccountFloat => {
    const id = key(accountId, currency)
    const existing = rows.get(id)
    if (existing) return existing
    const created: AccountFloat = {
      accountId,
      currency,
      liquid: 0,
      owed: 0,
      restricted: 0,
      free: 0,
      shortfall: 0,
    }
    rows.set(id, created)
    return created
  }

  for (const asset of books.assets) {
    const row = touch(asset.accountId, asset.currency)
    if (asset.stage === 'liquid') {
      row.liquid = roundLedger(asset.currency, row.liquid + asset.amount)
    }
  }

  for (const obligation of books.obligations) {
    if (obligation.coveredByAssetId) continue
    const row = touch(obligation.accountId, obligation.currency)
    row.owed = roundLedger(obligation.currency, row.owed + obligation.amount)
  }

  for (const restriction of books.restrictions) {
    const row = touch(restriction.accountId, restriction.currency)
    row.restricted = roundLedger(restriction.currency, row.restricted + restriction.amount)
  }

  for (const row of rows.values()) {
    const raw = roundLedger(row.currency, row.liquid - row.owed - row.restricted)
    row.free = Math.max(0, raw)
    row.shortfall = Math.max(0, roundLedger(row.currency, -raw))
  }

  return [...rows.values()].sort((a, b) => key(a.accountId, a.currency).localeCompare(key(b.accountId, b.currency)))
}

export function freeFloatFor(books: LedgerBooks, accountId: string, currency: LedgerCurrency): number {
  return freeFloat(books).find((row) => row.accountId === accountId && row.currency === currency)?.free ?? 0
}

export function conservedAgainst(
  before: LedgerBooks,
  after: LedgerBooks,
  flows: Array<{ currency: LedgerCurrency; delta: number }>
): void {
  const start = assetTotals(before)
  const end = assetTotals(after)
  const expected = { ...start }
  for (const flow of flows) {
    expected[flow.currency] = roundLedger(flow.currency, expected[flow.currency] + flow.delta)
  }
  for (const currency of LEDGER_CURRENCIES) {
    if (Math.abs(end[currency] - expected[currency]) > 1 / SCALE[currency]) {
      throw new Error(`${currency} is not conserved`)
    }
  }
}
