/**
 * Validated continuous-demand environment.
 * Historical corridorSim and research-demand-environments.ts stay unchanged.
 */

import { defaultBeliefConfig, filterCapacityBelief, type CapacityObservation, type PathSpec } from '../belief/capacityBelief'
import { allocateObligation, type ResidualMode, type RouterPath } from '../allocation/correlatedRouter'
import type { ObservableCycle, SimAction, SimPath } from './corridorSim'
import { defaultAccounts } from './corridorSim'
import {
  applyDueEvents,
  classifyInvoice,
  reconcileDemand,
  scoreLedger,
  type DemandScore,
  type LedgerInvoice,
  type PaymentEvent,
  type RecoveryEvent,
} from './demandLedger'
import type { RouteSpeedBelief } from '../speed/learn'

export const DEMAND_START = '2026-12-13'
export const DEMAND_CYCLES = 8
export const SHARED_DAY_DEADLINE = 18
export const DRAIN_HOURS = 48

export type DemandMode = 'fixed' | 'queued' | 'arriving'
export type AdmissionMode = 'accept-all' | 'commitment-safe'
export type AdmissionSpec =
  | 'commitment-safe'
  | 'capital-only'
  | 'speed-only'
  | 'liquid-only'
  | 'funded-clock'
  | 'probability-80'
export type DeadlineMode =
  | 'synthetic-stress'
  | 'rolling-18-present'
  | 'rolling-18-accept'
  | 'rolling-18-instruct'
  | 'banking-window'
export type RecoveryMode = 'off' | 'current' | 'deadline-aware' | 'useful-recovery'
export type CalendarMode = 'experimental' | 'live-known'
export type BankCondition =
  | 'coincide'
  | 'independent'
  | 'customer-fast-recovery-slow'
  | 'customer-slow-recovery-fast'
  | 'path-conflict'
  | 'fragmented-liquidity'
  | 'unseen-conflict'

export type PolicyFn = (view: ObservableCycle) => SimAction

export type ValidatedEpisode = DemandScore & {
  onTimePresented: number
  onTimeAccepted: number
  onTimeCount: number
  acceptedCount: number
  lateCount: number
  breachCount: number
  countReliability: number
  amountReliability: number
  meanPresentToInstruct: number
  reconOk: boolean
  traces: InvoiceTrace[]
  pathFunded: Record<string, number>
  pathCapitalHours: Record<string, number>
  meanLiquid: number
  meanHold: number
  meanReserved: number
  meanOpenNeed: number
  meanDeployed: number
  replenished: number
  idleWithOpenDemand: number
  admissionChecks: number
  admissionAccepted: number
  refusedSpeed: number
  refusedCapital: number
  acceptedReconcileGap: number
  commercialOnTime: number
  commercialLate: number
  commercialUnfunded: number
  commercialBreachCount: number
  commercialAmountReliability: number
  commercialCountReliability: number
  meanOwned: number
  meanDeployable: number
  meanRestricted: number
  meanInFlight: number
  reuseDeployed: number
  decisionTraces: DecisionTrace[]
}

export type DecisionTrace = {
  now: number
  invoiceId: string
  amount: number
  accepted: boolean
  reason: string
  liquid: number
  hold: number
  openNeed: number
}

export type InvoiceTrace = {
  id: string
  amount: number
  arriveAt: number
  deadlineAt: number
  acceptedAt: number | null
  refused: boolean
  pathId: string | null
  fundedAt: number | null
  customerPaidAt: number | null
  recoveredAt: number | null
  classification: string
}

function mulberry32(seed: number) {
  let t = seed >>> 0
  return () => {
    t += 0x6d2b79f5
    let r = Math.imul(t ^ (t >>> 15), 1 | t)
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r)
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}

function hashId(value: string): number {
  let hash = 2166136261
  for (let i = 0; i < value.length; i++) hash = Math.imul(hash ^ value.charCodeAt(i), 16777619)
  return hash >>> 0
}

function mixSeed(seed: number, cycle: number, channel: number, extra = 0) {
  return (Math.imul(seed ^ (cycle + 1) * 0x9e3779b1, 0x85ebca6b) ^ Math.imul(channel + 1, 0xc2b2ae35) ^ extra) >>> 0
}

export function banksFor(condition: BankCondition): SimPath[] {
  const base = {
    accountId: 'zar',
    rho: 0.85,
    sigma: 0.06,
  }
  if (condition === 'coincide') {
    return [
      { id: 'bank-a', groupId: 'bank-a', capGroup: null, mu: Math.log(80), zeta: [0, -0.1, -0.24], typicalHours: 8, typicalCustomerHours: 8, spreadHours: 1.5, ...base },
      { id: 'bank-b', groupId: 'bank-b', capGroup: 'bank-b', mu: Math.log(70), zeta: [0, -0.1, -0.22], typicalHours: 12, typicalCustomerHours: 12, spreadHours: 3, ...base },
      { id: 'rail', groupId: 'rail', capGroup: null, mu: Math.log(55), rho: 0.8, sigma: 0.07, zeta: [0, -0.03, -0.08], typicalHours: 10, typicalCustomerHours: 10, spreadHours: 2.5, accountId: 'zar' },
    ]
  }
  if (condition === 'independent') {
    return [
      { id: 'bank-a', groupId: 'bank-a', capGroup: null, mu: Math.log(80), zeta: [0, -0.1, -0.24], typicalHours: 9, typicalCustomerHours: 7, spreadHours: 1.5, ...base },
      { id: 'bank-b', groupId: 'bank-b', capGroup: 'bank-b', mu: Math.log(70), zeta: [0, -0.1, -0.22], typicalHours: 11, typicalCustomerHours: 13, spreadHours: 3, ...base },
      { id: 'rail', groupId: 'rail', capGroup: null, mu: Math.log(55), rho: 0.8, sigma: 0.07, zeta: [0, -0.03, -0.08], typicalHours: 14, typicalCustomerHours: 8, spreadHours: 2.5, accountId: 'zar' },
    ]
  }
  if (condition === 'customer-fast-recovery-slow') {
    return [
      { id: 'bank-a', groupId: 'bank-a', capGroup: null, mu: Math.log(80), zeta: [0, -0.1, -0.24], typicalHours: 16, typicalCustomerHours: 6, spreadHours: 1.5, ...base },
      { id: 'bank-b', groupId: 'bank-b', capGroup: 'bank-b', mu: Math.log(70), zeta: [0, -0.1, -0.22], typicalHours: 16, typicalCustomerHours: 6, spreadHours: 3, ...base },
      { id: 'rail', groupId: 'rail', capGroup: null, mu: Math.log(55), rho: 0.8, sigma: 0.07, zeta: [0, -0.03, -0.08], typicalHours: 14, typicalCustomerHours: 6, spreadHours: 2.5, accountId: 'zar' },
    ]
  }
  if (condition === 'customer-slow-recovery-fast') {
    return [
      { id: 'bank-a', groupId: 'bank-a', capGroup: null, mu: Math.log(80), zeta: [0, -0.1, -0.24], typicalHours: 6, typicalCustomerHours: 16, spreadHours: 1.5, ...base },
      { id: 'bank-b', groupId: 'bank-b', capGroup: 'bank-b', mu: Math.log(70), zeta: [0, -0.1, -0.22], typicalHours: 6, typicalCustomerHours: 16, spreadHours: 3, ...base },
      { id: 'rail', groupId: 'rail', capGroup: null, mu: Math.log(55), rho: 0.8, sigma: 0.07, zeta: [0, -0.03, -0.08], typicalHours: 6, typicalCustomerHours: 16, spreadHours: 2.5, accountId: 'zar' },
    ]
  }
  if (condition === 'unseen-conflict') {
    return [
      { id: 'bank-a', groupId: 'bank-a', capGroup: null, mu: Math.log(62), zeta: [0, -0.12, -0.28], typicalHours: 14, typicalCustomerHours: 7, spreadHours: 2, ...base },
      { id: 'bank-b', groupId: 'bank-b', capGroup: 'bank-b', mu: Math.log(58), zeta: [0, -0.08, -0.2], typicalHours: 7, typicalCustomerHours: 15, spreadHours: 2.5, ...base },
      { id: 'rail', groupId: 'rail', capGroup: null, mu: Math.log(48), rho: 0.8, sigma: 0.07, zeta: [0, -0.04, -0.1], typicalHours: 11, typicalCustomerHours: 9, spreadHours: 2, accountId: 'zar' },
    ]
  }
  if (condition === 'fragmented-liquidity') {
    return [
      { id: 'bank-a', groupId: 'bank-a', capGroup: 'bank-a', mu: Math.log(28), zeta: [0, -0.1, -0.24], typicalHours: 16, typicalCustomerHours: 6, spreadHours: 1.5, ...base },
      { id: 'bank-b', groupId: 'bank-b', capGroup: 'bank-b', mu: Math.log(24), zeta: [0, -0.1, -0.22], typicalHours: 6, typicalCustomerHours: 16, spreadHours: 3, ...base },
      { id: 'rail', groupId: 'rail', capGroup: 'rail', mu: Math.log(18), rho: 0.8, sigma: 0.07, zeta: [0, -0.03, -0.08], typicalHours: 10, typicalCustomerHours: 10, spreadHours: 2.5, accountId: 'zar' },
    ]
  }
  return [
    { id: 'bank-a', groupId: 'bank-a', capGroup: null, mu: Math.log(80), zeta: [0, -0.1, -0.24], typicalHours: 16, typicalCustomerHours: 6, spreadHours: 1.5, ...base },
    { id: 'bank-b', groupId: 'bank-b', capGroup: 'bank-b', mu: Math.log(70), zeta: [0, -0.1, -0.22], typicalHours: 6, typicalCustomerHours: 16, spreadHours: 3, ...base },
    { id: 'rail', groupId: 'rail', capGroup: null, mu: Math.log(55), rho: 0.8, sigma: 0.07, zeta: [0, -0.03, -0.08], typicalHours: 10, typicalCustomerHours: 10, spreadHours: 2.5, accountId: 'zar' },
  ]
}

function invoicesForDay(seed: number, cycle: number, deadlineMode: DeadlineMode): LedgerInvoice[] {
  const rng = mulberry32(mixSeed(seed, cycle, 3))
  const count = 6 + Math.floor(rng() * 4)
  const invoices: LedgerInvoice[] = []
  for (let i = 0; i < count; i++) {
    const amount = 4 + Math.round(rng() * 8)
    const arriveHour = Math.floor(rng() * 8)
    const arriveAt = cycle * 24 + arriveHour
    const syntheticDeadline = cycle * 24 + Math.min(SHARED_DAY_DEADLINE, arriveHour + 8 + Math.floor(rng() * 8))
    const deadlineAt =
      deadlineMode === 'synthetic-stress'
        ? syntheticDeadline
        : deadlineMode === 'rolling-18-present'
          ? arriveAt + SHARED_DAY_DEADLINE
          : arriveAt + SHARED_DAY_DEADLINE + DRAIN_HOURS
    invoices.push({
      id: `c${cycle}-i${i}`,
      amount,
      arriveAt,
      deadlineAt,
      acceptedAt: null,
      refused: false,
      funded: 0,
      settled: 0,
      customerPaidAt: null,
      recoveredAt: null,
      pathId: null,
      bankDeclined: 0,
    })
  }
  return invoices
}

function shufflePathEconomics(paths: SimPath[], seed: number): SimPath[] {
  const rng = mulberry32(mixSeed(seed, 0, 11))
  const clocks = paths.map((path) => ({
    typicalHours: path.typicalHours,
    typicalCustomerHours: path.typicalCustomerHours,
    mu: path.mu,
  }))
  for (let i = clocks.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    const tmp = clocks[i]!
    clocks[i] = clocks[j]!
    clocks[j] = tmp
  }
  return paths.map((path, index) => ({ ...path, ...clocks[index]! }))
}

function applyLeadershipShift(paths: SimPath[]): SimPath[] {
  if (paths.length < 2) return paths
  const first = paths[0]!
  const second = paths[1]!
  return paths.map((path, index) => {
    if (index === 0) {
      return {
        ...path,
        typicalHours: second.typicalHours,
        typicalCustomerHours: second.typicalCustomerHours,
      }
    }
    if (index === 1) {
      return {
        ...path,
        typicalHours: first.typicalHours,
        typicalCustomerHours: first.typicalCustomerHours,
      }
    }
    return path
  })
}

function isOpenDay(weekday: number, calendar: CalendarMode): boolean {
  if (calendar === 'live-known') return weekday !== 0
  return weekday !== 0 && weekday !== 6
}

function admissionHoursLeft(invoice: LedgerInvoice, now: number, deadlineMode: DeadlineMode): number {
  if (deadlineMode === 'rolling-18-instruct' || deadlineMode === 'banking-window') return SHARED_DAY_DEADLINE
  if (deadlineMode === 'rolling-18-accept') return SHARED_DAY_DEADLINE
  return invoice.deadlineAt - now
}

function priorSpeed(pathId: string): RouteSpeedBelief {
  return { pathId, meanHours: 12, sdHours: 6, meanCapacityZar: 50, sdCapacityZar: 20, sampleCount: 0, waitingCount: 0 }
}

function updateMean(belief: RouteSpeedBelief, hours: number): RouteSpeedBelief {
  const n = belief.sampleCount + 1
  const mean = belief.sampleCount === 0 ? hours : (belief.meanHours * belief.sampleCount + hours) / n
  return { ...belief, meanHours: mean, sampleCount: n }
}

function booksOf(liquid: number, hold: number) {
  return {
    assets: [
      { id: 'zar', accountId: 'zar', currency: 'ZAR' as const, amount: liquid, stage: 'liquid' as const },
      { id: 'zar-hold', accountId: 'zar-hold', currency: 'ZAR' as const, amount: hold, stage: 'liquid' as const },
      { id: 'usdc', accountId: 'usdc', currency: 'USDC' as const, amount: 20, stage: 'liquid' as const },
    ],
    obligations: [],
    restrictions: [],
  }
}

/** Decision-time admission. Hidden clocks are not used. */
export function admissionDecision(input: {
  invoice: LedgerInvoice
  now: number
  liquid: number
  open: LedgerInvoice[]
  speedBeliefs: RouteSpeedBelief[]
  recoveryBeliefs: RouteSpeedBelief[]
  paths: SimPath[]
  hoursLeft?: number
  admissionScale?: number
  spec?: AdmissionSpec
  fundedAt?: Map<string, number>
}): { accept: boolean; reason: 'ok' | 'speed' | 'capital' | 'late' } {
  const hoursLeft = input.hoursLeft ?? input.invoice.deadlineAt - input.now
  if (!(hoursLeft > 0)) return { accept: false, reason: 'late' }
  const spec = input.spec ?? 'commitment-safe'
  const scale = input.admissionScale ?? 1
  const speedOk =
    spec === 'capital-only' || spec === 'liquid-only'
      ? true
      : spec === 'probability-80'
        ? input.paths.some((path) => {
            const belief = input.speedBeliefs.find((row) => row.pathId === path.id)
            const mean = belief?.meanHours ?? 12
            const sd = Math.max(1, belief?.sdHours ?? 6)
            const z = (hoursLeft - mean * scale) / sd
            const p = 0.5 * (1 + erfApprox(z / Math.SQRT2))
            return p >= 0.8
          })
        : input.paths.some((path) => {
            const customer = input.speedBeliefs.find((row) => row.pathId === path.id)?.meanHours ?? 12
            return customer * scale <= hoursLeft + 1e-9
          })
  if (!speedOk) return { accept: false, reason: 'speed' }
  if (spec === 'speed-only') return { accept: true, reason: 'ok' }
  const existingNeed = input.open.reduce((sum, row) => sum + Math.max(0, row.amount - row.funded), 0)
  const soonestRecovery = Math.min(
    ...input.paths.map((path) => input.recoveryBeliefs.find((row) => row.pathId === path.id)?.meanHours ?? 12)
  )
  const recoveriesBeforeDeadline =
    spec === 'liquid-only'
      ? 0
      : input.open
          .filter((row) => row.funded > 0 && row.recoveredAt == null)
          .reduce((sum, row) => {
            const started =
              spec === 'funded-clock' ? (input.fundedAt?.get(row.id) ?? row.acceptedAt ?? input.now) : (row.acceptedAt ?? input.now)
            return started + soonestRecovery <= input.invoice.deadlineAt ? sum + row.funded : sum
          }, 0)
  const capitalOk = input.liquid + recoveriesBeforeDeadline + 1e-9 >= existingNeed + input.invoice.amount
  return capitalOk ? { accept: true, reason: 'ok' } : { accept: false, reason: 'capital' }
}

function erfApprox(x: number): number {
  const sign = x < 0 ? -1 : 1
  const a = Math.abs(x)
  const t = 1 / (1 + 0.3275911 * a)
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-a * a)
  return sign * y
}

export function canAcceptWithoutCompromising(input: {
  invoice: LedgerInvoice
  now: number
  liquid: number
  open: LedgerInvoice[]
  speedBeliefs: RouteSpeedBelief[]
  recoveryBeliefs: RouteSpeedBelief[]
  paths: SimPath[]
  hoursLeft?: number
  admissionScale?: number
  spec?: AdmissionSpec
  fundedAt?: Map<string, number>
}): boolean {
  return admissionDecision(input).accept
}

export function runValidatedEpisode(input: {
  seed: number
  mode: DemandMode
  condition: BankCondition
  admission: AdmissionMode
  choose: PolicyFn
  recoveryAware?: boolean
  residualMode?: ResidualMode
  particleCount?: number
  trace?: boolean
  deadlineMode?: DeadlineMode
  calendar?: CalendarMode
  cycles?: number
  warmupCycles?: number
  admissionScale?: number
  admissionSpec?: AdmissionSpec
  shuffleEconomics?: boolean
  leadershipShiftAt?: number
  openingZar?: number
  openingHold?: number
  acceptDelayHours?: number
  instructDelayHours?: number
  stochasticClocks?: boolean
  clockCorrelation?: number
  replenishDelayHours?: number
  replenishCost?: number
  observationKeep?: number
  liquidityShockAt?: number
  liquidityShockScale?: number
  recoveryMode?: RecoveryMode
  decisionTrace?: boolean
}): ValidatedEpisode {
  const deadlineMode = input.deadlineMode ?? 'synthetic-stress'
  const calendar = input.calendar ?? (deadlineMode === 'banking-window' ? 'live-known' : 'experimental')
  const cycles = input.cycles ?? DEMAND_CYCLES
  const warmupCycles = input.warmupCycles ?? 0
  let paths = banksFor(input.condition)
  if (input.shuffleEconomics) paths = shufflePathEconomics(paths, input.seed)
  const accounts = defaultAccounts('tight')
  let liquid = input.openingZar ?? accounts.find((account) => account.id === 'zar')!.opening
  let hold = input.openingHold ?? accounts.find((account) => account.id === 'zar-hold')!.opening
  const acceptDelay = input.acceptDelayHours ?? 0
  const instructDelay = input.instructDelayHours ?? 0
  const admissionSpec = input.admissionSpec ?? 'commitment-safe'
  const recoveryMode: RecoveryMode = input.recoveryMode ?? (input.recoveryAware ? 'current' : 'off')
  const replenishDelay = input.replenishDelayHours ?? 0
  const replenishCost = input.replenishCost ?? 0
  const observationKeep = input.observationKeep ?? 1
  const replenishQueue: Array<{ at: number; amount: number }> = []
  const observations: CapacityObservation[] = []
  const invoices: LedgerInvoice[] = []
  const invoiceMap = new Map<string, LedgerInvoice>()
  const payments: PaymentEvent[] = []
  const recoveries: RecoveryEvent[] = []
  const fundedAt = new Map<string, number>()
  let capitalHours = 0
  let idleCapital = 0
  let reuse = 0
  const pathFunded: Record<string, number> = {}
  const pathCapitalHours: Record<string, number> = {}
  let liquidSum = 0
  let holdSum = 0
  let reservedSum = 0
  let openNeedSum = 0
  let deployedSum = 0
  let stateSamples = 0
  let replenished = 0
  let idleWithOpenDemand = 0
  let admissionChecks = 0
  let admissionAccepted = 0
  let refusedSpeed = 0
  let refusedCapital = 0
  let ownedSum = 0
  let deployableSum = 0
  let restrictedSum = 0
  let inFlightSum = 0
  let recoveredPool = 0
  let reuseDeployed = 0
  const decisionTraces: DecisionTrace[] = []
  const xi = paths.map((path) => path.mu)
  let regime = 0
  let speedBeliefs = paths.map((path) => priorSpeed(path.id))
  let recoveryBeliefs = paths.map((path) => priorSpeed(path.id))
  const lastAbs = (warmupCycles + cycles - 1) * 24 + SHARED_DAY_DEADLINE
  const extraClock = deadlineMode === 'synthetic-stress' ? 0 : SHARED_DAY_DEADLINE
  const horizon = lastAbs + extraClock + DRAIN_HOURS
  const instructUntil = deadlineMode === 'banking-window' ? 8 : SHARED_DAY_DEADLINE

  for (let cycle = 0; cycle < warmupCycles + cycles; cycle++) {
    if (input.leadershipShiftAt != null && cycle === warmupCycles + input.leadershipShiftAt) {
      paths = applyLeadershipShift(paths)
    }
    const date = new Date(Date.parse(DEMAND_START + 'T00:00:00.000Z') + cycle * 86400000)
    const weekday = date.getUTCDay()
    const bankingDay = isOpenDay(weekday, calendar)
    const regimeRng = mulberry32(mixSeed(input.seed, cycle, 1))
    const capacityRng = mulberry32(mixSeed(input.seed, cycle, 2))
    regime = regimeRng() < 0.9 ? regime : regimeRng() < 0.8 ? 1 : 2
    for (let i = 0; i < paths.length; i++) {
      xi[i] = paths[i]!.mu + paths[i]!.rho * (xi[i]! - paths[i]!.mu) + paths[i]!.zeta[regime]! + paths[i]!.sigma * (capacityRng() * 2 - 1)
    }
    const remainingCap = paths.map((_, index) => Math.exp(xi[index]!))
    if (input.liquidityShockAt != null && cycle >= input.liquidityShockAt) {
      for (let i = 0; i < remainingCap.length; i++) remainingCap[i] = remainingCap[i]! * (input.liquidityShockScale ?? 0.5)
    }
    const day = bankingDay ? invoicesForDay(input.seed, cycle, deadlineMode) : []
    for (const invoice of day) {
      invoices.push(invoice)
      invoiceMap.set(invoice.id, invoice)
    }
    const acceptedBudget = 18 + mulberry32(mixSeed(input.seed, cycle, 9))() * 16
    const belief = filterCapacityBelief(paths, observations, cycle, {
      ...defaultBeliefConfig(input.seed + cycle),
      particleCount: input.particleCount ?? 80,
    })
    const routerPaths: RouterPath[] = paths.map((path) => ({
      id: path.id,
      accountId: path.accountId,
      currency: 'ZAR',
      capGroup: path.capGroup,
      fee: 0,
    }))

    const hours = bankingDay ? Array.from({ length: SHARED_DAY_DEADLINE + 1 }, (_, hour) => hour) : [0]
    for (const hour of hours) {
      const now = cycle * 24 + hour
      const due = applyDueEvents({ now, invoices: invoiceMap, payments, recoveries, liquid })
      recoveredPool += Math.max(0, due.liquid - liquid)
      liquid = due.liquid
      reuse += due.reuse
      for (const landed of replenishQueue.filter((row) => row.at === now)) {
        hold = Math.max(0, hold)
        liquid += landed.amount
      }
      for (const invoice of invoices) {
        if (invoice.customerPaidAt === now && invoice.pathId) {
          const paidHours = now - (fundedAt.get(invoice.id) ?? now)
          speedBeliefs = speedBeliefs.map((row) => (row.pathId === invoice.pathId ? updateMean(row, paidHours) : row))
        }
        if (invoice.recoveredAt === now && invoice.pathId) {
          const recHours = now - (fundedAt.get(invoice.id) ?? now)
          recoveryBeliefs = recoveryBeliefs.map((row) => (row.pathId === invoice.pathId ? updateMean(row, recHours) : row))
        }
      }
      if (!bankingDay) continue

      if (input.mode === 'fixed' && hour === 0) {
        let taken = 0
        for (const invoice of day) {
          if (taken + invoice.amount <= acceptedBudget + 1e-9) {
            invoice.acceptedAt = now
            taken += invoice.amount
          } else invoice.refused = true
        }
      } else if (input.mode === 'queued' && hour === 0) {
        for (const invoice of day) invoice.acceptedAt = now
      } else if (input.mode === 'arriving') {
        for (const invoice of day) {
          if (invoice.acceptedAt != null || invoice.refused) continue
          if (now + 1e-9 < invoice.arriveAt + acceptDelay) continue
          if (input.admission === 'accept-all') invoice.acceptedAt = now
          else {
            const open = invoices.filter((row) => row.acceptedAt != null && row.funded + 1e-9 < row.amount)
            admissionChecks += 1
            const decision = admissionDecision({
              invoice,
              now,
              liquid,
              open,
              speedBeliefs,
              recoveryBeliefs,
              paths,
              hoursLeft: admissionHoursLeft(invoice, now, deadlineMode),
              admissionScale: input.admissionScale,
              spec: admissionSpec,
              fundedAt,
            })
            if (decision.accept) {
              invoice.acceptedAt = now
              admissionAccepted += 1
            } else {
              invoice.refused = true
              if (decision.reason === 'speed' || decision.reason === 'late') refusedSpeed += 1
              else refusedCapital += 1
            }
            if (input.decisionTrace) {
              decisionTraces.push({
                now,
                invoiceId: invoice.id,
                amount: invoice.amount,
                accepted: decision.accept,
                reason: decision.reason,
                liquid,
                hold,
                openNeed: invoices
                  .filter((row) => row.acceptedAt != null && row.funded + 1e-9 < row.amount)
                  .reduce((sum, row) => sum + Math.max(0, row.amount - row.funded), 0),
              })
            }
          }
          if (invoice.acceptedAt === now && deadlineMode === 'rolling-18-accept') {
            invoice.deadlineAt = now + SHARED_DAY_DEADLINE
          }
        }
      }

      const open = invoices.filter(
        (invoice) =>
          invoice.acceptedAt != null &&
          invoice.funded + 1e-9 < invoice.amount &&
          now <= invoice.deadlineAt + 1e-9
      )
      const remaining = open.reduce((sum, invoice) => sum + (invoice.amount - invoice.funded), 0)
      idleCapital += Math.max(0, liquid)
      liquidSum += Math.max(0, liquid)
      holdSum += Math.max(0, hold)
      openNeedSum += remaining
      const inFlight = invoices.reduce((sum, invoice) => sum + Math.max(0, invoice.funded - (invoice.recoveredAt != null ? invoice.funded : 0)), 0)
      ownedSum += Math.max(0, liquid) + Math.max(0, hold) + inFlight
      deployableSum += Math.max(0, liquid)
      restrictedSum += Math.max(0, hold)
      inFlightSum += inFlight
      stateSamples += 1
      if (remaining > 1e-9 && liquid > 1e-9) idleWithOpenDemand += liquid
      if (hour > instructUntil) continue
      if (!(remaining > 1e-9) || !(liquid > 0)) continue
      const dayCap = deadlineMode === 'synthetic-stress' ? SHARED_DAY_DEADLINE - hour : Number.POSITIVE_INFINITY
      const hoursLeft = Math.max(0, Math.min(...open.map((invoice) => invoice.deadlineAt - now), dayCap))
      const view: ObservableCycle = {
        cycle,
        date: DEMAND_START,
        bankingDay: true,
        weekday,
        hourSast: 9 + hour,
        books: booksOf(liquid, hold),
        belief,
        observationsKnown: observations,
        demand: remaining,
        obligationsDue: remaining,
        freeZar: liquid,
        hoursLeft,
        speedBeliefs,
        recoveryBeliefs,
      }
      const action = input.choose(view)
      reservedSum += Math.max(0, action.reserve.zar || 0)
      if (action.replenish.length) {
        for (const move of action.replenish) {
          const take = Math.min(hold, Math.max(0, move.amount))
          if (!(take > 0)) continue
          hold -= take
          replenished += take
          const landed = take * (1 - replenishCost)
          if (replenishDelay > 0) replenishQueue.push({ at: now + replenishDelay, amount: landed })
          else liquid += landed
        }
      }
      const deployable = Math.max(0, Math.min(remaining, liquid - (action.reserve.zar || 0)))
      deployedSum += deployable
      if (!(deployable > 0)) continue
      const allocated = allocateObligation({
        obligation: deployable,
        paths: routerPaths,
        freeByAccount: { zar: deployable },
        caps: {
          'bank-b': action.budgets['bank-b'] ?? 60,
          ...Object.fromEntries(paths.map((path) => [path.id, Math.max(0, action.budgets[path.id] ?? deployable)])),
        },
        belief: belief as typeof belief & { particles: Array<{ regime: number; xi: number[]; weight: number }> },
        pathSpecs: paths as PathSpec[],
        grid: 5,
        residualMode: input.residualMode ?? 'hybrid',
        speedGate:
          recoveryMode === 'deadline-aware'
            ? {
                hoursLeft,
                minProbability: 0.8,
                routes: speedBeliefs.map((row) => ({ pathId: row.pathId, meanHours: row.meanHours, sdHours: row.sdHours })),
              }
            : undefined,
        recoveryHoursByPath:
          recoveryMode === 'off'
            ? undefined
            : Object.fromEntries(recoveryBeliefs.map((row) => [row.pathId, row.meanHours])),
        recoveryWeight: recoveryWeightFor({
          mode: recoveryMode,
          remaining,
          liquid,
          hour,
          recoveryBeliefs,
        }),
        rng: () => 0.3,
      })
      let slice = 0
      for (const row of allocated.amounts) {
        const pathIndex = paths.findIndex((path) => path.id === row.pathId)
        let left = row.amount
        while (left > 1e-9 && slice < open.length) {
          const invoice = open[slice]!
          if (invoice.acceptedAt != null && now + 1e-9 < invoice.acceptedAt + instructDelay) {
            slice += 1
            continue
          }
          const need = invoice.amount - invoice.funded
          const take = Math.min(left, need, liquid)
          if (!(take > 0)) {
            slice += 1
            continue
          }
          const authorised = take <= remainingCap[pathIndex]!
          liquid -= take
          if (!authorised) {
            liquid += take
            invoice.bankDeclined += take
            observations.push({
              kind: 'declined',
              pathId: row.pathId,
              amount: take,
              cause: 'liquidity',
              executionCycle: cycle,
              arrivedCycle: cycle,
            })
            break
          }
          remainingCap[pathIndex] = Math.max(0, remainingCap[pathIndex]! - take)
          invoice.funded += take
          invoice.pathId = row.pathId
          const reused = Math.min(take, recoveredPool)
          recoveredPool -= reused
          reuseDeployed += reused
          if (!fundedAt.has(invoice.id)) {
            fundedAt.set(invoice.id, now)
            if (deadlineMode === 'rolling-18-instruct' || deadlineMode === 'banking-window') {
              invoice.deadlineAt = now + SHARED_DAY_DEADLINE
            }
          }
          left -= take
          const sampled = samplePathClocks({
            seed: input.seed,
            invoiceId: invoice.id,
            path: paths[pathIndex]!,
            stochastic: input.stochasticClocks === true,
            correlation: input.clockCorrelation ?? 0,
          })
          const recovery = sampled.recovery
          const customer = sampled.customer
          capitalHours += take * recovery
          pathFunded[row.pathId] = (pathFunded[row.pathId] || 0) + take
          pathCapitalHours[row.pathId] = (pathCapitalHours[row.pathId] || 0) + take * recovery
          payments.push({ at: now + customer, invoiceId: invoice.id, amount: take, pathId: row.pathId })
          recoveries.push({ at: now + recovery, invoiceId: invoice.id, amount: take })
          const keepObservation =
            observationKeep >= 1 || mulberry32(mixSeed(input.seed, cycle, 21, invoice.id.length + hour))() < observationKeep
          if (keepObservation) {
            observations.push({
              kind: 'authorised',
              pathId: row.pathId,
              amount: take,
              executionCycle: cycle,
              arrivedCycle: cycle,
            })
          }
          if (invoice.funded + 1e-9 >= invoice.amount) slice += 1
        }
      }
    }
  }

  for (let now = lastAbs + 1; now <= horizon; now++) {
    const due = applyDueEvents({ now, invoices: invoiceMap, payments, recoveries, liquid })
    recoveredPool += Math.max(0, due.liquid - liquid)
    liquid = due.liquid
    reuse += due.reuse
    for (const landed of replenishQueue.filter((row) => row.at === now)) liquid += landed.amount
  }

  const scoredInvoices = invoices.filter((invoice) => invoice.arriveAt + 1e-9 >= warmupCycles * 24)
  const score = scoreLedger(scoredInvoices, horizon, { capitalHours, idleCapital, reuse })
  const recon = reconcileDemand(score)
  let onTimeCount = 0
  let acceptedCount = 0
  let lateCount = 0
  let breachCount = 0
  let commercialOnTimeCount = 0
  let commercialBreachCount = 0
  let commercialOnTime = 0
  let commercialLate = 0
  let commercialUnfunded = 0
  let waitSum = 0
  let waitN = 0
  for (const invoice of scoredInvoices) {
    if (invoice.acceptedAt == null) continue
    acceptedCount += 1
    const kind = classifyInvoice(invoice, horizon)
    if (kind === 'on-time') onTimeCount += 1
    if (kind === 'late') lateCount += 1
    if (kind === 'late' || kind === 'failed') breachCount += 1
    if (kind === 'on-time') {
      commercialOnTimeCount += 1
      commercialOnTime += invoice.settled
    } else if (kind === 'late') {
      commercialLate += invoice.settled
      commercialBreachCount += 1
    } else if (kind === 'unfunded' || kind === 'failed' || kind === 'outstanding') {
      commercialUnfunded += Math.max(0, invoice.amount - invoice.settled)
      commercialBreachCount += 1
    }
    const instructed = fundedAt.get(invoice.id)
    if (instructed != null) {
      waitSum += instructed - invoice.arriveAt
      waitN += 1
    }
  }
  const traces: InvoiceTrace[] = input.trace
    ? scoredInvoices.map((invoice) => ({
        id: invoice.id,
        amount: invoice.amount,
        arriveAt: invoice.arriveAt,
        deadlineAt: invoice.deadlineAt,
        acceptedAt: invoice.acceptedAt,
        refused: invoice.refused,
        pathId: invoice.pathId,
        fundedAt: fundedAt.get(invoice.id) ?? null,
        customerPaidAt: invoice.customerPaidAt,
        recoveredAt: invoice.recoveredAt,
        classification: classifyInvoice(invoice, horizon),
      }))
    : []
  return {
    ...score,
    onTimePresented: score.presented > 0 ? score.onTime / score.presented : 0,
    onTimeAccepted: score.accepted > 0 ? score.onTime / score.accepted : 0,
    onTimeCount,
    acceptedCount,
    lateCount,
    breachCount,
    countReliability: acceptedCount > 0 ? onTimeCount / acceptedCount : 0,
    amountReliability: score.accepted > 0 ? score.onTime / score.accepted : 0,
    meanPresentToInstruct: waitN > 0 ? waitSum / waitN : 0,
    reconOk: recon.ok,
    traces,
    pathFunded,
    pathCapitalHours,
    meanLiquid: stateSamples > 0 ? liquidSum / stateSamples : 0,
    meanHold: stateSamples > 0 ? holdSum / stateSamples : 0,
    meanReserved: stateSamples > 0 ? reservedSum / stateSamples : 0,
    meanOpenNeed: stateSamples > 0 ? openNeedSum / stateSamples : 0,
    meanDeployed: stateSamples > 0 ? deployedSum / stateSamples : 0,
    replenished,
    idleWithOpenDemand,
    admissionChecks,
    admissionAccepted,
    refusedSpeed,
    refusedCapital,
    acceptedReconcileGap: score.accepted - (score.onTime + score.late + score.failed + score.outstanding + score.unfunded),
    commercialOnTime,
    commercialLate,
    commercialUnfunded,
    commercialBreachCount,
    commercialAmountReliability: score.accepted > 0 ? commercialOnTime / score.accepted : 0,
    commercialCountReliability: acceptedCount > 0 ? commercialOnTimeCount / acceptedCount : 0,
    meanOwned: stateSamples > 0 ? ownedSum / stateSamples : 0,
    meanDeployable: stateSamples > 0 ? deployableSum / stateSamples : 0,
    meanRestricted: stateSamples > 0 ? restrictedSum / stateSamples : 0,
    meanInFlight: stateSamples > 0 ? inFlightSum / stateSamples : 0,
    reuseDeployed,
    decisionTraces,
  }
}

function recoveryWeightFor(input: {
  mode: RecoveryMode
  remaining: number
  liquid: number
  hour: number
  recoveryBeliefs: RouteSpeedBelief[]
}): number | undefined {
  if (input.mode === 'off') return undefined
  const base = Math.max(0.25, Math.min(2, input.remaining / Math.max(1, input.liquid)))
  if (input.mode === 'current' || input.mode === 'deadline-aware') return base
  const soonest = Math.min(...input.recoveryBeliefs.map((row) => row.meanHours))
  const hoursLeftInArrivalWindow = Math.max(0, 7 - input.hour)
  const canServeLaterDemand = soonest <= hoursLeftInArrivalWindow + 1e-9 || input.remaining > input.liquid + 1e-9
  return canServeLaterDemand ? base : 0
}

function samplePathClocks(input: {
  seed: number
  invoiceId: string
  path: { id: string; typicalHours: number; typicalCustomerHours?: number; spreadHours?: number }
  stochastic: boolean
  correlation: number
}): { customer: number; recovery: number } {
  const typicalRecovery = Math.max(1, input.path.typicalHours)
  const typicalCustomer = Math.max(1, input.path.typicalCustomerHours ?? typicalRecovery)
  if (!input.stochastic) return { customer: typicalCustomer, recovery: typicalRecovery }
  const rng = mulberry32(mixSeed(input.seed, hashId(input.invoiceId), 31, hashId(input.path.id) + typicalRecovery))
  const spread = Math.max(0.5, input.path.spreadHours ?? 1.5)
  const shock = (rng() * 2 - 1) * spread
  const customerNoise = (rng() * 2 - 1) * spread
  const recoveryNoise = (rng() * 2 - 1) * spread
  const corr = Math.max(0, Math.min(1, input.correlation))
  const customer = Math.max(1, Math.round(typicalCustomer + corr * shock + (1 - corr) * customerNoise))
  const recovery = Math.max(1, Math.round(typicalRecovery + corr * shock + (1 - corr) * recoveryNoise))
  return { customer, recovery }
}

/** Deterministic 16h customer / 6h recovery path used by classification tests. */
export function runDeterministicClockEpisode(input: {
  arriveHour: number
  acceptHour: number
  deadlineHour: number
  cycle?: number
}): InvoiceTrace {
  const cycle = input.cycle ?? 0
  const invoice: LedgerInvoice = {
    id: `c${cycle}-det`,
    amount: 10,
    arriveAt: cycle * 24 + input.arriveHour,
    deadlineAt: cycle * 24 + input.deadlineHour,
    acceptedAt: cycle * 24 + input.acceptHour,
    refused: false,
    funded: 10,
    settled: 0,
    customerPaidAt: null,
    recoveredAt: null,
    pathId: 'det',
    bankDeclined: 0,
  }
  const invoices = new Map([[invoice.id, invoice]])
  const payments: PaymentEvent[] = [{ at: invoice.acceptedAt! + 16, invoiceId: invoice.id, amount: 10, pathId: 'det' }]
  const recoveries: RecoveryEvent[] = [{ at: invoice.acceptedAt! + 6, invoiceId: invoice.id, amount: 10 }]
  const horizon = invoice.acceptedAt! + 24
  let liquid = 0
  for (let now = invoice.acceptedAt!; now <= horizon; now++) {
    liquid = applyDueEvents({ now, invoices, payments, recoveries, liquid }).liquid
  }
  return {
    id: invoice.id,
    amount: invoice.amount,
    arriveAt: invoice.arriveAt,
    deadlineAt: invoice.deadlineAt,
    acceptedAt: invoice.acceptedAt,
    refused: false,
    pathId: 'det',
    fundedAt: invoice.acceptedAt,
    customerPaidAt: invoice.customerPaidAt,
    recoveredAt: invoice.recoveredAt,
    classification: classifyInvoice(invoice, horizon),
  }
}
