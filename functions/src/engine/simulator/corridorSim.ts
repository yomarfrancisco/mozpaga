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
  type LedgerBooks,
  type LedgerCurrency,
} from '../control/ledgers'
import {
  chooseWithinPromise,
  learnSpeedsFromObservations,
  onTimeProbability,
  priorForPath,
  PROMISE_PROBABILITY,
  type RouteSpeedBelief,
} from '../speed/learn'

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
  /** Hidden from the engine. Typical hours until float returns. */
  typicalHours: number
  /** Hidden from the engine. Typical hours until the customer is paid. Defaults to typicalHours. */
  typicalCustomerHours?: number
  spreadHours: number
}

export type SpeedUse = 'none' | 'router' | 'controller' | 'both' | 'oracle'
export type FloatRegime = 'default' | 'plenty' | 'tight'
export type ClockMode =
  | 'coincide'
  | 'fast-customer-slow-recovery'
  | 'slow-customer-fast-recovery'
  | 'independent'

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
  speedBeliefs?: RouteSpeedBelief[]
  recoveryBeliefs?: RouteSpeedBelief[]
  hoursLeft?: number
  /** Present only when exposeOracle is set. Not available to production policies. */
  oracle?: {
    remainingCapacity: Record<string, number>
    typicalHours: Record<string, number>
  }
}

export type CycleResult = {
  cycle: number
  settledOnTime: number
  failedAttempts: number
  refunds: number
  missedDeadlines: number
  conserved: boolean
}

export type CapitalSources = {
  proprietaryZar: number
  reserveZar: number
  otherCurrency: number
  vaultUsdc: number
  historicalSum: number
}

export type UnsettledAccount = {
  demand: number
  settledOnTime: number
  unsettled: number
  reservedAtDecision: number
  freeAtDecision: number
  unusedFreeAtDeadline: number
  inFlightAtDeadline: number
  declinedAmount: number
  failedDeliveryAmount: number
  remainingCapacityAtDeadline: number
  lateOrMissingDelivery: number
  primaryCause: UnsettledCause
}

export type UnsettledCause =
  | 'none'
  | 'unused_deployable'
  | 'reserve'
  | 'failed_attempts'
  | 'delayed_recovery'
  | 'bank_capacity'
  | 'unavailable_capital'
  | 'deadline'

export type EpisodeResult = {
  cycles: CycleResult[]
  settledOnTime: number
  committedCapital: number
  capitalSources: CapitalSources
  failedAttempts: number
  refunds: number
  missedDeadlines: number
  deliveredZar: number
  floatRanOutDays: number
  onTimeShare: number
  valuePerFloatPerDay: number
  demandByCycle: number[]
  capitalUtilisation: number
  netContribution: number
  terminalLiquidZar: number
  unsettled: UnsettledAccount[]
  capitalHours: number
  customerHours: number
  recoveryHours: number
  amountByPath: Record<string, number>
  sameDayReuse: number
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

function hashLabel(label: string): number {
  let hash = 2166136261
  for (let i = 0; i < label.length; i++) {
    hash ^= label.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

function mixSeed(seed: number, cycle: number, channel: number, extra = 0): number {
  let mixed = (seed >>> 0) || 1
  mixed = Math.imul(mixed ^ (cycle + 0x9e3779b9), 0x85ebca6b)
  mixed = Math.imul(mixed ^ (channel + 0xc2b2ae35), 0x27d4eb2d)
  mixed = Math.imul(mixed ^ (extra + 0x165667b1), 0x9e3779b1)
  return mixed >>> 0
}

function capitalSourcesOf(accounts: SimAccount[]): CapitalSources {
  const opening = (id: string) => accounts.find((account) => account.id === id)?.opening || 0
  const proprietaryZar = opening('zar')
  const reserveZar = opening('zar-hold')
  const otherCurrency = accounts
    .filter((account) => account.currency === 'MZN' || account.currency === 'USD')
    .reduce((sum, account) => sum + account.opening, 0)
  const vaultUsdc = accounts
    .filter((account) => account.currency === 'USDC')
    .reduce((sum, account) => sum + account.opening, 0)
  return {
    proprietaryZar,
    reserveZar,
    otherCurrency,
    vaultUsdc,
    historicalSum: accounts.reduce((sum, account) => sum + account.opening, 0),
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

function reservedAmount(books: LedgerBooks, accountId: string, currency: LedgerCurrency): number {
  return books.restrictions
    .filter((row) => row.accountId === accountId && row.currency === currency)
    .reduce((sum, row) => sum + row.amount, 0)
}

/** Cash that can still be spent. Today's unpaid demand is not subtracted from the cash used to pay it. */
export function payableFloat(books: LedgerBooks, accountId: string, currency: LedgerCurrency): number {
  return Math.max(0, liquidAmount(books, accountId) - reservedAmount(books, accountId, currency))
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
    { id: 'bank-a', groupId: 'bank-a', accountId: 'zar', capGroup: null, mu: Math.log(80), rho: 0.85, sigma: 0.06, zeta: [0, -0.1, -0.24], typicalHours: 6, spreadHours: 1.5 },
    { id: 'bank-b', groupId: 'bank-b', accountId: 'zar', capGroup: 'bank-b', mu: Math.log(70), rho: 0.85, sigma: 0.06, zeta: [0, -0.1, -0.22], typicalHours: 14, spreadHours: 3 },
    { id: 'rail', groupId: 'rail', accountId: 'zar', capGroup: null, mu: Math.log(55), rho: 0.8, sigma: 0.07, zeta: [0, -0.03, -0.08], typicalHours: 10, spreadHours: 2.5 },
  ]
}

export function defaultAccounts(regime: FloatRegime = 'default'): SimAccount[] {
  const zar = regime === 'plenty' ? 140 : regime === 'tight' ? 22 : 70
  const hold = regime === 'plenty' ? 50 : regime === 'tight' ? 8 : 30
  return [
    { id: 'mzn', currency: 'MZN', opening: 40 },
    { id: 'zar', currency: 'ZAR', opening: zar },
    { id: 'zar-hold', currency: 'ZAR', opening: hold },
    { id: 'usd', currency: 'USD', opening: 0 },
    { id: 'usdc', currency: 'USDC', opening: 20 },
  ]
}

function timeOfDayShift(hourSast: number): number {
  if (hourSast < 12) return -1
  if (hourSast < 15) return 0.5
  return 2
}

function sampleDeliveryHours(
  path: SimPath,
  typicalHours: number,
  hourSast: number,
  rng: () => number,
  fixed?: number | 'varied'
): number {
  if (typeof fixed === 'number') return fixed
  if (fixed === 'varied') {
    const choice = DELIVERY_HOUR_CHOICES[Math.floor(rng() * DELIVERY_HOUR_CHOICES.length)] || typicalHours
    return Math.max(1, choice + timeOfDayShift(hourSast))
  }
  const draw = typicalHours + timeOfDayShift(hourSast) + path.spreadHours * normal(rng)
  return Math.max(1, draw)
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
  speedUse?: SpeedUse
  floatRegime?: FloatRegime
  paired?: boolean
  routing?: 'belief' | 'sequential'
  sequentialOrder?: string[]
  demandProfile?: 'default' | 'heterogeneous'
  exposeOracle?: boolean
  /** Research only. Default 5 preserves the historical comparator. */
  routerGrid?: number
  /** Research only. Default last preserves the historical comparator. */
  residualMode?: 'last' | 'symmetric' | 'split'
  /** Research only. When set, path budgets become allocator caps, matching live routing. */
  enforcePathBudgets?: boolean
  clockMode?: ClockMode
  recoveryAware?: boolean
  choose: (view: ObservableCycle) => SimAction
  onCycle?: (view: ObservableCycle, action: SimAction, result: CycleResult) => void
  onObservation?: (observation: CapacityObservation) => void
}): EpisodeResult {
  const historicalRng = mulberry32(input.seed)
  const paired = input.paired === true
  const routing = input.routing || 'belief'
  let cycle = 0
  let deliveryDraw = 0
  let messageDraw = 0
  const stream = (channel: number, extra = 0) =>
    paired ? mulberry32(mixSeed(input.seed, cycle, channel, extra)) : historicalRng
  const paths = input.paths || defaultPaths()
  const accounts = (input.accounts || defaultAccounts(input.floatRegime || 'default')).map((account) => ({ ...account }))
  const typicalHours = paths.map((path) => path.typicalHours)
  const pendingDeliveries: Array<{
    arriveCycle: number
    arriveHour: number
    pathId: string
    amount: number
    hours: number
    onTime: boolean
    executionCycle: number
    published: boolean
    counted: boolean
  }> = []
  const openSends: Array<{ pathId: string; amount: number; sentCycle: number; sentHour: number }> = []
  const guesses = input.guesses || DEFAULT_GUESSES
  const books = openingBooks(accounts)
  const xi = paths.map((path) => path.mu)
  let regime = input.forceRegime ?? 0
  const observations: CapacityObservation[] = []
  const pending: PendingMessage[] = []
  const replenishQueue: Array<{ arriveCycle: number; to: string; amount: number; currency: LedgerCurrency; assetId: string }> = []
  const floatReturns: Array<{ arriveCycle: number; arriveHour: number; amount: number; pathId?: string; hours?: number }> = []
  const results: CycleResult[] = []
  let floatRanOutDays = 0
  let attemptedDays = 0
  const demandByCycle: number[] = []
  const unsettled: UnsettledAccount[] = []
  let replenishCostZar = 0
  let capitalHours = 0
  let customerHours = 0
  let recoveryHours = 0
  let sameDayReuse = 0
  const recoveryObservations: Array<{ pathId: string; hours: number; amount: number }> = []
  const amountByPath: Record<string, number> = {}
  const opening = assetTotals(books)
  const deliveredOut: Record<LedgerCurrency, number> = { MZN: 0, ZAR: 0, USD: 0, USDC: 0 }
  const costs: Record<LedgerCurrency, number> = { MZN: 0, ZAR: 0, USD: 0, USDC: 0 }

  const publish = (cycle: number, observation: CapacityObservation) => {
    const messageRng = paired
      ? mulberry32(
          mixSeed(
            input.seed,
            cycle,
            4,
            hashLabel(`${observation.pathId}|${observation.kind}|${observationAmount(observation)}|${observation.executionCycle}|${messageDraw++}`)
          )
        )
      : historicalRng
    const missing = messageRng() < guesses.missingMessageRate
    const late = !missing && messageRng() < guesses.lateMessageRate
    if (missing) return
    if (late) pending.push({ arriveCycle: cycle + 1, observation: { ...observation, arrivedCycle: cycle + 1 } })
    else observations.push({ ...observation, arrivedCycle: cycle })
    input.onObservation?.({ ...observation, arrivedCycle: late ? cycle + 1 : cycle })
  }

  for (cycle = 0; cycle < input.cycles; cycle++) {
    deliveryDraw = 0
    messageDraw = 0
    const date = addDays(input.startDate, cycle)
    const weekday = new Date(date + 'T00:00:00.000Z').getUTCDay()
    const bankingDay = isBankingDay(date)
    const regimeRng = stream(1)
    const capacityRng = stream(2)
    const policyRng = stream(6)
    if (input.forceRegime == null) regime = sampleDiscrete(regimeRng, guesses.regimeTransition[regime])
    for (let i = 0; i < paths.length; i++) {
      const path = paths[i]
      xi[i] = path.mu + path.rho * (xi[i] - path.mu) + path.zeta[regime] + path.sigma * normal(capacityRng)
      typicalHours[i] = Math.max(2, Math.min(36, typicalHours[i]! + 0.2 * normal(capacityRng)))
    }
    const remainingCap = paths.map((_, index) => Math.exp(xi[index]!))

    books.restrictions = books.restrictions.filter((row) => row.kind !== 'reserve')

    for (const item of replenishQueue.filter((row) => row.arriveCycle === cycle)) {
      setLiquid(books, item.to, item.currency, liquidAmount(books, item.to) + item.amount)
      books.assets = books.assets.filter((asset) => asset.id !== item.assetId)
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

    const flushDeliveries = (upToCycle: number, upToHour: number) => {
      for (const item of pendingDeliveries) {
        if (item.arriveCycle > upToCycle || (item.arriveCycle === upToCycle && item.arriveHour > upToHour)) continue
        if (item.published) continue
        publish(item.arriveCycle, {
          kind: 'delivered',
          pathId: item.pathId,
          amount: item.amount,
          executionCycle: item.executionCycle,
          arrivedCycle: item.arriveCycle,
          deliveryHours: item.hours,
        })
        const openIndex = openSends.findIndex((row) => row.pathId === item.pathId && row.amount === item.amount)
        if (openIndex >= 0) openSends.splice(openIndex, 1)
        item.published = true
      }
    }
    flushDeliveries(cycle, 0)

    const mzn = accounts.find((account) => account.currency === 'MZN')
    if (mzn) {
      const held = liquidAmount(books, mzn.id)
      const loss = held * guesses.mznCarryLoss
      costs.MZN += loss
      setLiquid(books, mzn.id, 'MZN', held - loss)
    }

    const demandRng = stream(3)
    const burst = demandRng() < 0.2 ? guesses.demandBurst : 1
    let demand = bankingDay ? Math.round((18 + demandRng() * 16) * burst) : 0
    if (input.demandProfile === 'heterogeneous' && demand > 0) {
      const heteroRng = paired ? stream(7) : demandRng
      if (heteroRng() < 0.25) demand = Math.round(demand * 1.8)
    }
    demandByCycle.push(demand)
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
    const learned = learnSpeedsFromObservations([
      ...known.map((observation) => ({
        kind: observation.kind,
        pathId: observation.pathId,
        amount: 'amount' in observation ? observation.amount : 0,
        deliveryHours: 'deliveryHours' in observation ? observation.deliveryHours : undefined,
      })),
      ...openSends.map((row) => ({
        kind: 'authorised',
        pathId: row.pathId,
        amount: row.amount,
        censoredHours: Math.max(0, (cycle - row.sentCycle) * 24 + (9 - row.sentHour)),
      })),
    ])
    const speedUse = input.speedUse || 'none'
    const speedBeliefs =
      speedUse === 'oracle'
        ? paths.map((path, index) => ({
            pathId: path.id,
            meanHours: typicalHours[index]!,
            sdHours: path.spreadHours,
            meanCapacityZar: Math.exp(xi[index]!),
            sdCapacityZar: 1,
            sampleCount: 99,
            waitingCount: 0,
          }))
        : paths.map((path) => priorForPath(path.id, learned))
    const learnedRecovery = learnSpeedsFromObservations(
      recoveryObservations.map((row) => ({
        kind: 'delivered',
        pathId: row.pathId,
        amount: row.amount,
        deliveryHours: row.hours,
      }))
    )
    const recoveryBeliefs = paths.map((path) => priorForPath(path.id, learnedRecovery))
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
      freeZar: payableFloat(books, 'zar', 'ZAR'),
      speedBeliefs,
      recoveryBeliefs,
      hoursLeft: DEADLINE_HOURS,
      oracle: input.exposeOracle
        ? {
            remainingCapacity: Object.fromEntries(paths.map((path, index) => [path.id, Math.exp(xi[index]!)])),
            typicalHours: Object.fromEntries(paths.map((path, index) => [path.id, typicalHours[index]!])),
          }
        : undefined,
    }
    const rawAction = input.choose(view)
    const action = applySpeedBudgets(rawAction, view, speedUse)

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
        const free = payableFloat(books, from.id, from.currency)
        const amount = Math.max(0, Math.min(transfer.amount, free))
        if (!(amount > 0)) continue
        setLiquid(books, from.id, from.currency, liquidAmount(books, from.id) - amount)
        const landed = amount * (1 - guesses.replenishCost)
        costs[from.currency] += amount - landed
        if (from.currency === 'ZAR') replenishCostZar += amount - landed
        const assetId = `replenish-${cycle}-${from.id}-${to.id}`
        replenishQueue.push({
          arriveCycle: cycle + guesses.replenishDelayCycles,
          to: to.id,
          amount: landed,
          currency: to.currency,
          assetId,
        })
        books.assets.push({
          id: assetId,
          accountId: from.id,
          currency: from.currency,
          amount: landed,
          stage: 'in_flight',
        })
      }
    }

    let settledOnTime = 0
    let failedAttempts = 0
    let refunds = 0
    let missedDeadlines = 0
    let declinedAmount = 0
    let failedDeliveryAmount = 0
    const reservedAtDecision = Math.max(0, action.reserve.zar || 0)
    const freeAtDecision = payableFloat(books, 'zar', 'ZAR')

    if (bankingDay && demand > 0) {
      attemptedDays += 1
      const routerPaths: RouterPath[] = paths.map((path) => ({
        id: path.id,
        accountId: path.accountId,
        currency: 'ZAR',
        capGroup: path.capGroup,
        capGroups: input.enforcePathBudgets ? [path.id] : undefined,
        fee: 0,
      }))
      const obligation = books.obligations.find((item) => item.id === `due-${cycle}`)
      let outstanding = 0
      let hour = 0
      let ranOut = false
      const countArrived = (upToHour: number) => {
        for (const item of pendingDeliveries) {
          if (item.counted || item.executionCycle !== cycle || !item.onTime) continue
          if (item.arriveCycle !== cycle || item.arriveHour > upToHour) continue
          deliveredOut.ZAR += item.amount
          settledOnTime += item.amount
          outstanding = Math.max(0, outstanding - item.amount)
          if (obligation) obligation.amount = Math.max(0, obligation.amount - item.amount)
          item.counted = true
        }
      }
      let guard = 0
      while (hour <= DEADLINE_HOURS) {
        guard += 1
        if (guard > 5000) {
          throw new Error(
            `cycle loop exceeded seed=${input.seed} cycle=${cycle} hour=${hour} remaining=${Math.max(0, demand - settledOnTime - outstanding)}`
          )
        }
        for (const item of floatReturns.filter((row) => row.arriveCycle === cycle && row.arriveHour <= hour && row.arriveHour > 0)) {
          if (item.amount <= 0) continue
          setLiquid(books, 'zar', 'ZAR', liquidAmount(books, 'zar') + item.amount)
          if (item.pathId && item.hours != null) {
            recoveryObservations.push({ pathId: item.pathId, hours: item.hours, amount: item.amount })
          }
          item.amount = 0
        }
        flushDeliveries(cycle, hour)
        countArrived(hour)
        if (paired && outstanding <= 1e-9) outstanding = 0
        const remaining = Math.max(0, demand - settledOnTime - outstanding)
        if (!(remaining > 1e-9) && !(outstanding > 1e-9)) break
        const free = payableFloat(books, 'zar', 'ZAR')
        if (!(remaining > 1e-9) || !(free > 0)) {
          const nextEvent = [
            ...floatReturns
              .filter((row) => row.arriveCycle === cycle && row.arriveHour > hour && row.amount > 0)
              .map((row) => row.arriveHour),
            ...pendingDeliveries
              .filter((row) => row.arriveCycle === cycle && row.arriveHour > hour && !row.published)
              .map((row) => row.arriveHour),
          ].sort((a, b) => a - b)[0]
          if (nextEvent == null || nextEvent > DEADLINE_HOURS) {
            ranOut = !(free > 0) && remaining > 1e-9
            break
          }
          hour = nextEvent
          continue
        }
        const budgetCap = Object.keys(action.budgets || {}).length
          ? Object.values(action.budgets).reduce((sum, value) => sum + Math.max(0, value), 0)
          : free
        if (paired && !(budgetCap > 1e-9)) {
          const nextEvent = [
            ...floatReturns
              .filter((row) => row.arriveCycle === cycle && row.arriveHour > hour && row.amount > 0)
              .map((row) => row.arriveHour),
            ...pendingDeliveries
              .filter((row) => row.arriveCycle === cycle && row.arriveHour > hour && !row.published)
              .map((row) => row.arriveHour),
          ].sort((a, b) => a - b)[0]
          if (nextEvent == null || nextEvent > DEADLINE_HOURS) {
            ranOut = !(free > 0) && remaining > 1e-9
            break
          }
          hour = nextEvent
          continue
        }
        view.hourSast = 9 + hour
        view.hoursLeft = Math.max(0, DEADLINE_HOURS - hour)
        const useRouterSpeed = speedUse === 'router' || speedUse === 'both' || speedUse === 'oracle'
        const allocation =
          routing === 'sequential'
            ? sequentialAllocation(
                Math.min(remaining, free, budgetCap),
                paths,
                action.budgets,
                input.sequentialOrder
              )
            : allocateObligation({
                obligation: Math.min(remaining, free, budgetCap),
                paths: routerPaths,
                freeByAccount: { zar: Math.min(free, budgetCap) },
                caps: {
                  'bank-b': action.budgets['bank-b'] ?? 60,
                  ...(input.enforcePathBudgets && Object.keys(action.budgets || {}).length
                    ? Object.fromEntries(paths.map((path) => [path.id, Math.max(0, action.budgets[path.id] ?? 0)]))
                    : {}),
                },
                belief: belief as CapacityBelief & { particles: Array<{ regime: number; xi: number[]; weight: number }> },
                pathSpecs: paths,
                grid: input.routerGrid ?? 5,
                residualMode: input.residualMode,
                recoveryHoursByPath: input.recoveryAware
                  ? Object.fromEntries((view.recoveryBeliefs || []).map((row) => [row.pathId, row.meanHours]))
                  : undefined,
                recoveryWeight: input.recoveryAware
                  ? Math.max(0.25, Math.min(2, view.demand / Math.max(1, view.freeZar)))
                  : undefined,
                rng: policyRng,
                speedGate: useRouterSpeed
                  ? {
                      hoursLeft: view.hoursLeft,
                      minProbability: PROMISE_PROBABILITY,
                      routes: view.speedBeliefs || [],
                    }
                  : undefined,
              })

        let sent = 0
        for (const row of allocation.amounts) {
          const pathIndex = paths.findIndex((path) => path.id === row.pathId)
          const budget = action.budgets[row.pathId]
          const amount = budget == null ? row.amount : Math.min(row.amount, Math.max(0, budget))
          if (!(amount > (paired ? 1e-9 : 0))) continue
          const account = accounts.find((item) => item.id === 'zar')
          if (!account || account.paused) continue
          if (payableFloat(books, 'zar', 'ZAR') + 1e-9 < amount) continue
          setLiquid(books, 'zar', 'ZAR', liquidAmount(books, 'zar') - amount)
          const authorised = amount <= remainingCap[pathIndex]!
          const path = paths[pathIndex]!
          const outcomeRng = paired
            ? mulberry32(mixSeed(input.seed, cycle, 5, hashLabel(`${row.pathId}|${deliveryDraw++}|${amount}`)))
            : historicalRng
          const sampledHours = sampleDeliveryHours(
            path,
            typicalHours[pathIndex]!,
            9 + hour,
            outcomeRng,
            input.deliveryHours
          )
          const clockMode = input.clockMode || 'coincide'
          const clockRng = paired
            ? mulberry32(mixSeed(input.seed, cycle, 8, hashLabel(`${row.pathId}|${deliveryDraw}|${amount}|clock`)))
            : outcomeRng
          const customerTypical = path.typicalCustomerHours ?? typicalHours[pathIndex]!
          const customerSample =
            clockMode === 'coincide' && path.typicalCustomerHours == null
              ? sampledHours
              : clockMode === 'fast-customer-slow-recovery'
                ? Math.max(1, sampledHours * 0.6)
                : clockMode === 'slow-customer-fast-recovery'
                  ? Math.max(1, sampledHours * 1.5)
                  : sampleDeliveryHours(path, customerTypical, 9 + hour, clockRng, input.deliveryHours)
          const recoverySample =
            clockMode === 'coincide' && path.typicalCustomerHours == null
              ? sampledHours
              : clockMode === 'fast-customer-slow-recovery'
                ? Math.max(1, sampledHours * 1.6)
                : clockMode === 'slow-customer-fast-recovery'
                  ? Math.max(1, sampledHours * 0.6)
                  : sampleDeliveryHours(path, typicalHours[pathIndex]!, 9 + hour, clockRng, input.deliveryHours)
          const willDeliver = authorised && outcomeRng() < guesses.theta
          if (!authorised) {
            failedAttempts += 1
            declinedAmount += amount
            setLiquid(books, 'zar', 'ZAR', liquidAmount(books, 'zar') + amount)
            if (paired && routing === 'sequential') action.budgets[row.pathId] = 0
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
          remainingCap[pathIndex] = Math.max(0, remainingCap[pathIndex]! - amount)
          publish(cycle, {
            kind: 'authorised',
            pathId: row.pathId,
            amount,
            executionCycle: cycle,
            arrivedCycle: cycle,
          })
          openSends.push({ pathId: row.pathId, amount, sentCycle: cycle, sentHour: 9 + hour })
          const returnHour = hour + recoverySample
          const customerHour = hour + customerSample
          floatReturns.push({
            arriveCycle: cycle + Math.floor(returnHour / 24),
            arriveHour: returnHour % 24,
            amount,
            pathId: row.pathId,
            hours: recoverySample,
          })
          outstanding += amount
          capitalHours += amount * recoverySample
          customerHours += amount * customerSample
          recoveryHours += amount * recoverySample
          amountByPath[row.pathId] = (amountByPath[row.pathId] || 0) + amount
          if (hour > 0) sameDayReuse += amount
          if (willDeliver) {
            pendingDeliveries.push({
              arriveCycle: cycle + Math.floor(customerHour / 24),
              arriveHour: customerHour % 24,
              pathId: row.pathId,
              amount,
              hours: customerSample,
              onTime: customerSample <= DEADLINE_HOURS - hour,
              executionCycle: cycle,
              published: false,
              counted: false,
            })
          } else {
            failedAttempts += 1
            failedDeliveryAmount += amount
          }
          sent += amount
        }
        if (!(sent > 0)) {
          const remainingBudget = Object.values(action.budgets || {}).reduce((sum, value) => sum + Math.max(0, value), 0)
          if (paired && routing === 'sequential' && remainingBudget > 1e-9) continue
          const nextEvent = [
            ...floatReturns
              .filter((row) => row.arriveCycle === cycle && row.arriveHour > hour && row.amount > 0)
              .map((row) => row.arriveHour),
            ...pendingDeliveries
              .filter((row) => row.arriveCycle === cycle && row.arriveHour > hour && !row.published)
              .map((row) => row.arriveHour),
          ].sort((a, b) => a - b)[0]
          if (nextEvent == null || nextEvent > DEADLINE_HOURS) {
            ranOut = payableFloat(books, 'zar', 'ZAR') <= 1e-9
            break
          }
          hour = nextEvent
        }
      }
      flushDeliveries(cycle, DEADLINE_HOURS)
      countArrived(DEADLINE_HOURS)
      if (ranOut) floatRanOutDays += 1
      const unusedFreeAtDeadline = payableFloat(books, 'zar', 'ZAR')
      const inFlightAtDeadline = floatReturns
        .filter((row) => row.amount > 0)
        .reduce((sum, row) => sum + row.amount, 0)
      const remainingCapacityAtDeadline = remainingCap.reduce((sum, value) => sum + Math.max(0, value), 0)
      const lateOrMissingDelivery = Math.max(0, outstanding)
      const unsettledAmount = Math.max(0, demand - settledOnTime)
      unsettled.push({
        demand,
        settledOnTime,
        unsettled: unsettledAmount,
        reservedAtDecision,
        freeAtDecision,
        unusedFreeAtDeadline,
        inFlightAtDeadline,
        declinedAmount,
        failedDeliveryAmount,
        remainingCapacityAtDeadline,
        lateOrMissingDelivery,
        primaryCause: classifyUnsettled({
          unsettled: unsettledAmount,
          unusedFreeAtDeadline,
          remainingCapacityAtDeadline,
          reservedAtDecision,
          freeAtDecision,
          demand,
          declinedAmount,
          failedDeliveryAmount,
          inFlightAtDeadline,
          lateOrMissingDelivery,
        }),
      })
    } else if (demand > 0) {
      unsettled.push({
        demand,
        settledOnTime: 0,
        unsettled: demand,
        reservedAtDecision,
        freeAtDecision,
        unusedFreeAtDeadline: payableFloat(books, 'zar', 'ZAR'),
        inFlightAtDeadline: 0,
        declinedAmount: 0,
        failedDeliveryAmount: 0,
        remainingCapacityAtDeadline: remainingCap.reduce((sum, value) => sum + Math.max(0, value), 0),
        lateOrMissingDelivery: 0,
        primaryCause: 'deadline',
      })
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
    const pendingFloat = floatReturns.filter((row) => row.amount > 0).reduce((sum, row) => sum + row.amount, 0)
    const conserved = (['MZN', 'ZAR', 'USD', 'USDC'] as LedgerCurrency[]).every((currency) => {
      const recycled = currency === 'ZAR' ? deliveredOut.ZAR : 0
      const expected = opening[currency] - deliveredOut[currency] - costs[currency] + recycled
      const held = now[currency] + (currency === 'ZAR' ? pendingFloat : 0)
      return Math.abs(held - expected) <= 0.05
    })

    const cycleResult = { cycle, settledOnTime, failedAttempts, refunds, missedDeadlines, conserved }
    results.push(cycleResult)
    input.onCycle?.(view, action, cycleResult)
  }

  const sources = capitalSourcesOf(accounts)
  const settledOnTime = results.reduce((sum, row) => sum + row.settledOnTime, 0)
  const refunds = results.reduce((sum, row) => sum + row.refunds, 0)
  const missedDeadlines = results.reduce((sum, row) => sum + row.missedDeadlines, 0)
  const workingCapital = Math.max(1, sources.proprietaryZar + sources.reserveZar)
  return {
    cycles: results,
    settledOnTime,
    committedCapital: sources.historicalSum,
    capitalSources: sources,
    failedAttempts: results.reduce((sum, row) => sum + row.failedAttempts, 0),
    refunds,
    missedDeadlines,
    deliveredZar: settledOnTime,
    floatRanOutDays,
    onTimeShare:
      settledOnTime + refunds > 0 ? settledOnTime / (settledOnTime + refunds) : 0,
    valuePerFloatPerDay: settledOnTime / Math.max(1, sources.proprietaryZar) / Math.max(1, attemptedDays),
    demandByCycle,
    capitalUtilisation: settledOnTime / workingCapital,
    netContribution: 0.03 * settledOnTime - 0.03 * refunds - 0.25 * missedDeadlines - replenishCostZar,
    terminalLiquidZar: liquidAmount(books, 'zar') + liquidAmount(books, 'zar-hold'),
    unsettled,
    capitalHours,
    customerHours,
    recoveryHours,
    amountByPath,
    sameDayReuse,
  }
}

function classifyUnsettled(input: {
  unsettled: number
  unusedFreeAtDeadline: number
  remainingCapacityAtDeadline: number
  reservedAtDecision: number
  freeAtDecision: number
  demand: number
  declinedAmount: number
  failedDeliveryAmount: number
  inFlightAtDeadline: number
  lateOrMissingDelivery: number
}): UnsettledCause {
  if (!(input.unsettled > 1e-9)) return 'none'
  if (input.unusedFreeAtDeadline > 1 && input.remainingCapacityAtDeadline > 1) return 'unused_deployable'
  if (input.reservedAtDecision > 1 && input.freeAtDecision + 1e-9 < input.demand) return 'reserve'
  if (input.declinedAmount + input.failedDeliveryAmount > 1) return 'failed_attempts'
  if (input.remainingCapacityAtDeadline <= 1) return 'bank_capacity'
  if (input.inFlightAtDeadline > 1 || input.lateOrMissingDelivery > 1) return 'delayed_recovery'
  if (input.freeAtDecision <= 1) return 'unavailable_capital'
  return 'deadline'
}

function observationAmount(observation: CapacityObservation): number {
  if ('amount' in observation) return observation.amount
  if ('requested' in observation) return observation.requested
  return 0
}

function sequentialAllocation(
  obligation: number,
  paths: SimPath[],
  budgets: Record<string, number>,
  order?: string[]
): { amounts: Array<{ pathId: string; amount: number }> } {
  const budgetOrder = Object.keys(budgets).filter((id) => (budgets[id] || 0) > 0)
  const sequence = (order?.length ? order : budgetOrder.length ? budgetOrder : paths.map((path) => path.id))
    .map((id) => paths.find((path) => path.id === id))
    .filter((path): path is SimPath => Boolean(path))
  let left = Math.max(0, obligation)
  const amounts: Array<{ pathId: string; amount: number }> = []
  for (const path of sequence) {
    if (!(left > 1e-9)) break
    const budget = budgets[path.id]
    const take = Math.max(0, Math.min(left, budget == null ? left : budget))
    if (!(take > 1e-9)) continue
    amounts.push({ pathId: path.id, amount: take })
    left -= take
  }
  return { amounts }
}

function applySpeedBudgets(action: SimAction, view: ObservableCycle, speedUse: SpeedUse): SimAction {
  if (speedUse !== 'controller' && speedUse !== 'both' && speedUse !== 'oracle') return action
  const budgets = { ...action.budgets }
  for (const route of view.speedBeliefs || []) {
    if (onTimeProbability(route, view.hoursLeft ?? 18) < PROMISE_PROBABILITY) budgets[route.pathId] = 0
  }
  return { ...action, budgets }
}

export function fixedPolicy(): (view: ObservableCycle) => SimAction {
  return () => ({
    replenish: [],
    reserve: { zar: 10 },
    budgets: {},
    vaultUse: 0,
  })
}
