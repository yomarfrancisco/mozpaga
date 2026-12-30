/**
 * Shadow speed learning. Learns only from bank transfers whose client supplier
 * invoice is on file and whose times are bank-confirmed.
 * Live routing does not read this.
 */
import type { RouteEvidence } from '../belief/types'
import { supplierInvoiceOnFileOf } from '../../belief/supplierInvoice'

export type SpeedSample = {
  pathId: string
  amountZar: number
  hours: number
  censored: boolean
}

export type RouteSpeedBelief = {
  pathId: string
  meanHours: number
  sdHours: number
  meanCapacityZar: number
  sdCapacityZar: number
  sampleCount: number
  waitingCount: number
}

export const WIDE_SPEED_PRIOR: Omit<RouteSpeedBelief, 'pathId'> = {
  meanHours: 18,
  sdHours: 18,
  meanCapacityZar: 50_000,
  sdCapacityZar: 50_000,
  sampleCount: 0,
  waitingCount: 0,
}

function pathIdOf(row: RouteEvidence): string | null {
  if ((row.channel || 'card') === 'eft') return row.eftCorridorId || row.issuerAcquirerPairId
  return null
}

function hoursBetween(start: string | null | undefined, end: string | null | undefined): number | null {
  if (!start || !end) return null
  const a = Date.parse(start)
  const b = Date.parse(end)
  if (!Number.isFinite(a) || !Number.isFinite(b) || b < a) return null
  return (b - a) / 3_600_000
}

export function isLearningTest(row: RouteEvidence): boolean {
  return row.source === 'simulation' || row.recordOrigin === 'simulation' || row.recordOrigin === 'planned'
}

export function qualifiesForSpeedLearning(row: RouteEvidence): boolean {
  if ((row.channel || 'card') !== 'eft') return false
  if (supplierInvoiceOnFileOf(row) !== 'yes') return false
  if (isLearningTest(row)) return false
  if (row.recordOrigin === 'hand_edit') return false
  if (row.matchStatus === 'unmatched') return false
  if (row.kind === 'mzn_moved') return false
  const start = row.clocks?.bankInstructed?.source === 'bank_stated' ? row.clocks.bankInstructed.at : null
  const finish = row.clocks?.floatFree?.source === 'bank_stated' ? row.clocks.floatFree.at : null
  if (!start) return false
  if (row.clockStatus === 'waiting' || !finish) return Boolean(start)
  return Boolean(finish)
}

export function speedSampleFromEvidence(row: RouteEvidence, nowIso: string): SpeedSample | null {
  if (!qualifiesForSpeedLearning(row)) return null
  const pathId = pathIdOf(row)
  if (!pathId) return null
  const start = row.clocks?.bankInstructed?.at
  const finish = row.clocks?.floatFree?.source === 'bank_stated' ? row.clocks.floatFree.at : null
  if (finish) {
    const hours = hoursBetween(start, finish)
    if (hours == null) return null
    return { pathId, amountZar: row.settledZar ?? row.requestedZar, hours, censored: false }
  }
  const waited = hoursBetween(start, nowIso)
  if (waited == null) return null
  return { pathId, amountZar: row.requestedZar, hours: waited, censored: true }
}

export function learnRouteSpeeds(evidence: RouteEvidence[], nowIso: string): RouteSpeedBelief[] {
  const samples = evidence.map((row) => speedSampleFromEvidence(row, nowIso)).filter((row): row is SpeedSample => Boolean(row))
  const byPath = new Map<string, SpeedSample[]>()
  for (const sample of samples) {
    const list = byPath.get(sample.pathId) || []
    list.push(sample)
    byPath.set(sample.pathId, list)
  }
  return [...byPath.entries()].map(([pathId, rows]) => {
    const finished = rows.filter((row) => !row.censored)
    const waiting = rows.filter((row) => row.censored)
    const hours = [
      ...finished.map((row) => row.hours),
      ...waiting.map((row) => row.hours),
    ]
    const amounts = rows.map((row) => row.amountZar).filter((amount) => amount > 0)
    const meanHours = hours.length ? hours.reduce((sum, value) => sum + value, 0) / hours.length : WIDE_SPEED_PRIOR.meanHours
    const meanCapacityZar = amounts.length
      ? amounts.reduce((sum, value) => sum + value, 0) / amounts.length
      : WIDE_SPEED_PRIOR.meanCapacityZar
    const sdHours = hours.length > 1
      ? Math.sqrt(hours.reduce((sum, value) => sum + (value - meanHours) ** 2, 0) / (hours.length - 1))
      : WIDE_SPEED_PRIOR.sdHours
    const sdCapacityZar = amounts.length > 1
      ? Math.sqrt(amounts.reduce((sum, value) => sum + (value - meanCapacityZar) ** 2, 0) / (amounts.length - 1))
      : WIDE_SPEED_PRIOR.sdCapacityZar
    return {
      pathId,
      meanHours,
      sdHours: Math.max(sdHours, waiting.length ? WIDE_SPEED_PRIOR.sdHours / 2 : 1),
      meanCapacityZar,
      sdCapacityZar: Math.max(sdCapacityZar, WIDE_SPEED_PRIOR.sdCapacityZar / Math.max(1, amounts.length + 1)),
      sampleCount: finished.length,
      waitingCount: waiting.length,
    }
  })
}

export function priorForPath(pathId: string, learned: RouteSpeedBelief[]): RouteSpeedBelief {
  return learned.find((row) => row.pathId === pathId) || { pathId, ...WIDE_SPEED_PRIOR }
}

/** Delivery promise comes first. Speed is chosen only among routes that can still meet it. */
export function chooseWithinPromise(input: {
  promiseHours: number
  amountZar: number
  routes: RouteSpeedBelief[]
}): RouteSpeedBelief | null {
  const eligible = input.routes.filter(
    (route) => route.meanHours <= input.promiseHours && route.meanCapacityZar + route.sdCapacityZar >= input.amountZar
  )
  if (!eligible.length) return null
  return [...eligible].sort((a, b) => a.meanHours - b.meanHours || b.meanCapacityZar - a.meanCapacityZar)[0] || null
}
