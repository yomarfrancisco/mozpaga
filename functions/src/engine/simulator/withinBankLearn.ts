/**
 * Information views for the within-bank experiment.
 * Direct observations and borrowed evidence stay distinguishable.
 */

import type { WithinBankPath } from './withinBankWorld'

export type InfoMode =
  | 'none'
  | 'bank'
  | 'path'
  | 'hierarchical'
  | 'hierarchical-shared'
  | 'hierarchical-adaptive'
  | 'clairvoyant-current'
  | 'offline-day'
  | 'oracle-path-mean'
  | 'oracle-bank-mean'
  | 'oracle-structural-path'
  | 'oracle-structural-bank'
  | 'oracle-conditional-path'
  | 'oracle-conditional-bank'

export type CapacityEstimator = 'legacy' | 'shared'

export type MemoryMode = 'all' | 'recent12' | 'adaptive'

export type PathObservation = {
  pathId: string
  bankId: string
  amount: number
  declined: boolean
  customerHours?: number
  recoveryHours?: number
  fundedAt?: number
}

export type DurationEstimator = 'completed-mean' | 'km-rmst'

export const KM_HORIZON_HOURS = 24
export const KM_SPARSE_COMPLETED = 3

export type PathEstimate = {
  pathId: string
  bankId: string
  customerHours: number
  recoveryHours: number
  access: number
  bankPool: number
  directCount: number
  borrowedCount: number
  borrowedFrom: 'none' | 'prior' | 'bank' | 'path'
}

const PRIOR_CUSTOMER = 12
const PRIOR_RECOVERY = 12
const PRIOR_ACCESS = 40
const PRIOR_BANK = 60
const SHRINK_K = 3

function mean(values: number[], fallback: number): number {
  if (!values.length) return fallback
  return values.reduce((sum, value) => sum + value, 0) / values.length
}

function shrink(direct: number[], parent: number): number {
  if (!direct.length) return parent
  const weight = direct.length / (direct.length + SHRINK_K)
  return weight * mean(direct, parent) + (1 - weight) * parent
}

function variance(values: number[]): number {
  if (values.length < 2) return 4
  const m = mean(values, 0)
  return values.reduce((sum, value) => sum + (value - m) ** 2, 0) / (values.length - 1)
}

/**
 * Kaplan–Meier restricted mean duration.
 * Horizon is 24 hours. Completed durations are events. Pending durations
 * contribute only the elapsed lower bound now - fundedAt. Future event
 * times are not used. If fewer than three completions exist, fall back to
 * the larger of the 12-hour prior, the completed mean, and the mean lower
 * bound. If the survival curve remains positive at the last support point
 * before the horizon, hold that survival value through the horizon.
 */
export function kmRestrictedMean(input: {
  completed: number[]
  censored: number[]
  horizon?: number
  prior?: number
}): number {
  const horizon = input.horizon ?? KM_HORIZON_HOURS
  const prior = input.prior ?? PRIOR_CUSTOMER
  const completed = input.completed.filter((value) => Number.isFinite(value) && value >= 0)
  const censored = input.censored.filter((value) => Number.isFinite(value) && value >= 0)
  if (completed.length < KM_SPARSE_COMPLETED) {
    const lower = [...completed, ...censored]
    if (!lower.length) return prior
    return Math.max(prior, mean(completed, 0) || 0, mean(lower, prior))
  }
  type Point = { time: number; event: boolean }
  const points: Point[] = [
    ...completed.map((time) => ({ time: Math.min(time, horizon), event: time <= horizon + 1e-12 })),
    ...censored.map((time) => ({ time: Math.min(time, horizon), event: false })),
  ].sort((a, b) => a.time - b.time || Number(b.event) - Number(a.event))
  let atRisk = points.length
  let survival = 1
  let previous = 0
  let area = 0
  let index = 0
  while (index < points.length) {
    const time = points[index]!.time
    if (time > previous) {
      area += survival * (Math.min(time, horizon) - previous)
      previous = time
    }
    let events = 0
    let censoredHere = 0
    while (index < points.length && Math.abs(points[index]!.time - time) <= 1e-12) {
      if (points[index]!.event) events += 1
      else censoredHere += 1
      index += 1
    }
    if (atRisk > 0 && events > 0) survival *= 1 - events / atRisk
    atRisk -= events + censoredHere
    if (previous >= horizon - 1e-12) break
  }
  if (previous < horizon) area += survival * (horizon - previous)
  return Math.max(1, area)
}

/**
 * Bank-level clock aggregate used by structural and conditional bank oracles.
 * Sibling path clocks and queue responses are averaged before any decision.
 * The aggregate cannot recover path identity: every sibling in the bank
 * receives the same customer, recovery and queue parameters.
 */
export function bankClockAggregate(paths: WithinBankPath[], bankId: string): {
  customerHours: number
  recoveryHours: number
  queueNormal: number
  queueCongested: number
} {
  const siblings = paths.filter((row) => row.bankId === bankId)
  const avg = (values: number[], fallback: number) => mean(values, fallback)
  return {
    customerHours: avg(siblings.map((row) => row.customerHours), PRIOR_CUSTOMER),
    recoveryHours: avg(siblings.map((row) => row.recoveryHours), PRIOR_RECOVERY),
    queueNormal: avg(siblings.map((row) => row.queueNormal), 0.5),
    queueCongested: avg(siblings.map((row) => row.queueCongested), 2),
  }
}

export function isStructuralOracle(mode: InfoMode): boolean {
  return mode === 'oracle-structural-path' || mode === 'oracle-structural-bank' || mode === 'oracle-path-mean' || mode === 'oracle-bank-mean'
}

export function isConditionalOracle(mode: InfoMode): boolean {
  return mode === 'oracle-conditional-path' || mode === 'oracle-conditional-bank'
}

export function isInformedOracle(mode: InfoMode): boolean {
  return isMeanOracle(mode) || isStructuralOracle(mode) || isConditionalOracle(mode)
}

function adaptiveShrink(direct: number[], siblingMeans: number[], parent: number): number {
  if (!direct.length) return parent
  const pathMean = mean(direct, parent)
  const within = Math.max(0.25, variance(direct))
  const between = siblingMeans.length >= 2 ? Math.max(0, variance(siblingMeans) - within / Math.max(1, direct.length)) : 1
  const tau2 = Math.max(0.15, between)
  const weight = tau2 / (tau2 + within / direct.length)
  return weight * pathMean + (1 - weight) * parent
}

export function selectMemory(observations: PathObservation[], memory: MemoryMode = 'all', recentLimit?: number): PathObservation[] {
  if (recentLimit && recentLimit > 0) return observations.slice(-recentLimit)
  if (memory === 'recent12') return observations.slice(-12)
  if (memory !== 'adaptive' || observations.length <= 8) return observations
  const recent = observations.slice(-4).filter((row) => !row.declined && row.customerHours != null)
  const older = observations.slice(0, -4).filter((row) => !row.declined && row.customerHours != null)
  if (recent.length < 3 || older.length < 3) return observations
  const recentMean = mean(recent.map((row) => row.customerHours!), 0)
  const olderMean = mean(older.map((row) => row.customerHours!), 0)
  return Math.abs(recentMean - olderMean) > 2.5 ? observations.slice(-6) : observations
}

function clockSample(rows: PathObservation[], clock: 'customerHours' | 'recoveryHours', now: number | undefined, estimator: DurationEstimator, prior: number): number {
  const completed = rows.map((row) => row[clock]).filter((value): value is number => value != null)
  if (estimator !== 'km-rmst' || now == null) return mean(completed, prior)
  const censored = rows
    .filter((row) => row[clock] == null && row.fundedAt != null)
    .map((row) => Math.max(0, now - row.fundedAt!))
  return kmRestrictedMean({ completed, censored, prior })
}

export function estimatePaths(input: {
  mode: InfoMode
  paths: WithinBankPath[]
  observations: PathObservation[]
  recentLimit?: number
  memory?: MemoryMode
  estimator?: DurationEstimator
  capacityEstimator?: CapacityEstimator
  now?: number
  trueNow?: {
    customerHours: Record<string, number>
    recoveryHours: Record<string, number>
    access: Record<string, number>
    bankPool: Record<string, number>
  }
}): PathEstimate[] {
  if ((input.mode === 'clairvoyant-current' || input.mode === 'offline-day') && input.trueNow) {
    return input.paths.map((path) => ({
      pathId: path.id,
      bankId: path.bankId,
      customerHours: input.trueNow!.customerHours[path.id] ?? PRIOR_CUSTOMER,
      recoveryHours: input.trueNow!.recoveryHours[path.id] ?? PRIOR_RECOVERY,
      access: input.trueNow!.access[path.id] ?? PRIOR_ACCESS,
      bankPool: input.trueNow!.bankPool[path.bankId] ?? PRIOR_BANK,
      directCount: 0,
      borrowedCount: 0,
      borrowedFrom: 'none',
    }))
  }

  const source = selectMemory(input.observations, input.memory ?? 'all', input.recentLimit)
  const byPath = new Map<string, PathObservation[]>()
  const byBank = new Map<string, PathObservation[]>()
  for (const row of source) {
    byPath.set(row.pathId, [...(byPath.get(row.pathId) || []), row])
    byBank.set(row.bankId, [...(byBank.get(row.bankId) || []), row])
  }

  return input.paths.map((path) => {
    const direct = byPath.get(path.id) || []
    const bankRows = byBank.get(path.bankId) || []
    const directOk = direct.filter((row) => !row.declined)
    const bankOk = bankRows.filter((row) => !row.declined)
    const estimator = input.estimator ?? 'completed-mean'
    const directCustomer = directOk.map((row) => row.customerHours).filter((value): value is number => value != null)
    const bankCustomer = bankOk.map((row) => row.customerHours).filter((value): value is number => value != null)
    const directRecovery = directOk.map((row) => row.recoveryHours).filter((value): value is number => value != null)
    const bankRecovery = bankOk.map((row) => row.recoveryHours).filter((value): value is number => value != null)
    const directAccess = directOk.map((row) => row.amount)
    const bankAccess = bankOk.map((row) => row.amount)
    const pathCustomer = clockSample(directOk, 'customerHours', input.now, estimator, PRIOR_CUSTOMER)
    const pathRecovery = clockSample(directOk, 'recoveryHours', input.now, estimator, PRIOR_RECOVERY)
    const bankCustomerEst = clockSample(bankOk, 'customerHours', input.now, estimator, PRIOR_CUSTOMER)
    const bankRecoveryEst = clockSample(bankOk, 'recoveryHours', input.now, estimator, PRIOR_RECOVERY)

    if (input.mode === 'none') {
      return {
        pathId: path.id,
        bankId: path.bankId,
        customerHours: PRIOR_CUSTOMER,
        recoveryHours: PRIOR_RECOVERY,
        access: PRIOR_ACCESS,
        bankPool: PRIOR_BANK,
        directCount: 0,
        borrowedCount: 1,
        borrowedFrom: 'prior',
      }
    }

    if (input.mode === 'bank') {
      return {
        pathId: path.id,
        bankId: path.bankId,
        customerHours: bankCustomerEst,
        recoveryHours: bankRecoveryEst,
        access: Math.max(PRIOR_ACCESS, mean(bankAccess, PRIOR_ACCESS)),
        bankPool: Math.max(PRIOR_BANK, bankOk.reduce((sum, row) => sum + row.amount, 0) || PRIOR_BANK),
        directCount: 0,
        borrowedCount: bankCustomer.length,
        borrowedFrom: bankCustomer.length ? 'bank' : 'prior',
      }
    }

    if (input.mode === 'path') {
      return {
        pathId: path.id,
        bankId: path.bankId,
        customerHours: pathCustomer,
        recoveryHours: pathRecovery,
        access: Math.max(PRIOR_ACCESS, mean(directAccess, PRIOR_ACCESS)),
        bankPool: PRIOR_BANK,
        directCount: directCustomer.length,
        borrowedCount: directCustomer.length ? 0 : 1,
        borrowedFrom: directCustomer.length ? 'path' : 'prior',
      }
    }

    if (
      input.mode === 'oracle-path-mean' ||
      input.mode === 'oracle-bank-mean' ||
      input.mode === 'oracle-structural-path' ||
      input.mode === 'oracle-structural-bank' ||
      input.mode === 'oracle-conditional-path' ||
      input.mode === 'oracle-conditional-bank'
    ) {
      const bankLevel =
        input.mode === 'oracle-bank-mean' ||
        input.mode === 'oracle-structural-bank' ||
        input.mode === 'oracle-conditional-bank'
      const aggregate = bankClockAggregate(input.paths, path.bankId)
      return {
        pathId: path.id,
        bankId: path.bankId,
        customerHours: bankLevel ? aggregate.customerHours : path.customerHours,
        recoveryHours: bankLevel ? aggregate.recoveryHours : path.recoveryHours,
        access: Math.max(PRIOR_ACCESS, mean(bankAccess, PRIOR_ACCESS)),
        bankPool: Math.max(PRIOR_BANK, bankOk.reduce((sum, row) => sum + row.amount, 0) || PRIOR_BANK),
        directCount: 0,
        borrowedCount: 0,
        borrowedFrom: 'none',
      }
    }

    const bankCustomerMean = bankCustomerEst
    const bankRecoveryMean = bankRecoveryEst
    const siblingCustomer = input.paths
      .filter((row) => row.bankId === path.bankId)
      .map((row) => clockSample((byPath.get(row.id) || []).filter((obs) => !obs.declined), 'customerHours', input.now, estimator, Number.NaN))
      .filter((value) => Number.isFinite(value))
    const siblingRecovery = input.paths
      .filter((row) => row.bankId === path.bankId)
      .map((row) => clockSample((byPath.get(row.id) || []).filter((obs) => !obs.declined), 'recoveryHours', input.now, estimator, Number.NaN))
      .filter((value) => Number.isFinite(value))
    const customerHours =
      estimator === 'km-rmst'
        ? pathCustomer
        : input.mode === 'hierarchical-adaptive'
          ? adaptiveShrink(directCustomer, siblingCustomer, bankCustomerMean)
          : shrink(directCustomer, bankCustomerMean)
    const recoveryHours =
      estimator === 'km-rmst'
        ? pathRecovery
        : input.mode === 'hierarchical-adaptive'
          ? adaptiveShrink(directRecovery, siblingRecovery, bankRecoveryMean)
          : shrink(directRecovery, bankRecoveryMean)
    return {
      pathId: path.id,
      bankId: path.bankId,
      customerHours,
      recoveryHours,
      access: shrink(directAccess, Math.max(PRIOR_ACCESS, mean(bankAccess, PRIOR_ACCESS))),
      bankPool: Math.max(PRIOR_BANK, bankOk.reduce((sum, row) => sum + row.amount, 0) || PRIOR_BANK),
      directCount: directCustomer.length,
      borrowedCount: directCustomer.length ? Math.max(0, bankCustomer.length - directCustomer.length) : bankCustomer.length,
      borrowedFrom: directCustomer.length ? 'path' : bankCustomer.length ? 'bank' : 'prior',
    }
  }).map((estimate) => {
    if (input.capacityEstimator !== 'shared') return estimate
    if (input.mode === 'none' || input.mode === 'clairvoyant-current' || input.mode === 'offline-day') return estimate
    const bankRows = byBank.get(estimate.bankId) || []
    const bankOk = bankRows.filter((row) => !row.declined)
    const bankAccess = bankOk.map((row) => row.amount)
    return {
      ...estimate,
      access: Math.max(PRIOR_ACCESS, mean(bankAccess, PRIOR_ACCESS)),
      bankPool: Math.max(PRIOR_BANK, bankOk.reduce((sum, row) => sum + row.amount, 0) || PRIOR_BANK),
    }
  })
}

export function usesSharedConstraintEstimates(mode: InfoMode): boolean {
  return (
    mode === 'hierarchical-shared' ||
    mode === 'hierarchical-adaptive' ||
    mode === 'clairvoyant-current' ||
    mode === 'offline-day' ||
    mode === 'oracle-path-mean' ||
    mode === 'oracle-bank-mean' ||
    mode === 'oracle-structural-path' ||
    mode === 'oracle-structural-bank' ||
    mode === 'oracle-conditional-path' ||
    mode === 'oracle-conditional-bank'
  )
}

export function isMeanOracle(mode: InfoMode): boolean {
  return mode === 'oracle-path-mean' || mode === 'oracle-bank-mean'
}
