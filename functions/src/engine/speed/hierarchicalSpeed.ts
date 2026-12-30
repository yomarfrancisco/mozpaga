/**
 * Shadow hierarchical speed. Direct path evidence earns weight as samples grow.
 * Borrowed evidence stays labelled as borrowed. Live routing does not read this.
 */
import { WIDE_SPEED_PRIOR, type RouteSpeedBelief, type SpeedSample } from './learn'
import { mapResidualCorridor } from './residualPathMap'

export type HierarchicalSpeedBelief = RouteSpeedBelief & {
  directCount: number
  borrowedCount: number
  borrowedFrom: 'path' | 'originAccount' | 'receivingAccount' | 'bankPair' | 'corridor'
  logMean: number
}

const PRIOR_LOG_MEAN = Math.log(WIDE_SPEED_PRIOR.meanHours)
const PRIOR_LOG_SD = 0.55
const SHRINK_K = 3

function logHours(hours: number): number {
  return Math.log(Math.max(hours, 0.25))
}

function hoursFromLog(value: number): number {
  return Math.exp(value)
}

function mean(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length
}

function sd(values: number[], fallback: number): number {
  if (values.length < 2) return fallback
  const avg = mean(values)
  return Math.sqrt(values.reduce((sum, value) => sum + (value - avg) ** 2, 0) / (values.length - 1))
}

function parentKeys(pathId: string): { origin: string; receiving: string; bankPair: string } {
  const mapped = mapResidualCorridor(pathId)
  if (!mapped) {
    return { origin: pathId, receiving: pathId, bankPair: pathId }
  }
  return {
    origin: `mz:${mapped.mzBankId}:${mapped.mzAccountId}`,
    receiving: `za:${mapped.zaBankId}:${mapped.zaAccountId}`,
    bankPair: `${mapped.mzBankId}__${mapped.zaBankId}__${mapped.rail}`,
  }
}

function shrink(direct: number[], parentLog: number, parentSd: number): { logMean: number; logSd: number; borrowed: number } {
  if (!direct.length) {
    return { logMean: parentLog, logSd: parentSd, borrowed: 1 }
  }
  const directMean = mean(direct)
  const weight = direct.length / (direct.length + SHRINK_K)
  return {
    logMean: weight * directMean + (1 - weight) * parentLog,
    logSd: Math.max(0.15, sd(direct, parentSd) / Math.sqrt(direct.length)),
    borrowed: 0,
  }
}

export function learnHierarchicalSpeeds(samples: SpeedSample[]): HierarchicalSpeedBelief[] {
  const finished = samples.filter((row) => !row.censored)
  const byPath = new Map<string, number[]>()
  for (const sample of finished) {
    const list = byPath.get(sample.pathId) || []
    list.push(logHours(sample.hours))
    byPath.set(sample.pathId, list)
  }
  const pathIds = [...new Set([...byPath.keys(), ...samples.map((row) => row.pathId)])]
  return pathIds.map((pathId) => {
    const direct = byPath.get(pathId) || []
    const keys = parentKeys(pathId)
    const others = finished.filter((row) => row.pathId !== pathId)
    const corridorLogs = others.map((row) => logHours(row.hours))
    const originLogs = others.filter((row) => parentKeys(row.pathId).origin === keys.origin).map((row) => logHours(row.hours))
    const receivingLogs = others
      .filter((row) => parentKeys(row.pathId).receiving === keys.receiving)
      .map((row) => logHours(row.hours))
    const pairLogs = others.filter((row) => parentKeys(row.pathId).bankPair === keys.bankPair).map((row) => logHours(row.hours))

    let parentLog = PRIOR_LOG_MEAN
    let parentSd = PRIOR_LOG_SD
    let borrowedFrom: HierarchicalSpeedBelief['borrowedFrom'] = 'corridor'
    if (corridorLogs.length) {
      parentLog = mean(corridorLogs)
      parentSd = sd(corridorLogs, PRIOR_LOG_SD)
      borrowedFrom = 'corridor'
    }
    if (pairLogs.length) {
      parentLog = mean(pairLogs)
      parentSd = sd(pairLogs, parentSd)
      borrowedFrom = 'bankPair'
    }
    if (receivingLogs.length) {
      parentLog = mean(receivingLogs)
      parentSd = sd(receivingLogs, parentSd)
      borrowedFrom = 'receivingAccount'
    }
    if (originLogs.length) {
      parentLog = mean(originLogs)
      parentSd = sd(originLogs, parentSd)
      borrowedFrom = 'originAccount'
    }

    const shrunk = shrink(direct, parentLog, parentSd)
    const waiting = samples.filter((row) => row.pathId === pathId && row.censored)
    let meanHours = hoursFromLog(shrunk.logMean)
    for (const wait of waiting) {
      if (wait.hours > meanHours) meanHours = wait.hours
    }
    return {
      pathId,
      meanHours,
      sdHours: Math.max(1, hoursFromLog(shrunk.logMean + shrunk.logSd) - meanHours),
      meanCapacityZar: WIDE_SPEED_PRIOR.meanCapacityZar,
      sdCapacityZar: WIDE_SPEED_PRIOR.sdCapacityZar,
      sampleCount: direct.length,
      waitingCount: waiting.length,
      directCount: direct.length,
      borrowedCount: direct.length ? 0 : originLogs.length || receivingLogs.length || pairLogs.length || corridorLogs.length,
      borrowedFrom: direct.length ? 'path' : borrowedFrom,
      logMean: shrunk.logMean,
    }
  })
}
