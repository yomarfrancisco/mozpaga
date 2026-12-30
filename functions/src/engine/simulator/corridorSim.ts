/**
 * Corridor simulator driven by the paper's capacity process.
 * Policies see only what production could know at that cycle.
 */

import {
  defaultBeliefConfig,
  filterCapacityBelief,
  type CapacityBelief,
  type CapacityObservation,
  type PathSpec,
} from '../belief/capacityBelief'
import { allocateObligation, type RouterPath } from '../allocation/correlatedRouter'
import {
  assetTotals,
  cloneBooks,
  freeFloatFor,
  type LedgerBooks,
  type LedgerCurrency,
} from '../control/ledgers'

export const HOLD_OUT_FROM = '2026-12-13'
export const DEADLINE_HOURS = 18
/** Previous simulator used a fixed 12-hour delivery. Speed learning varies this. */
export const DELIVERY_HOURS = 12
export const DELIVERY_HOUR_CHOICES = [4, 8, 12, 18, 30]

export type SimGuesses = {
  regimeTransition: number[][]
  replenishDelayCycles: number
  replenishCost: number
  missingMessageRate: number
  lateMessageRate: number
  demandBurst: number
  mznCarryLoss: number
  theta: number
}

export const DEFAULT_GUESSES: SimGuesses = {
  regimeTransition: [
    [0.9, 0.08, 0.02],
    [0.18, 0.72, 0.1],
    [0.06, 0.22, 0.72],
  ],
  replenishDelayCycles: 2,
  replenishCost: 0.004,
  missingMessageRate: 0.15,
  lateMessageRate: 0.25,
  demandBurst: 1.8,
  mznCarryLoss: 0.002,
  theta: 0.96,
}

export const CALIBRATION_NOTES = {
  usedFromHistory: [
    'Authorisation is common and verified delivery is rarer, so delivery stays a separate event.',
    'Decline causes in the live evidence are still unclassified, so leakage stays a guess.',
  ],
  stillGuesses: [
    'Regime transition rates',
    'Capacity persistence and shock size',
    'Replenishment delay and cost',
    'Late and missing bank-message rates',
    'Demand burst size',
    'MZN carry loss',
  ],
  holdOutFrom: HOLD_OUT_FROM,
}

export type SimPath = PathSpec & {
  accountId: string
  capGroup: string | null
}

export type SimAccount = {
  id: string
  currency: LedgerCurrency
  opening: number
  paused?: boolean
}

export type SimAction = {
  replenish: Array<{ from: string; to: string; amount: number }>
  reserve: Record<string, number>
  budgets: Record<string, number>
  vaultUse: number
}

export type ObservableCycle = {
  cycle: number
  date: string
  bankingDay: boolean
  weekday: number
  hourSast: number
  books: LedgerBooks
  belief: CapacityBelief
  observationsKnown: CapacityObservation[]
  demand: number
  obligationsDue: number
  freeZar: number
}

export type CycleResult = {
  cycle: number
  settledOnTime: number
  failedAttempts: number
  refunds: number
  missedDeadlines: number
  conserved: boolean
}

export type EpisodeResult = {
  cycles: CycleResult[]
  settledOnTime: number
  committedCapital: number
  failedAttempts: number
  refunds: number
  missedDeadlines: number
  deliveredZar: number
  floatRanOutDays: number
  onTimeShare: number
  valuePerFloatPerDay: number
}

const HOLIDAYS = new Set([
  '2026-01-01',
  '2026-03-21',
  '2026-04-03',
  '2026-04-06',
  '2026-04-27',
  '2026-05-01',
  '2026-06-16',
  '2026-08-09',
  '2026-09-24',
  '2026-12-16',
  '2026-12-25',
  '2026-12-26',
])

function mulberry32(seed: number): () => number {
  let t = seed >>> 0
  return () => {
    t += 0x6d2b79f5
    let r = Math.imul(t ^ (t >>> 15), 1 | t)
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r)
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}

function normal(rng: () => number): number {
  const u = Math.max(1e-12, rng())
  const v = Math.max(1e-12, rng())
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v)
}

function sampleDiscrete(rng: () => number, probs: number[]): number {
  let draw = rng()
  for (let i = 0; i < probs.length; i++) {
    draw -= probs[i]
    if (draw <= 0) return i
  }
  return probs.length - 1
}

export function addDays(isoDate: string, days: number): string {
  const ms = Date.parse(isoDate + 'T00:00:00.000Z') + days * 86_400_000
  return new Date(ms).toISOString().slice(0, 10)
}

export function isBankingDay(isoDate: string): boolean {
  const weekday = new Date(isoDate + 'T00:00:00.000Z').getUTCDay()
  if (weekday === 0 || weekday === 6) return false
  return !HOLIDAYS.has(isoDate)
}

function openingBooks(accounts: SimAccount[]): LedgerBooks {
  return {
    assets: accounts.map((account) => ({
      id: `liquid-${account.id}`,
      accountId: account.id,
      currency: account.currency,
      amount: account.opening,
      stage: 'liquid' as const,
    })),
    obligations: [],
    restrictions: [],
  }
}

function liquidAmount(books: LedgerBooks, accountId: string): number {
  return books.assets
    .filter((asset) => asset.accountId === accountId && asset.stage === 'liquid')
    .reduce((sum, asset) => sum + asset.amount, 0)
}

function setLiquid(books: LedgerBooks, accountId: string, currency: LedgerCurrency, amount: number): void {
  const others = books.assets.filter((asset) => !(asset.accountId === accountId && asset.stage === 'liquid'))
  books.assets = [
    ...others,
    {
      id: `liquid-${accountId}`,
      accountId,
      currency,
      amount: Math.max(0, amount),
      stage: 'liquid',
    },
  ]
}

export function defaultPaths(): SimPath[] {
  return [
    { id: 'bank-a', groupId: 'bank-a', accountId: 'zar', capGroup: null, mu: Math.log(80), rho: 0.85, sigma: 0.06, zeta: [0, -0.1, -0.24] },
    { id: 'bank-b', groupId: 'bank-b', accountId: 'zar', capGroup: 'bank-b', mu: Math.log(70), rho: 0.85, sigma: 0.06, zeta: [0, -0.1, -0.22] },
    { id: 'rail', groupId: 'rail', accountId: 'zar', capGroup: null, mu: Math.log(55), rho: 0.8, sigma: 0.07, zeta: [0, -0.03, -0.08] },
  ]
}

export function defaultAccounts(): SimAccount[] {
  return [
    { id: 'mzn', currency: 'MZN', opening: 40 },
    { id: 'zar', currency: 'ZAR', opening: 70 },
    { id: 'zar-hold', currency: 'ZAR', opening: 30 },
    { id: 'usd', currency: 'USD', opening: 0 },
    { id: 'usdc', currency: 'USDC', opening: 20 },
  ]
}

type PendingMessage = {
  arriveCycle: number
  observation: CapacityObservation
}

export function runEpisode(input: {
  seed: number
  startDate: string
  cycles: number
  paths?: SimPath[]
  accounts?: SimAccount[]
  guesses?: SimGuesses
  forceRegime?: number
  deliveryHours?: number | 'varied'
  choose: (view: ObservableCycle) => SimAction
  onCycle?: (view: ObservableCycle, action: SimAction, result: CycleResult) => void
}): EpisodeResult {
  const rng = mulberry32(input.seed)
  const paths = input.paths || defaultPaths()
  const accounts = (input.accounts || defaultAccounts()).map((account) => ({ ...account }))
  const guesses = input.guesses || DEFAULT_GUESSES
  const books = openingBooks(accounts)
  const xi = paths.map((path) => path.mu)
  let regime = input.forceRegime ?? 0
  const observations: CapacityObservation[] = []
  const pending: PendingMessage[] = []
  const replenishQueue: Array<{ arriveCycle: number; to: string; amount: number; currency: LedgerCurrency }> = []
  const floatReturns: Array<{ arriveCycle: number; arriveHour: number; amount: number }> = []
  const results: CycleResult[] = []
  let floatRanOutDays = 0
  let attemptedDays = 0
  const opening = assetTotals(books)
  const deliveredOut: Record<LedgerCurrency, number> = { MZN: 0, ZAR: 0, USD: 0, USDC: 0 }
  const costs: Record<LedgerCurrency, number> = { MZN: 0, ZAR: 0, USD: 0, USDC: 0 }

  const publish = (cycle: number, observation: CapacityObservation) => {
    const missing = rng() < guesses.missingMessageRate
    const late = !missing && rng() < guesses.lateMessageRate
    if (missing) return
    if (late) pending.push({ arriveCycle: cycle + 1, observation: { ...observation, arrivedCycle: cycle + 1 } })
    else observations.push({ ...observation, arrivedCycle: cycle })
  }

  for (let cycle = 0; cycle < input.cycles; cycle++) {
    const date = addDays(input.startDate, cycle)
    const weekday = new Date(date + 'T00:00:00.000Z').getUTCDay()
    const bankingDay = isBankingDay(date)
    if (input.forceRegime == null) regime = sampleDiscrete(rng, guesses.regimeTransition[regime])
    for (let i = 0; i < paths.length; i++) {
      const path = paths[i]
      xi[i] = path.mu + path.rho * (xi[i] - path.mu) + path.zeta[regime] + path.sigma * normal(rng)
    }

    for (const item of replenishQueue.filter((row) => row.arriveCycle === cycle)) {
      setLiquid(books, item.to, item.currency, liquidAmount(books, item.to) + item.amount)
    }
    for (const item of floatReturns) {
      if (!(item.amount > 0)) continue
      if (item.arriveCycle < cycle || (item.arriveCycle === cycle && item.arriveHour <= 0)) {
        setLiquid(books, 'zar', 'ZAR', liquidAmount(books, 'zar') + item.amount)
        item.amount = 0
      }
    }

    for (const message of pending.filter((row) => row.arriveCycle <= cycle)) {
      if (!observations.includes(message.observation)) observations.push(message.observation)
    }

    const mzn = accounts.find((account) => account.currency === 'MZN')
    if (mzn) {
      const held = liquidAmount(books, mzn.id)
      const loss = held * guesses.mznCarryLoss
      costs.MZN += loss
      setLiquid(books, mzn.id, 'MZN', held - loss)
    }

    const burst = rng() < 0.2 ? guesses.demandBurst : 1
    const demand = bankingDay ? Math.round((18 + rng() * 16) * burst) : 0
    if (demand > 0) {
      books.obligations.push({
        id: `due-${cycle}`,
        accountId: 'zar',
        currency: 'ZAR',
        amount: demand,
        dueAtMs: Date.parse(date + 'T09:00:00.000Z') + DEADLINE_HOURS * 3_600_000,
        kind: 'beneficiary',
      })
    }

    const known = observations.filter((observation) => observation.arrivedCycle <= cycle)
    const belief = filterCapacityBelief(paths, known, cycle, {
      ...defaultBeliefConfig(input.seed + cycle),
      particleCount: 180,
    })
    const view: ObservableCycle = {
      cycle,
      date,
      bankingDay,
      weekday,
      hourSast: 9,
      books: cloneBooks(books),
      belief,
      observationsKnown: known,
      demand,
      obligationsDue: books.obligations.reduce((sum, row) => sum + row.amount, 0),
      freeZar: freeFloatFor(books, 'zar', 'ZAR'),
    }
    const action = input.choose(view)

    books.restrictions = books.restrictions.filter((row) => row.kind !== 'reserve')
    for (const [accountId, amount] of Object.entries(action.reserve || {})) {
      const account = accounts.find((row) => row.id === accountId)
      if (!account || !(amount > 0)) continue
      books.restrictions.push({
        id: `reserve-${cycle}-${accountId}`,
        accountId,
        currency: account.currency,
        amount,
        kind: 'reserve',
      })
    }

    if (bankingDay) {
      for (const transfer of action.replenish || []) {
        const from = accounts.find((account) => account.id === transfer.from)
        const to = accounts.find((account) => account.id === transfer.to)
        if (!from || !to || from.paused || to.paused) continue
        if (from.currency !== to.currency) continue
        const free = freeFloatFor(books, from.id, from.currency)
        const amount = Math.max(0, Math.min(transfer.amount, free))
        if (!(amount > 0)) continue
        setLiquid(books, from.id, from.currency, liquidAmount(books, from.id) - amount)
        const landed = amount * (1 - guesses.replenishCost)
        costs[from.currency] += amount - landed
        replenishQueue.push({
          arriveCycle: cycle + guesses.replenishDelayCycles,
          to: to.id,
          amount: landed,
          currency: to.currency,
        })
        books.assets.push({
          id: `replenish-${cycle}-${from.id}-${to.id}`,
          accountId: from.id,
          currency: from.currency,
          amount: landed,
          stage: 'in_flight',
        })
      }
    }

    for (const item of replenishQueue.filter((row) => row.arriveCycle === cycle + guesses.replenishDelayCycles)) {
      books.assets = books.assets.filter((asset) => asset.stage !== 'in_flight' || !asset.id.startsWith(`replenish-${cycle}-`))
      void item
    }

    let settledOnTime = 0
    let failedAttempts = 0
    let refunds = 0
    let missedDeadlines = 0

    if (bankingDay && demand > 0) {
      attemptedDays += 1
      const routerPaths: RouterPath[] = paths.map((path) => ({
        id: path.id,
        accountId: path.accountId,
        currency: 'ZAR',
        capGroup: path.capGroup,
        fee: 0,
      }))
      const obligation = books.obligations.find((item) => item.id === `due-${cycle}`)
      let remaining = demand
      let hour = 0
      let ranOut = false
      while (remaining > 1e-9 && hour <= DEADLINE_HOURS) {
        for (const item of floatReturns.filter((row) => row.arriveCycle === cycle && row.arriveHour <= hour && row.arriveHour > 0)) {
          if (item.amount <= 0) continue
          setLiquid(books, 'zar', 'ZAR', liquidAmount(books, 'zar') + item.amount)
          item.amount = 0
        }
        const free = Math.max(0, freeFloatFor(books, 'zar', 'ZAR'))
        if (!(free > 0)) {
          const nextReturn = floatReturns
            .filter((row) => row.arriveCycle === cycle && row.arriveHour > hour && row.amount > 0)
            .sort((a, b) => a.arriveHour - b.arriveHour)[0]
          if (!nextReturn || nextReturn.arriveHour > DEADLINE_HOURS) {
            ranOut = true
            break
          }
          hour = nextReturn.arriveHour
          continue
        }
        const budgetCap = Object.keys(action.budgets || {}).length
          ? Object.values(action.budgets).reduce((sum, value) => sum + Math.max(0, value), 0)
          : free
        const allocation = allocateObligation({
          obligation: Math.min(remaining, free, budgetCap),
          paths: routerPaths,
          freeByAccount: { zar: Math.min(free, budgetCap) },
          caps: { 'bank-b': action.budgets['bank-b'] ?? 60 },
          belief: belief as CapacityBelief & { particles: Array<{ regime: number; xi: number[]; weight: number }> },
          pathSpecs: paths,
          grid: 5,
          rng,
        })

        let sent = 0
        for (const row of allocation.amounts) {
          const pathIndex = paths.findIndex((path) => path.id === row.pathId)
          const budget = action.budgets[row.pathId]
          const amount = budget == null ? row.amount : Math.min(row.amount, Math.max(0, budget))
          if (!(amount > 0)) continue
          const account = accounts.find((item) => item.id === 'zar')
          if (!account || account.paused) continue
          if (freeFloatFor(books, 'zar', 'ZAR') + 1e-9 < amount) continue
          setLiquid(books, 'zar', 'ZAR', liquidAmount(books, 'zar') - amount)
          const capacity = Math.exp(xi[pathIndex])
          const authorised = amount <= capacity
          const sampledHours =
            input.deliveryHours === 'varied' || input.deliveryHours == null
              ? DELIVERY_HOUR_CHOICES[Math.floor(rng() * DELIVERY_HOUR_CHOICES.length)]!
              : input.deliveryHours
          const delivered = authorised && rng() < guesses.theta && sampledHours <= DEADLINE_HOURS - hour
          if (!authorised) {
            failedAttempts += 1
            setLiquid(books, 'zar', 'ZAR', liquidAmount(books, 'zar') + amount)
            publish(cycle, {
              kind: 'declined',
              pathId: row.pathId,
              amount,
              cause: 'unexplained',
              executionCycle: cycle,
              arrivedCycle: cycle,
            })
            continue
          }
          publish(cycle, {
            kind: 'authorised',
            pathId: row.pathId,
            amount,
            executionCycle: cycle,
            arrivedCycle: cycle,
          })
          if (!delivered) {
            failedAttempts += 1
            const returnHour = hour + sampledHours
            floatReturns.push({
              arriveCycle: cycle + Math.floor(returnHour / 24),
              arriveHour: returnHour % 24,
              amount,
            })
            publish(cycle, {
              kind: 'authorised_undelivered',
              pathId: row.pathId,
              amount,
              executionCycle: cycle,
              arrivedCycle: cycle,
            })
            continue
          }
          deliveredOut.ZAR += amount
          settledOnTime += amount
          remaining -= amount
          sent += amount
          if (obligation) obligation.amount = Math.max(0, obligation.amount - amount)
          const returnHour = hour + sampledHours
          floatReturns.push({
            arriveCycle: cycle + Math.floor(returnHour / 24),
            arriveHour: returnHour % 24,
            amount,
          })
          publish(cycle, {
            kind: 'delivered',
            pathId: row.pathId,
            amount,
            executionCycle: cycle,
            arrivedCycle: cycle,
          })
        }
        if (!(sent > 0)) {
          const nextReturn = floatReturns
            .filter((row) => row.arriveCycle === cycle && row.arriveHour > hour && row.amount > 0)
            .sort((a, b) => a.arriveHour - b.arriveHour)[0]
          if (!nextReturn || nextReturn.arriveHour > DEADLINE_HOURS) {
            ranOut = freeFloatFor(books, 'zar', 'ZAR') <= 1e-9
            break
          }
          hour = nextReturn.arriveHour
        }
      }
      if (ranOut) floatRanOutDays += 1
    }

    for (const obligation of [...books.obligations]) {
      if (obligation.kind !== 'beneficiary') continue
      if (obligation.amount > 1e-9) {
        missedDeadlines += 1
        refunds += obligation.amount
      }
      books.obligations = books.obligations.filter((row) => row.id !== obligation.id)
    }

    for (const item of floatReturns) {
      if (!(item.amount > 0)) continue
      if (item.arriveCycle < cycle || (item.arriveCycle === cycle && item.arriveHour <= 24)) {
        setLiquid(books, 'zar', 'ZAR', liquidAmount(books, 'zar') + item.amount)
        item.amount = 0
      }
    }

    const now = assetTotals(books)
    const inFlight = books.assets
      .filter((asset) => asset.stage === 'in_flight')
      .reduce((sum, asset) => sum + asset.amount, 0)
    const pendingFloat = floatReturns.filter((row) => row.amount > 0).reduce((sum, row) => sum + row.amount, 0)
    const conserved = (['MZN', 'ZAR', 'USD', 'USDC'] as LedgerCurrency[]).every((currency) => {
      const recycled = currency === 'ZAR' ? deliveredOut.ZAR : 0
      const expected = opening[currency] - deliveredOut[currency] - costs[currency] + recycled
      const held = now[currency] + (currency === 'ZAR' ? pendingFloat : 0)
      return Math.abs(held - expected) <= 0.05 + inFlight
    })

    const cycleResult = { cycle, settledOnTime, failedAttempts, refunds, missedDeadlines, conserved }
    results.push(cycleResult)
    input.onCycle?.(view, action, cycleResult)
  }

  return {
    cycles: results,
    settledOnTime: results.reduce((sum, row) => sum + row.settledOnTime, 0),
    committedCapital: accounts.reduce((sum, account) => sum + account.opening, 0),
    failedAttempts: results.reduce((sum, row) => sum + row.failedAttempts, 0),
    refunds: results.reduce((sum, row) => sum + row.refunds, 0),
    missedDeadlines: results.reduce((sum, row) => sum + row.missedDeadlines, 0),
    deliveredZar: results.reduce((sum, row) => sum + row.settledOnTime, 0),
    floatRanOutDays,
    onTimeShare:
      results.reduce((sum, row) => sum + row.settledOnTime + row.refunds, 0) > 0
        ? results.reduce((sum, row) => sum + row.settledOnTime, 0) /
          results.reduce((sum, row) => sum + row.settledOnTime + row.refunds, 0)
        : 0,
    valuePerFloatPerDay:
      results.reduce((sum, row) => sum + row.settledOnTime, 0) /
      Math.max(1, accounts.find((account) => account.id === 'zar')?.opening || 1) /
      Math.max(1, attemptedDays),
  }
}

export function fixedPolicy(): (view: ObservableCycle) => SimAction {
  return () => ({
    replenish: [],
    reserve: { zar: 10 },
    budgets: {},
    vaultUse: 0,
  })
}
