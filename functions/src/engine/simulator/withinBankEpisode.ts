/**
 * Within-bank episode runner.
 * Admission, capital and replenishment stay fixed. Policies differ in information.
 * Hidden capacities and clocks are not placed on the policy view.
 */

import {
  applyDueEvents,
  classifyInvoice,
  reconcileDemand,
  scoreLedger,
  type LedgerInvoice,
  type PaymentEvent,
  type RecoveryEvent,
} from './demandLedger'
import { bankClockAggregate, estimatePaths, isConditionalOracle, isInformedOracle, isMeanOracle, usesSharedConstraintEstimates, type CapacityEstimator, type DurationEstimator, type InfoMode, type MemoryMode, type PathObservation } from './withinBankLearn'
import {
  CUSTOMER_DEADLINE_HOURS,
  DRAIN_HOURS,
  WITHIN_BANK_CYCLES,
  WITHIN_BANK_START,
  applyCycleMutations,
  applyFavouritismSwitch,
  congestionOf,
  contractedBanksFor,
  dayRemaining,
  executableAmount,
  expectedClocksAfterTake,
  mixSeed,
  mulberry32,
  pathResourceIds,
  physicalDayBound,
  planOfflineDay,
  realisedClocks,
  worldFor,
  matchedClockWorld,
  type ClockScheduleName,
  type WithinBankCondition,
  type WithinBankPath,
  type WorldSpec,
} from './withinBankWorld'

export type ManuscriptSpec = 'archived' | 'manuscript-v2' | 'manuscript-v2-ledger'
export type TieBreakRule = 'identifier' | 'priority' | 'episode-random' | 'decision-random'

export type AdmissionRule =
  | 'accept-all'
  | 'commitment-safe'
  | 'defer-safe'
  | 'reliable-safe'
  | 'exposure-cap'
  | 'clock-margin'
  | 'chosen-clock'
  | 'joint-book'
  | 'exposure-defer'
  | 'recycle-safe'
export type AllocatorRule = 'customer-first' | 'recovery-aware' | 'state-recovery' | 'round-robin'

export type DecisionTrace = {
  cycle: number
  hour: number
  invoiceId: string
  pathId: string
  amount: number
  customerEst: number
  recoveryEst: number
  liquidBefore: number
}

export type AdmissionTrace = {
  cycle: number
  hour: number
  invoiceId: string
  amount: number
  accepted: boolean
  liquid: number
  inFlight: number
  unfundedBook: number
  unsettledObligations: number
  recoveriesCounted: number
  recoveryPredicateFalse: number
  capitalOk: boolean
  exposureOk: boolean
}

export type WithinBankEpisode = {
  seed: number
  condition: WithinBankCondition
  mode: InfoMode
  admission: AdmissionRule
  allocator: AllocatorRule
  explore: boolean
  presented: number
  accepted: number
  refused: number
  onTime: number
  late: number
  unfunded: number
  outstanding: number
  amountReliability: number
  presentedReliability: number
  countReliability: number
  acceptedCount: number
  onTimeCount: number
  capitalHours: number
  reuse: number
  capitalProductivity: number
  failedAttempts: number
  concentrationPath: number
  concentrationBank: number
  learningMae: number
  learningMaeEarly: number
  learningMaeLate: number
  meanOutstanding: number
  reconOk: boolean
  pathFunded: Record<string, number>
  traces: DecisionTrace[]
  admissionTraces: AdmissionTrace[]
  cycleOnTime: number[]
  cycleEstimates: Array<Record<string, { customerHours: number; recoveryHours: number; directCount: number }>>
  deferred: number
  abandoned: number
  idleCapitalHours: number
  carriedCapital: number[]
  terminalLiquid: number
  inFlightEnd: number
  outstandingAccepted: number
  failures: FailureRecord[]
  admissionChecks: number
  admissionAccepted: number
  rejectCapital: number
  rejectClock: number
  rejectExposure: number
  rejectJoint: number
  rejectCapacity: number
  wouldRejectCapacity: number
  wouldRejectShared: number
  wouldRejectClock: number
  wouldRejectUncertainty: number
  wouldRejectDeadline: number
  wouldRejectOutstanding: number
  reserveBlocks: number
  reservePreservedHours: number
  reserveSpendBlocks: number
  recoveryPredicateChecks: number
  recoveryPredicateFalse: number
  unfundedCountedAsRecovery: number
  overdueRecoveryCounted: number
  recoveredCountedAgain: number
  capitalDeployed: number
  capitalRecovered: number
  capitalRedeployed: number
  intradayTurns: number
  interdayTurns: number
  refusedWithLiquid: number
  refusedWithLiquidAmount: number
  meanUnsettledAtDeploy: number
  meanInFlightAtDeploy: number
  diagnostics?: EpisodeDiagnostics
}

export type HistorySnapshot = {
  now: number
  invoiceId: string
  amount: number
  hoursLeft: number
  liquid: number
  observations: PathObservation[]
  remainingEst: Record<string, number>
  remaining: Record<string, number>
}

export type EpisodeDiagnostics = {
  meanCustomerHours: number
  meanRecoveryHours: number
  observedPaths: number
  unobservedPaths: number
  firstObservationAt: Record<string, number | null>
  pathShares: Record<string, number>
  decisions: number
  tiedDecisions: number
  pathsSampled: number
  history: HistorySnapshot[]
}

export type FailureRecord = {
  invoiceId: string
  amount: number
  acceptedAt: number
  deadlineAt: number
  funded: number
  settled: number
  customerPaidAt: number | null
  recoveredAt: number | null
  pathId: string | null
  kind: string
}

export function invoicesForDay(seed: number, cycle: number): LedgerInvoice[] {
  const rng = mulberry32(mixSeed(seed, cycle, 3))
  const count = 6 + Math.floor(rng() * 4)
  const invoices: LedgerInvoice[] = []
  for (let i = 0; i < count; i++) {
    const amount = 4 + Math.round(rng() * 8)
    const arriveHour = Math.floor(rng() * 8)
    const arriveAt = cycle * 24 + arriveHour
    invoices.push({
      id: `c${cycle}-i${i}`,
      amount,
      arriveAt,
      deadlineAt: arriveAt + CUSTOMER_DEADLINE_HOURS,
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

function herfindahl(values: number[]): number {
  const total = values.reduce((sum, value) => sum + value, 0)
  if (!(total > 0)) return 0
  return values.reduce((sum, value) => sum + (value / total) ** 2, 0)
}

function rankPaths(input: {
  estimates: ReturnType<typeof estimatePaths>
  remainingEst: Record<string, number>
  hoursLeft: number
  shared: boolean
  allocator: AllocatorRule
  explore: boolean
  paths: WithinBankPath[]
  liquid?: number
  openNeed?: number
  tieBreak?: TieBreakRule
  priorityOrder?: string[]
  decisionRng?: () => number
}): Array<{ path: WithinBankPath; access: number }> {
  const scarce = (input.liquid ?? 0) + 1e-9 < (input.openNeed ?? 0) + 8
  const recoveryFirst = input.allocator === 'recovery-aware' || (input.allocator === 'state-recovery' && scarce)
  const roundRobin = input.allocator === 'round-robin'
  const decisionKeys = new Map<string, number>()
  if (input.tieBreak === 'decision-random' && input.decisionRng) {
    for (const estimate of input.estimates) decisionKeys.set(estimate.pathId, input.decisionRng())
  }
  return input.estimates
    .map((estimate) => {
      const path = input.paths.find((row) => row.id === estimate.pathId)!
      const access = input.shared
        ? Math.min(
            estimate.access,
            estimate.bankPool,
            ...pathResourceIds(path).map((id) => input.remainingEst[id] ?? estimate.access)
          )
        : Math.min(estimate.access, input.remainingEst[`path:${path.id}`] ?? estimate.access)
      const onTime = estimate.customerHours <= input.hoursLeft + 1e-9
      const unseen = estimate.borrowedFrom === 'prior'
      return { path, estimate, access, onTime, unseen }
    })
    .filter((row) => row.access > 1e-9)
    .sort((a, b) => {
      const explore = input.explore ? Number(b.unseen) - Number(a.unseen) : 0
      const time = roundRobin
        ? 0
        : recoveryFirst
          ? a.estimate.recoveryHours - b.estimate.recoveryHours || a.estimate.customerHours - b.estimate.customerHours
          : a.estimate.customerHours - b.estimate.customerHours || a.estimate.recoveryHours - b.estimate.recoveryHours
      const tie = (() => {
        if (roundRobin && input.priorityOrder?.length) {
          return input.priorityOrder.indexOf(a.path.id) - input.priorityOrder.indexOf(b.path.id)
        }
        if (input.tieBreak === 'decision-random' && decisionKeys.size) {
          return (decisionKeys.get(a.path.id) ?? 0) - (decisionKeys.get(b.path.id) ?? 0)
        }
        if ((input.tieBreak === 'priority' || input.tieBreak === 'episode-random' || input.tieBreak === 'decision-random') && input.priorityOrder?.length) {
          return input.priorityOrder.indexOf(a.path.id) - input.priorityOrder.indexOf(b.path.id)
        }
        return a.path.id < b.path.id ? -1 : 1
      })()
      return Number(b.onTime) - Number(a.onTime) || explore || time || tie
    })
    .map((row) => ({ path: row.path, access: row.access }))
}

function cloneObservations(observations: PathObservation[]): PathObservation[] {
  return observations.map((row) => ({ ...row }))
}

function clocksAreTied(
  left: { customerHours: number; recoveryHours: number },
  right: { customerHours: number; recoveryHours: number },
  recoveryFirst: boolean
): boolean {
  if (recoveryFirst) {
    return Math.abs(left.recoveryHours - right.recoveryHours) <= 1e-9 && Math.abs(left.customerHours - right.customerHours) <= 1e-9
  }
  return Math.abs(left.customerHours - right.customerHours) <= 1e-9 && Math.abs(left.recoveryHours - right.recoveryHours) <= 1e-9
}

function applyConditionalEstimates(input: {
  mode: InfoMode
  estimates: ReturnType<typeof estimatePaths>
  world: WorldSpec
  remaining: Record<string, number>
  contracted: Set<string>
  liquid: number
  need: number
}): ReturnType<typeof estimatePaths> {
  if (!isConditionalOracle(input.mode)) return input.estimates
  const bankLevel = input.mode === 'oracle-conditional-bank'
  return input.estimates.map((estimate) => {
    const path = input.world.paths.find((row) => row.id === estimate.pathId)!
    const bank = input.world.banks.find((row) => row.id === path.bankId)!
    const take = Math.max(0, Math.min(input.need, input.liquid, estimate.access, estimate.bankPool))
    const clocks = expectedClocksAfterTake({
      path,
      bank,
      remaining: input.remaining,
      take,
      contracted: input.contracted.has(bank.id),
      aggregate: bankLevel ? bankClockAggregate(input.world.paths, bank.id) : undefined,
    })
    return { ...estimate, customerHours: clocks.customer, recoveryHours: clocks.recovery }
  })
}

function priorRemaining(world: WorldSpec): Record<string, number> {
  const remainingEst: Record<string, number> = {}
  for (const resource of world.resources) {
    remainingEst[resource.id] = resource.kind === 'bank' ? 60 : resource.kind === 'path' ? 40 : resource.dailyCap
  }
  return remainingEst
}

export function runWithinBankEpisode(input: {
  seed: number
  condition: WithinBankCondition
  mode: InfoMode
  admission?: AdmissionRule
  allocator?: AllocatorRule
  explore?: boolean
  memory?: MemoryMode
  recentLimit?: number
  trace?: boolean
  openingZar?: number
  cycles?: number
  patienceHours?: number
  clockBufferHours?: number
  reserveZar?: number
  exposureCap?: number
  clockMarginHours?: number
  reserveHoldWhenOpen?: boolean
  oracleCustomer?: boolean
  oracleRecovery?: boolean
  oracleCapacity?: boolean
  spec?: ManuscriptSpec
  priorityOrder?: string[]
  tieBreak?: TieBreakRule
  tieSeed?: number
  estimator?: DurationEstimator
  capacityEstimator?: CapacityEstimator
  clockSchedule?: ClockScheduleName
  diagnostics?: boolean
}): WithinBankEpisode {
  if (input.seed >= 7000 && input.seed <= 7099) {
    throw new Error('evaluation seeds stay closed')
  }
  const spec = input.spec ?? 'archived'
  const manuscript = spec !== 'archived'
  const partRecovery = spec === 'manuscript-v2-ledger'
  const admission = input.admission ?? 'accept-all'
  const allocator = input.allocator ?? 'customer-first'
  const explore = input.explore ?? (manuscript ? false : allocator === 'recovery-aware')
  const estimator = input.estimator ?? 'completed-mean'
  const capacityEstimator = input.capacityEstimator ?? 'legacy'
  const tieBreak = input.tieBreak ?? (input.priorityOrder ? 'priority' : 'identifier')
  let world = input.clockSchedule ? matchedClockWorld(input.clockSchedule) : worldFor(input.condition)
  const pendingEvents = new Map<PathObservation, { customerAt: number; recoveryAt: number }>()
  const tieRng = mulberry32(mixSeed(input.tieSeed ?? input.seed, 91, 17, 3))
  const episodeOrder = (() => {
    const ids = world.paths.map((path) => path.id)
    if (tieBreak === 'priority' && input.priorityOrder?.length) return input.priorityOrder
    if (tieBreak === 'episode-random' || tieBreak === 'decision-random') {
      const order = [...ids]
      for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(tieRng() * (i + 1))
        ;[order[i], order[j]] = [order[j]!, order[i]!]
      }
      return order
    }
    return ids
  })()
  const cycles = input.cycles ?? WITHIN_BANK_CYCLES
  let liquid = input.openingZar ?? 30
  const observations: PathObservation[] = []
  const invoices: LedgerInvoice[] = []
  const invoiceMap = new Map<string, LedgerInvoice>()
  const payments: PaymentEvent[] = []
  const recoveries: RecoveryEvent[] = []
  const pathFunded: Record<string, number> = {}
  const bankFunded: Record<string, number> = {}
  let failedAttempts = 0
  let capitalHours = 0
  let outstandingSum = 0
  let samples = 0
  let learningAbs = 0
  let learningN = 0
  let learningAbsEarly = 0
  let learningNEarly = 0
  let learningAbsLate = 0
  let learningNLate = 0
  let bankingIndex = 0
  let reuse = 0
  const traces: DecisionTrace[] = []
  const admissionTraces: AdmissionTrace[] = []
  const fundedAt = new Map<string, number>()
  const cycleOnTime: number[] = []
  const cycleEstimates: Array<Record<string, { customerHours: number; recoveryHours: number; directCount: number }>> = []
  const carriedCapital: number[] = []
  const patienceHours = input.patienceHours ?? 6
  const clockBufferHours = input.clockBufferHours ?? 2
  const reserveZar = Math.max(0, input.reserveZar ?? 0)
  const exposureCap = input.exposureCap ?? Number.POSITIVE_INFINITY
  const clockMarginHours = input.clockMarginHours ?? 0
  let idleCapitalHours = 0
  let admissionChecks = 0
  let admissionAccepted = 0
  let rejectCapital = 0
  let rejectClock = 0
  let rejectExposure = 0
  let rejectJoint = 0
  let rejectCapacity = 0
  let wouldRejectCapacity = 0
  let wouldRejectShared = 0
  let wouldRejectClock = 0
  let wouldRejectUncertainty = 0
  let wouldRejectDeadline = 0
  let wouldRejectOutstanding = 0
  let reserveBlocks = 0
  let reservePreservedHours = 0
  let reserveSpendBlocks = 0
  let recoveryPredicateChecks = 0
  let recoveryPredicateFalse = 0
  let unfundedCountedAsRecovery = 0
  let overdueRecoveryCounted = 0
  let recoveredCountedAgain = 0
  let capitalDeployed = 0
  let capitalRecovered = 0
  let capitalRedeployed = 0
  let deploySamples = 0
  let unsettledAtDeploy = 0
  let inFlightAtDeploy = 0
  let refusedWithLiquid = 0
  let refusedWithLiquidAmount = 0
  const recoveredByDay: number[] = []
  const deployedByDay: number[] = []
  const reserveHoldWhenOpen = input.reserveHoldWhenOpen === true
  const diagnosticsOn = input.diagnostics === true
  let realisedCustomerHours = 0
  let realisedRecoveryHours = 0
  let realisedAmount = 0
  let decisions = 0
  let tiedDecisions = 0
  const firstObservationAt: Record<string, number | null> = Object.fromEntries(world.paths.map((path) => [path.id, null]))
  const history: HistorySnapshot[] = []
  let roundRobinIndex = 0

  const horizon = (cycles - 1) * 24 + CUSTOMER_DEADLINE_HOURS + DRAIN_HOURS

  for (let cycle = 0; cycle < cycles; cycle++) {
    if (world.favouritismSwitchAt != null && cycle === world.favouritismSwitchAt) {
      world = { ...world, paths: applyFavouritismSwitch(world.paths) }
    }
    world = applyCycleMutations(world, cycle)
    const date = new Date(Date.parse(WITHIN_BANK_START + 'T00:00:00.000Z') + cycle * 86400000)
    const weekday = date.getUTCDay()
    const bankingDay = weekday !== 0 && weekday !== 6
    const contracted = contractedBanksFor(world, cycle)
    let remaining = dayRemaining({ world, cycle, contractedBanks: contracted })
    let remainingEst = priorRemaining(world)
    const day = bankingDay ? invoicesForDay(input.seed, cycle) : []
    for (const invoice of day) {
      invoices.push(invoice)
      invoiceMap.set(invoice.id, invoice)
    }
    if (bankingDay) bankingIndex += 1

    const hours = bankingDay ? Array.from({ length: 19 }, (_, hour) => hour) : [0]
    for (const hour of hours) {
      const now = cycle * 24 + hour
      const due = applyDueEvents({
        now,
        invoices: invoiceMap,
        payments,
        recoveries,
        liquid,
        latestPayment: manuscript,
        partRecovery,
      })
      reuse += due.reuse
      capitalRecovered += Math.max(0, due.liquid - liquid)
      liquid = due.liquid
      if (manuscript) {
        for (const [observation, event] of pendingEvents) {
          if (observation.customerHours == null && now + 1e-9 >= event.customerAt) {
            observation.customerHours = event.customerAt - (observation.fundedAt ?? event.customerAt)
            if (diagnosticsOn && firstObservationAt[observation.pathId] == null) firstObservationAt[observation.pathId] = now
          }
          if (observation.recoveryHours == null && now + 1e-9 >= event.recoveryAt) {
            observation.recoveryHours = event.recoveryAt - (observation.fundedAt ?? event.recoveryAt)
          }
        }
      }
      if (!bankingDay) continue
      idleCapitalHours += Math.max(0, liquid)

      for (const invoice of day) {
        if (invoice.acceptedAt != null || invoice.refused) continue
        if (now + 1e-9 < invoice.arriveAt) continue
        if (admission === 'accept-all') {
          invoice.acceptedAt = now
          invoice.deadlineAt = now + CUSTOMER_DEADLINE_HOURS
          continue
        }
        const openNeed = invoices
          .filter((row) => row.acceptedAt != null && row.funded + 1e-9 < row.amount)
          .reduce((sum, row) => sum + Math.max(0, row.amount - row.funded), 0)
        let recoveryPredicateFalseNow = 0
        const recoveriesBeforeDeadline = invoices
          .filter((row) => unrecoveredCapital(row) > 1e-9 && row.acceptedAt != null)
          .reduce((sum, row) => {
            recoveryPredicateChecks += 1
            const timingOk = (row.acceptedAt ?? now) + 12 <= now + CUSTOMER_DEADLINE_HOURS
            if (!timingOk) {
              recoveryPredicateFalse += 1
              recoveryPredicateFalseNow += 1
            }
            if ((row.acceptedAt ?? now) + 12 < now) overdueRecoveryCounted += 1
            return sum + (timingOk ? unrecoveredCapital(row) : 0)
          }, 0)
        unfundedCountedAsRecovery += invoices
          .filter((row) => row.acceptedAt != null && row.funded <= 1e-9 && row.recoveredAt == null)
          .length
        recoveredCountedAgain += 0
        const unsettled = invoices
          .filter((row) => row.acceptedAt != null && (row.customerPaidAt == null || row.settled + 1e-9 < row.amount))
          .reduce((sum, row) => sum + row.amount, 0)
        const exposureOk = unsettled + invoice.amount <= exposureCap + 1e-9
        const clockEstimates = applyConditionalEstimates({
          mode: input.mode,
          estimates: applyOracle({
          estimates: estimatePaths({
          mode: input.mode === 'clairvoyant-current' || input.mode === 'offline-day' ? 'clairvoyant-current' : input.mode,
          paths: world.paths,
          observations,
          recentLimit: input.recentLimit,
          memory: input.memory,
          estimator,
          capacityEstimator,
          now,
          trueNow:
            input.mode === 'clairvoyant-current' || input.mode === 'offline-day'
              ? {
                  customerHours: Object.fromEntries(
                    world.paths.map((path) => {
                      const bank = world.banks.find((row) => row.id === path.bankId)!
                      return [
                        path.id,
                        realisedClocks({
                          path,
                          congestion: congestionOf(bank, remaining, contracted.has(bank.id)),
                          seed: input.seed,
                          invoiceId: 'truth',
                          stochastic: false,
                        }).customer,
                      ]
                    })
                  ),
                  recoveryHours: Object.fromEntries(
                    world.paths.map((path) => {
                      const bank = world.banks.find((row) => row.id === path.bankId)!
                      return [
                        path.id,
                        realisedClocks({
                          path,
                          congestion: congestionOf(bank, remaining, contracted.has(bank.id)),
                          seed: input.seed,
                          invoiceId: 'truth',
                          stochastic: false,
                        }).recovery,
                      ]
                    })
                  ),
                  access: Object.fromEntries(world.paths.map((path) => [path.id, executableAmount(path, remaining, liquid)])),
                  bankPool: Object.fromEntries(world.banks.map((bank) => [bank.id, remaining[`bank:${bank.id}`] ?? 0])),
                }
              : undefined,
        }),
          world,
          remaining,
          contracted,
          seed: input.seed,
          liquid,
          oracleCustomer: input.oracleCustomer === true,
          oracleRecovery: input.oracleRecovery === true,
          oracleCapacity: input.oracleCapacity === true,
        }),
          world,
          remaining,
          contracted,
          liquid,
          need: invoice.amount,
        })
        const estimatedRecoveries = invoices
          .filter((row) => unrecoveredCapital(row) > 1e-9 && row.acceptedAt != null)
          .reduce((sum, row) => {
            const started = fundedAt.get(row.id) ?? row.acceptedAt ?? now
            const pathRecovery = clockEstimates.find((estimate) => estimate.pathId === row.pathId)?.recoveryHours ?? 12
            return started + pathRecovery <= now + CUSTOMER_DEADLINE_HOURS ? sum + unrecoveredCapital(row) : sum
          }, 0)
        const capitalOk = liquid + recoveriesBeforeDeadline + 1e-9 >= openNeed + invoice.amount
        const recycleCapitalOk = liquid + estimatedRecoveries + 1e-9 >= openNeed + invoice.amount
        const clockNeed = admission === 'reliable-safe' ? clockBufferHours : clockMarginHours
        const sharedAdmission = manuscript || usesSharedConstraintEstimates(input.mode) || input.mode === 'bank' || input.mode === 'clairvoyant-current' || input.mode === 'offline-day' || isMeanOracle(input.mode) || isInformedOracle(input.mode)
        const rankedForAdmission = rankPaths({
          estimates: clockEstimates,
          remainingEst,
          hoursLeft: CUSTOMER_DEADLINE_HOURS,
          shared: sharedAdmission,
          allocator,
          explore: false,
          paths: world.paths,
          liquid,
          openNeed,
          tieBreak,
          priorityOrder: episodeOrder,
          decisionRng: tieBreak === 'decision-random' ? tieRng : undefined,
        })
        const chosen = rankedForAdmission[0]
        const chosenEstimate = chosen ? clockEstimates.find((row) => row.pathId === chosen.path.id) : undefined
        const clockOk =
          admission === 'chosen-clock' || admission === 'recycle-safe'
            ? Boolean(chosenEstimate && chosenEstimate.customerHours + clockNeed <= CUSTOMER_DEADLINE_HOURS + 1e-9)
            : admission !== 'reliable-safe' && admission !== 'clock-margin' && admission !== 'joint-book'
              ? true
              : clockEstimates.some((estimate) => estimate.customerHours + clockNeed <= CUSTOMER_DEADLINE_HOURS + 1e-9)
        const protectOk =
          admission !== 'recycle-safe' ||
          invoices
            .filter((row) => row.acceptedAt != null && row.customerPaidAt == null && row.funded > 0)
            .every((row) => {
              const pathEst = clockEstimates.find((estimate) => estimate.pathId === row.pathId)
              return row.deadlineAt - now + 1e-9 >= Math.min(pathEst?.customerHours ?? 12, 4)
            })
        const capacityOk = clockEstimates.some((estimate) => {
          const path = world.paths.find((row) => row.id === estimate.pathId)
          if (!path) return false
          const access = sharedAdmission
            ? Math.min(
                estimate.access,
                estimate.bankPool,
                ...pathResourceIds(path).map((id) => remainingEst[id] ?? estimate.access)
              )
            : Math.min(estimate.access, remainingEst[`path:${path.id}`] ?? estimate.access)
          return access > 1e-9
        })
        const sharedOk = world.paths.some((path) => {
          const estimate = clockEstimates.find((row) => row.pathId === path.id)
          if (!estimate) return false
          return pathResourceIds(path).every((id) => (remainingEst[id] ?? estimate.access) > 1e-9)
        })
        const uncertaintyOk = clockEstimates.some((estimate) => {
          const buffer = estimate.directCount < 3 ? 2 : 0
          return estimate.customerHours + buffer <= CUSTOMER_DEADLINE_HOURS + 1e-9
        })
        const remainingDeadline = CUSTOMER_DEADLINE_HOURS
        const deadlineOk = remainingDeadline + 1e-9 >= Math.min(...clockEstimates.map((row) => row.customerHours), 99)
        const outstandingOk = !(openNeed > 1e-9 && liquid + recoveriesBeforeDeadline + 1e-9 < openNeed + invoice.amount)
        const jointOk =
          admission !== 'joint-book' ||
          jointBookFeasible({
            invoices,
            invoice,
            now,
            liquid,
            estimates: clockEstimates,
            remainingEst,
          })
        admissionChecks += 1
        if (!capitalOk) rejectCapital += 1
        if (!clockOk) rejectClock += 1
        if (!exposureOk) rejectExposure += 1
        if (!jointOk) rejectJoint += 1
        if (!capacityOk) rejectCapacity += 1
        if (!capacityOk) wouldRejectCapacity += 1
        if (!sharedOk) wouldRejectShared += 1
        if (!clockEstimates.some((estimate) => estimate.customerHours <= CUSTOMER_DEADLINE_HOURS + 1e-9)) wouldRejectClock += 1
        if (!uncertaintyOk) wouldRejectUncertainty += 1
        if (!deadlineOk) wouldRejectDeadline += 1
        if (!outstandingOk) wouldRejectOutstanding += 1
        const exposureRequired = admission === 'exposure-cap' || admission === 'joint-book' || admission === 'exposure-defer'
        const capacityRequired = admission === 'joint-book'
        const recycleOk = admission !== 'recycle-safe' || (recycleCapitalOk && protectOk)
        const admitCapitalOk = admission === 'recycle-safe' ? recycleCapitalOk : capitalOk
        if (admitCapitalOk && clockOk && jointOk && recycleOk && (!exposureRequired || exposureOk) && (!capacityRequired || (capacityOk && sharedOk))) {
          invoice.acceptedAt = now
          invoice.deadlineAt = now + CUSTOMER_DEADLINE_HOURS
          admissionAccepted += 1
        } else if (admission === 'defer-safe' || admission === 'reliable-safe' || admission === 'exposure-defer') {
          if (now + 1e-9 >= invoice.arriveAt + patienceHours) invoice.refused = true
        } else {
          invoice.refused = true
        }
        if (input.trace) {
          admissionTraces.push({
            cycle,
            hour,
            invoiceId: invoice.id,
            amount: invoice.amount,
            accepted: invoice.acceptedAt === now,
            liquid,
            inFlight: invoices.reduce((sum, row) => sum + Math.max(0, row.funded - (row.recoveredAmount ?? (row.recoveredAt == null ? 0 : row.funded))), 0),
            unfundedBook: openNeed,
            unsettledObligations: unsettled,
            recoveriesCounted: recoveriesBeforeDeadline,
            recoveryPredicateFalse: recoveryPredicateFalseNow,
            capitalOk: admitCapitalOk,
            exposureOk,
          })
        }
        if (invoice.refused && liquid > 1e-9) {
          refusedWithLiquid += 1
          refusedWithLiquidAmount += invoice.amount
        }
      }

      const open = invoices.filter(
        (invoice) => invoice.acceptedAt != null && invoice.funded + 1e-9 < invoice.amount && now <= invoice.deadlineAt + 1e-9
      )
      outstandingSum += open.reduce((sum, invoice) => sum + (invoice.amount - invoice.funded), 0)
      samples += 1
      const urgentOpen = open.some((invoice) => invoice.deadlineAt - now <= 4 + 1e-9)
      const holdReserve = reserveZar > 0 && (openNeedNow(open) <= 1e-9 || (reserveHoldWhenOpen && !urgentOpen))
      const deployable = Math.max(0, liquid - (holdReserve ? reserveZar : 0))
      if (reserveZar > 0 && openNeedNow(open) <= 1e-9 && liquid > 0 && liquid <= reserveZar + 1e-9) {
        reserveBlocks += 1
        reservePreservedHours += liquid
      }
      if (holdReserve && open.length && liquid > 0 && deployable + 1e-9 < liquid) {
        reserveSpendBlocks += 1
        reservePreservedHours += Math.min(reserveZar, liquid)
      }
      if (!(deployable > 0) || !open.length) continue

      const trueClocks = Object.fromEntries(
        world.paths.map((path) => {
          const bank = world.banks.find((row) => row.id === path.bankId)!
          return [
            path.id,
            realisedClocks({
              path,
              congestion: congestionOf(bank, remaining, contracted.has(bank.id)),
              seed: input.seed,
              invoiceId: 'truth',
              stochastic: false,
            }),
          ]
        })
      )

      const offlinePlan =
        input.mode === 'offline-day'
          ? planOfflineDay({
              invoices: day
                .filter((invoice) => invoice.funded + 1e-9 < invoice.amount && !invoice.refused)
                .map((invoice) => ({
                  id: invoice.id,
                  amount: invoice.amount - invoice.funded,
                  arriveAt: Math.max(now, invoice.acceptedAt ?? invoice.arriveAt),
                  deadlineAt: invoice.acceptedAt != null ? invoice.deadlineAt : (invoice.arriveAt + CUSTOMER_DEADLINE_HOURS),
                })),
              paths: world.paths,
              remaining,
              openingLiquid: liquid,
              recoveries: recoveries.filter((row) => row.at > now).map((row) => ({ at: row.at, amount: row.amount })),
              clocks: trueClocks,
            })
          : null

      const estimates = applyOracle({
        estimates: estimatePaths({
          mode: input.mode,
          paths: world.paths,
          observations,
          recentLimit: input.recentLimit,
          memory: input.memory,
          estimator,
          capacityEstimator,
          now,
          trueNow:
            input.mode === 'clairvoyant-current' || input.mode === 'offline-day'
              ? {
                  customerHours: Object.fromEntries(world.paths.map((path) => [path.id, trueClocks[path.id]!.customer])),
                  recoveryHours: Object.fromEntries(world.paths.map((path) => [path.id, trueClocks[path.id]!.recovery])),
                  access: Object.fromEntries(world.paths.map((path) => [path.id, executableAmount(path, remaining, liquid)])),
                  bankPool: Object.fromEntries(world.banks.map((bank) => [bank.id, remaining[`bank:${bank.id}`] ?? 0])),
                }
              : undefined,
        }),
        world,
        remaining,
        contracted,
        seed: input.seed,
        liquid,
        oracleCustomer: input.oracleCustomer === true,
        oracleRecovery: input.oracleRecovery === true,
        oracleCapacity: input.oracleCapacity === true,
      })

      for (const invoice of open.sort((a, b) => a.deadlineAt - b.deadlineAt || (a.id < b.id ? -1 : 1))) {
        if (holdReserve && !(liquid > reserveZar)) break
        if (!(liquid > 0)) break
        const hoursLeft = invoice.deadlineAt - now
        const planned = offlinePlan?.[invoice.id]
        const plannedPath = planned ? world.paths.find((path) => path.id === planned) : undefined
        const decisionEstimates = applyConditionalEstimates({
          mode: input.mode,
          estimates,
          world,
          remaining,
          contracted,
          liquid,
          need: invoice.amount - invoice.funded,
        })
        const rankOrder =
          allocator === 'round-robin'
            ? world.paths.map((_, index, rows) => rows[(index + roundRobinIndex) % rows.length]!.id)
            : episodeOrder
        if (diagnosticsOn) {
          history.push({
            now,
            invoiceId: invoice.id,
            amount: invoice.amount - invoice.funded,
            hoursLeft,
            liquid,
            observations: cloneObservations(observations),
            remainingEst: { ...remainingEst },
            remaining: { ...remaining },
          })
        }
        const ranked =
          plannedPath
            ? [
                {
                  path: plannedPath,
                  access: executableAmount(plannedPath, remaining, liquid),
                },
                ...rankPaths({
                  estimates: decisionEstimates,
                  remainingEst: remaining,
                  hoursLeft,
                  shared: true,
                  allocator,
                  explore,
                  paths: world.paths,
                  liquid,
                  openNeed: openNeedNow(open),
                  tieBreak,
                  priorityOrder: rankOrder,
                  decisionRng: tieBreak === 'decision-random' ? tieRng : undefined,
                }).filter((row) => row.path.id !== plannedPath.id),
              ]
            : rankPaths({
                estimates: decisionEstimates,
                remainingEst: input.mode === 'clairvoyant-current' || input.mode === 'offline-day' ? remaining : remainingEst,
                hoursLeft,
                shared: manuscript || usesSharedConstraintEstimates(input.mode) || input.mode === 'bank' || isMeanOracle(input.mode) || isInformedOracle(input.mode),
                allocator,
                explore,
                paths: world.paths,
                liquid,
                openNeed: openNeedNow(open),
                tieBreak,
                priorityOrder: rankOrder,
                decisionRng: tieBreak === 'decision-random' ? tieRng : undefined,
              })
        if (diagnosticsOn && ranked.length >= 2) {
          decisions += 1
          const first = decisionEstimates.find((row) => row.pathId === ranked[0]!.path.id)
          const second = decisionEstimates.find((row) => row.pathId === ranked[1]!.path.id)
          const recoveryFirst = allocator === 'recovery-aware'
          if (first && second && clocksAreTied(first, second, recoveryFirst)) tiedDecisions += 1
        } else if (diagnosticsOn && ranked.length === 1) {
          decisions += 1
        }
        for (const candidate of ranked) {
          if (!candidate.path) continue
          const path = candidate.path
          const need = invoice.amount - invoice.funded
          const estimated =
            input.mode === 'clairvoyant-current' || input.mode === 'offline-day'
              ? executableAmount(path, remaining, liquid)
              : Math.min(candidate.access, liquid)
          const spendable = holdReserve ? Math.max(0, liquid - reserveZar) : liquid
          const take = Math.min(need, spendable, estimated)
          if (!(take > 0)) continue
          const can = executableAmount(path, remaining, liquid)
          liquid -= take
          if (take > can + 1e-9) {
            liquid += take
            invoice.bankDeclined += take
            failedAttempts += 1
            observations.push({ pathId: path.id, bankId: path.bankId, amount: take, declined: true })
            remainingEst[`path:${path.id}`] = Math.max(0, (remainingEst[`path:${path.id}`] ?? 0) * 0.5)
            remainingEst[`bank:${path.bankId}`] = Math.max(0, (remainingEst[`bank:${path.bankId}`] ?? 0) * 0.7)
            continue
          }
          for (const id of pathResourceIds(path)) remaining[id] = Math.max(0, (remaining[id] ?? 0) - take)
          for (const id of pathResourceIds(path)) remainingEst[id] = Math.max(0, (remainingEst[id] ?? 0) - take)
          invoice.funded += take
          if (!fundedAt.has(invoice.id)) fundedAt.set(invoice.id, now)
          capitalDeployed += take
          deployedByDay[cycle] = (deployedByDay[cycle] ?? 0) + take
          if (reuse > 1e-9) capitalRedeployed += take
          deploySamples += 1
          unsettledAtDeploy += invoices
            .filter((row) => row.acceptedAt != null && (row.customerPaidAt == null || row.settled + 1e-9 < row.amount))
            .reduce((sum, row) => sum + row.amount, 0)
          inFlightAtDeploy += invoices.reduce((sum, row) => sum + Math.max(0, row.funded - (row.recoveredAmount ?? (row.recoveredAt == null ? 0 : row.funded))), 0)
          invoice.pathId = path.id
          if (input.trace && traces.length < 80) {
            const learned = estimates.find((row) => row.pathId === path.id)
            traces.push({
              cycle,
              hour,
              invoiceId: invoice.id,
              pathId: path.id,
              amount: take,
              customerEst: learned?.customerHours ?? 0,
              recoveryEst: learned?.recoveryHours ?? 0,
              liquidBefore: liquid + take,
            })
          }
          pathFunded[path.id] = (pathFunded[path.id] || 0) + take
          bankFunded[path.bankId] = (bankFunded[path.bankId] || 0) + take
          const bank = world.banks.find((row) => row.id === path.bankId)!
          const clocks = realisedClocks({
            path,
            congestion: congestionOf(bank, remaining, contracted.has(path.bankId)),
            seed: input.seed,
            invoiceId: invoice.id,
            stochastic: world.stochasticClocks,
          })
          capitalHours += take * clocks.recovery
          realisedCustomerHours += take * clocks.customer
          realisedRecoveryHours += take * clocks.recovery
          realisedAmount += take
          if (allocator === 'round-robin') roundRobinIndex += 1
          payments.push({ at: now + clocks.customer, invoiceId: invoice.id, amount: take, pathId: path.id })
          recoveries.push({ at: now + clocks.recovery, invoiceId: invoice.id, amount: take })
          const keep =
            world.observationKeep >= 1 || mulberry32(mixSeed(input.seed, cycle, 21, invoice.id.length + hour))() < world.observationKeep
          if (keep) {
            if (manuscript) {
              const observation: PathObservation = {
                pathId: path.id,
                bankId: path.bankId,
                amount: take,
                declined: false,
                fundedAt: now,
              }
              observations.push(observation)
              pendingEvents.set(observation, {
                customerAt: now + clocks.customer,
                recoveryAt: now + clocks.recovery,
              })
            } else {
              observations.push({
                pathId: path.id,
                bankId: path.bankId,
                amount: take,
                declined: false,
              customerHours: clocks.customer,
              recoveryHours: clocks.recovery,
              })
              if (diagnosticsOn && firstObservationAt[path.id] == null) firstObservationAt[path.id] = now
            }
          }
          const learned = estimates.find((row) => row.pathId === path.id)
          if (learned) {
            const err = Math.abs(learned.customerHours - clocks.customer)
            learningAbs += err
            learningN += 1
            if (bankingIndex <= 2) {
              learningAbsEarly += err
              learningNEarly += 1
            } else {
              learningAbsLate += err
              learningNLate += 1
            }
          }
          if (invoice.funded + 1e-9 >= invoice.amount) break
        }
      }
    }
    const endEstimates = estimatePaths({
      mode: input.mode,
      paths: world.paths,
      observations,
      recentLimit: input.recentLimit,
      memory: input.memory,
      estimator,
      capacityEstimator,
      now: cycle * 24 + 18,
    })
    cycleEstimates.push(
      Object.fromEntries(
        endEstimates.map((row) => [row.pathId, { customerHours: row.customerHours, recoveryHours: row.recoveryHours, directCount: row.directCount }])
      )
    )
    carriedCapital.push(liquid)
  }

  for (let now = 0; now <= horizon; now++) {
    const due = applyDueEvents({
      now,
      invoices: invoiceMap,
      payments,
      recoveries,
      liquid,
      latestPayment: manuscript,
      partRecovery,
    })
    reuse += due.reuse
    liquid = due.liquid
  }

  for (let cycle = 0; cycle < cycles; cycle++) {
    cycleOnTime.push(
      invoices
        .filter((invoice) => Math.floor(invoice.arriveAt / 24) === cycle)
        .reduce((sum, invoice) => {
          if (invoice.acceptedAt == null || invoice.customerPaidAt == null) return sum
          if (manuscript && (invoice.settled + 1e-9 < invoice.amount || invoice.funded + 1e-9 < invoice.amount)) return sum
          return invoice.customerPaidAt <= invoice.deadlineAt + 1e-9 ? sum + (manuscript ? invoice.amount : invoice.settled) : sum
        }, 0)
    )
  }

  const scored = invoices.filter((invoice) => invoice.arriveAt + 1e-9 >= 0)
  const score = scoreLedger(scored, horizon, { capitalHours }, { fullInvoice: manuscript })
  const recon = reconcileDemand(score)
  let onTimeCount = 0
  let acceptedCount = 0
  for (const invoice of scored) {
    if (invoice.acceptedAt == null) continue
    acceptedCount += 1
    if (classifyInvoice(invoice, horizon) === 'on-time') onTimeCount += 1
  }

  return {
    seed: input.seed,
    condition: input.condition,
    mode: input.mode,
    admission,
    allocator,
    explore,
    presented: score.presented,
    accepted: score.accepted,
    refused: score.refused,
    onTime: score.onTime,
    late: score.late,
    unfunded: score.unfunded,
    outstanding: score.outstanding,
    amountReliability: score.accepted > 0 ? score.onTime / score.accepted : 0,
    presentedReliability: score.presented > 0 ? score.onTime / score.presented : 0,
    countReliability: acceptedCount > 0 ? onTimeCount / acceptedCount : 0,
    acceptedCount,
    onTimeCount,
    capitalHours,
    reuse,
    capitalProductivity: capitalHours > 0 ? score.onTime / (capitalHours / 24) : 0,
    failedAttempts,
    concentrationPath: herfindahl(Object.values(pathFunded)),
    concentrationBank: herfindahl(Object.values(bankFunded)),
    learningMae: learningN > 0 ? learningAbs / learningN : 0,
    learningMaeEarly: learningNEarly > 0 ? learningAbsEarly / learningNEarly : 0,
    learningMaeLate: learningNLate > 0 ? learningAbsLate / learningNLate : 0,
    meanOutstanding: samples > 0 ? outstandingSum / samples : 0,
    reconOk: recon.ok,
    pathFunded,
    traces,
    admissionTraces,
    cycleOnTime,
    cycleEstimates,
    deferred: scored.filter((invoice) => invoice.acceptedAt == null && !invoice.refused).reduce((sum, invoice) => sum + invoice.amount, 0),
    abandoned:
      admission === 'defer-safe' || admission === 'reliable-safe' || admission === 'exposure-defer'
        ? scored.filter((invoice) => invoice.refused && invoice.acceptedAt == null).reduce((sum, invoice) => sum + invoice.amount, 0)
        : 0,
    idleCapitalHours,
    carriedCapital,
    terminalLiquid: liquid,
    inFlightEnd: scored.reduce((sum, invoice) => sum + Math.max(0, invoice.funded - (invoice.recoveredAmount ?? (invoice.recoveredAt == null ? 0 : invoice.funded))), 0),
    outstandingAccepted: scored
      .filter((invoice) => invoice.acceptedAt != null && classifyInvoice(invoice, horizon) !== 'on-time')
      .reduce((sum, invoice) => sum + invoice.amount, 0),
    failures: scored
      .filter((invoice) => invoice.acceptedAt != null && classifyInvoice(invoice, horizon) !== 'on-time')
      .map((invoice) => ({
        invoiceId: invoice.id,
        amount: invoice.amount,
        acceptedAt: invoice.acceptedAt!,
        deadlineAt: invoice.deadlineAt,
        funded: invoice.funded,
        settled: invoice.settled,
        customerPaidAt: invoice.customerPaidAt,
        recoveredAt: invoice.recoveredAt,
        pathId: invoice.pathId,
        kind: classifyInvoice(invoice, horizon),
      })),
    admissionChecks,
    admissionAccepted,
    rejectCapital,
    rejectClock,
    rejectExposure,
    rejectJoint,
    rejectCapacity,
    wouldRejectCapacity,
    wouldRejectShared,
    wouldRejectClock,
    wouldRejectUncertainty,
    wouldRejectDeadline,
    wouldRejectOutstanding,
    reserveBlocks,
    reservePreservedHours,
    reserveSpendBlocks,
    recoveryPredicateChecks,
    recoveryPredicateFalse,
    unfundedCountedAsRecovery,
    overdueRecoveryCounted,
    recoveredCountedAgain,
    capitalDeployed,
    capitalRecovered,
    capitalRedeployed: Math.min(capitalRecovered, Math.max(0, capitalDeployed - (input.openingZar ?? 30))),
    intradayTurns:
      deployedByDay.filter((value) => value > 0).reduce((sum, value) => sum + value, 0) /
      Math.max(1, deployedByDay.filter((value) => value > 0).length) /
      Math.max(1, input.openingZar ?? 30),
    interdayTurns: capitalRecovered / Math.max(1, input.openingZar ?? 30),
    refusedWithLiquid,
    refusedWithLiquidAmount,
    meanUnsettledAtDeploy: deploySamples > 0 ? unsettledAtDeploy / deploySamples : 0,
    meanInFlightAtDeploy: deploySamples > 0 ? inFlightAtDeploy / deploySamples : 0,
    diagnostics: diagnosticsOn
      ? {
          meanCustomerHours: realisedAmount > 0 ? realisedCustomerHours / realisedAmount : 0,
          meanRecoveryHours: realisedAmount > 0 ? realisedRecoveryHours / realisedAmount : 0,
          observedPaths: world.paths.filter((path) => firstObservationAt[path.id] != null).length,
          unobservedPaths: world.paths.filter((path) => firstObservationAt[path.id] == null).length,
          firstObservationAt,
          pathShares: Object.fromEntries(
            world.paths.map((path) => [path.id, realisedAmount > 0 ? (pathFunded[path.id] || 0) / realisedAmount : 0])
          ),
          decisions,
          tiedDecisions,
          pathsSampled: world.paths.filter((path) => (pathFunded[path.id] || 0) > 1e-9).length,
          history,
        }
      : undefined,
  }
}

function applyOracle(input: {
  estimates: ReturnType<typeof estimatePaths>
  world: WorldSpec
  remaining: Record<string, number>
  contracted: Set<string>
  seed: number
  liquid: number
  oracleCustomer: boolean
  oracleRecovery: boolean
  oracleCapacity: boolean
}): ReturnType<typeof estimatePaths> {
  if (!input.oracleCustomer && !input.oracleRecovery && !input.oracleCapacity) return input.estimates
  return input.estimates.map((estimate) => {
    const path = input.world.paths.find((row) => row.id === estimate.pathId)!
    const bank = input.world.banks.find((row) => row.id === path.bankId)!
    const clocks = realisedClocks({
      path,
      congestion: congestionOf(bank, input.remaining, input.contracted.has(bank.id)),
      seed: input.seed,
      invoiceId: 'truth',
      stochastic: false,
    })
    return {
      ...estimate,
      customerHours: input.oracleCustomer ? clocks.customer : estimate.customerHours,
      recoveryHours: input.oracleRecovery ? clocks.recovery : estimate.recoveryHours,
      access: input.oracleCapacity ? executableAmount(path, input.remaining, input.liquid) : estimate.access,
      bankPool: input.oracleCapacity ? (input.remaining[`bank:${bank.id}`] ?? estimate.bankPool) : estimate.bankPool,
    }
  })
}

function jointBookFeasible(input: {
  invoices: LedgerInvoice[]
  invoice: LedgerInvoice
  now: number
  liquid: number
  estimates: Array<{ pathId: string; customerHours: number; recoveryHours: number; access: number; bankPool: number; directCount: number }>
  remainingEst: Record<string, number>
}): boolean {
  const fastest = Math.min(...input.estimates.map((row) => row.customerHours), 99)
  if (fastest > CUSTOMER_DEADLINE_HOURS + 1e-9) return false
  const unsettled = input.invoices.filter(
    (row) => row.acceptedAt != null && (row.customerPaidAt == null || row.settled + 1e-9 < row.amount)
  )
  for (const row of unsettled) {
    const hoursLeft = row.deadlineAt - input.now
    const pathEst = input.estimates.find((estimate) => estimate.pathId === row.pathId)
    const remainingCustomer = pathEst?.customerHours ?? 12
    if (row.customerPaidAt == null && hoursLeft + 1e-9 < Math.min(remainingCustomer, 4)) return false
  }
  const open = input.invoices.filter(
    (row) => row.acceptedAt != null && row.funded + 1e-9 < row.amount && input.now <= row.deadlineAt + 1e-9
  )
  const need = open.reduce((sum, row) => sum + Math.max(0, row.amount - row.funded), 0) + input.invoice.amount
  const soon = input.invoices
    .filter((row) => unrecoveredCapital(row) > 1e-9 && row.acceptedAt != null)
    .reduce((sum, row) => {
      const pathEst = input.estimates.find((estimate) => estimate.pathId === row.pathId)
      const recoveryHours = pathEst?.recoveryHours ?? 12
      return (row.acceptedAt ?? input.now) + recoveryHours <= input.now + CUSTOMER_DEADLINE_HOURS + 1e-9 ? sum + unrecoveredCapital(row) : sum
    }, 0)
  if (input.liquid + soon + 1e-9 < need) return false
  const executable = input.estimates.reduce((sum, estimate) => sum + Math.max(0, Math.min(estimate.access, estimate.bankPool)), 0)
  const remainingShared = Object.values(input.remainingEst).reduce((sum, value) => sum + Math.max(0, value), 0)
  if (executable + 1e-9 < Math.min(need, input.liquid) && remainingShared + 1e-9 < Math.min(need, input.liquid)) return false
  return true
}

function openNeedNow(open: LedgerInvoice[]): number {
  return open.reduce((sum, invoice) => sum + Math.max(0, invoice.amount - invoice.funded), 0)
}

/** Capital still outstanding on an invoice. Partial recovery reduces this remainder. */
export function unrecoveredCapital(invoice: Pick<LedgerInvoice, 'funded' | 'recoveredAt' | 'recoveredAmount'>): number {
  if (invoice.recoveredAmount != null) return Math.max(0, invoice.funded - invoice.recoveredAmount)
  return invoice.recoveredAt == null ? Math.max(0, invoice.funded) : 0
}

export function dayPhysicalBoundForSeed(seed: number, condition: WithinBankCondition, openingZar = 30): number {
  const world = worldFor(condition)
  let bound = 0
  for (let cycle = 0; cycle < WITHIN_BANK_CYCLES; cycle++) {
    const date = new Date(Date.parse(WITHIN_BANK_START + 'T00:00:00.000Z') + cycle * 86400000)
    const weekday = date.getUTCDay()
    if (weekday === 0 || weekday === 6) continue
    const accepted = invoicesForDay(seed, cycle).reduce((sum, invoice) => sum + invoice.amount, 0)
    const contractedBanks = contractedBanksFor(world, cycle)
    const pools = world.banks.map((bank) => (contractedBanks.has(bank.id) ? bank.poolNominal * bank.contractionScale : bank.poolNominal))
    const pathAccess = world.paths.map((path) =>
      contractedBanks.has(path.bankId) ? path.accessNominal * path.accessKeepOnContraction : path.accessNominal
    )
    const receivingCaps = world.resources.filter((row) => row.kind === 'receivingAccount').map((row) => row.dailyCap)
    bound += physicalDayBound({
      accepted,
      bankPools: pools,
      pathAccess,
      receivingCaps,
      openingLiquid: openingZar,
      reusable: true,
    })
  }
  return bound
}
