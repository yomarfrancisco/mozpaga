/**
 * Speed learning. Learns only from joined bank-transfer start and finish
 * records whose client supplier invoice is on file.
 */
import type { RouteEvidence } from '../belief/types'
import { isSystemGeneratedInvoice, supplierInvoiceOnFileOf } from '../../belief/supplierInvoice'

export type SpeedSample = {
  pathId: string
  paymentId: string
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

export type JoinedPayment = {
  paymentId: string
  pathId: string | null
  start: RouteEvidence | null
  bankStart: RouteEvidence | null
  finish: RouteEvidence | null
  invoiceOnFile: 'yes' | 'no' | 'unknown'
}

export const WIDE_SPEED_PRIOR: Omit<RouteSpeedBelief, 'pathId'> = {
  meanHours: 12,
  sdHours: 6,
  meanCapacityZar: 50_000,
  sdCapacityZar: 50_000,
  sampleCount: 0,
  waitingCount: 0,
}

/** Proposed promise level: use a bank only if it is at least this likely to beat the time left. */
export const PROMISE_PROBABILITY = 0.8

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

function bankStartAt(payment: JoinedPayment): string | null {
  const row = payment.bankStart || payment.start
  if (row?.clocks?.bankInstructed?.source === 'bank_stated') return row.clocks.bankInstructed.at
  if (row?.clocks?.accepted?.source === 'bank_stated') return row.clocks.accepted.at
  return null
}

function normalCdf(z: number): number {
  return 0.5 * (1 + erf(z / Math.SQRT2))
}

function erf(x: number): number {
  const sign = x < 0 ? -1 : 1
  const a = Math.abs(x)
  const t = 1 / (1 + 0.3275911 * a)
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-a * a)
  return sign * y
}

export function isLearningTest(row: RouteEvidence): boolean {
  return row.source === 'simulation' || row.recordOrigin === 'simulation' || row.recordOrigin === 'planned'
}

export function joinPaymentRecords(
  evidence: RouteEvidence[],
  attachedInvoices: Record<string, 'yes' | 'no' | 'unknown'> = {}
): JoinedPayment[] {
  const byId = new Map<string, RouteEvidence[]>()
  for (const row of evidence) {
    const id = String(row.economicPaymentId || '').trim()
    if (!id) continue
    const list = byId.get(id) || []
    list.push(row)
    byId.set(id, list)
  }
  return [...byId.entries()].map(([paymentId, rows]) => {
    const start = rows.find((row) => row.kind === 'authorised' && (row.channel || 'card') === 'eft') || null
    const bankStart =
      rows.find(
        (row) =>
          (row.channel || 'card') === 'eft' &&
          (row.kind === 'mzn_moved' || row.provenance === 'operator_report') &&
          (row.clocks?.bankInstructed?.source === 'bank_stated' || row.clocks?.accepted?.source === 'bank_stated')
      ) ||
      (start?.clocks?.bankInstructed?.source === 'bank_stated' || start?.clocks?.accepted?.source === 'bank_stated'
        ? start
        : null)
    const finish = rows.find((row) => row.kind === 'zar_available' && (row.channel || 'card') === 'eft') || null
    const attached = attachedInvoices[paymentId]
    const generated = [start, finish, ...rows].some((row) => row && isSystemGeneratedInvoice(row))
    const invoiceOnFile =
      attached === 'yes'
        ? 'yes'
        : attached === 'no' || generated
          ? 'no'
          : [start, finish, ...rows]
                .filter((row): row is RouteEvidence => Boolean(row))
                .map((row) => supplierInvoiceOnFileOf(row))
                .includes('yes')
            ? 'yes'
            : [start, finish].some((row) => row && supplierInvoiceOnFileOf(row) === 'no')
              ? 'no'
              : 'unknown'
    return {
      paymentId,
      pathId: pathIdOf(start || bankStart || finish || rows[0]!),
      start,
      bankStart,
      finish,
      invoiceOnFile,
    }
  })
}

export function qualifiesJoinedPayment(payment: JoinedPayment): boolean {
  const row = payment.start || payment.bankStart || payment.finish
  if (!row) return false
  if ((row.channel || 'card') !== 'eft') return false
  if (payment.invoiceOnFile !== 'yes') return false
  if (isLearningTest(row) || (payment.finish && isLearningTest(payment.finish))) return false
  if (row.recordOrigin === 'hand_edit' || payment.finish?.recordOrigin === 'hand_edit') return false
  if (row.matchStatus === 'unmatched' || payment.finish?.matchStatus === 'unmatched') return false
  const startAt = bankStartAt(payment)
  if (!startAt) return false
  if (!payment.finish) return true
  return payment.finish.clocks?.floatFree?.source === 'bank_stated'
}

export function qualifiesForSpeedLearning(row: RouteEvidence): boolean {
  return qualifiesJoinedPayment({
    paymentId: row.economicPaymentId || row.observationId,
    pathId: pathIdOf(row),
    start: row.kind === 'authorised' ? row : null,
    bankStart: row.kind === 'mzn_moved' || row.kind === 'authorised' ? row : null,
    finish: row.kind === 'zar_available' ? row : null,
    invoiceOnFile: supplierInvoiceOnFileOf(row),
  })
}

export function speedSampleFromJoined(payment: JoinedPayment, nowIso: string): SpeedSample | null {
  const startRow = payment.start || payment.bankStart
  if (!qualifiesJoinedPayment(payment) || !payment.pathId || !startRow) return null
  const start = bankStartAt(payment)
  const finish = payment.finish?.clocks?.floatFree?.source === 'bank_stated' ? payment.finish.clocks.floatFree.at : null
  if (finish) {
    const hours = hoursBetween(start, finish)
    if (hours == null) return null
    return {
      pathId: payment.pathId,
      paymentId: payment.paymentId,
      amountZar: payment.finish?.settledZar ?? startRow.requestedZar,
      hours,
      censored: false,
    }
  }
  const waited = hoursBetween(start, nowIso)
  if (waited == null) return null
  return {
    pathId: payment.pathId,
    paymentId: payment.paymentId,
    amountZar: startRow.requestedZar,
    hours: waited,
    censored: true,
  }
}

export function speedSampleFromEvidence(row: RouteEvidence, nowIso: string): SpeedSample | null {
  return speedSampleFromJoined(
    {
      paymentId: row.economicPaymentId || row.observationId,
      pathId: pathIdOf(row),
      start: row.kind === 'zar_available' ? { ...row, kind: 'authorised' } : row,
      bankStart: row.kind === 'mzn_moved' || row.kind === 'authorised' ? row : null,
      finish: row.kind === 'zar_available' ? row : null,
      invoiceOnFile: supplierInvoiceOnFileOf(row),
    },
    nowIso
  )
}

export function learnRouteSpeeds(
  evidence: RouteEvidence[],
  nowIso: string,
  attachedInvoices: Record<string, 'yes' | 'no' | 'unknown'> = {}
): RouteSpeedBelief[] {
  const samples = joinPaymentRecords(evidence, attachedInvoices)
    .map((payment) => speedSampleFromJoined(payment, nowIso))
    .filter((row): row is SpeedSample => Boolean(row))
  const byPath = new Map<string, SpeedSample[]>()
  for (const sample of samples) {
    const list = byPath.get(sample.pathId) || []
    list.push(sample)
    byPath.set(sample.pathId, list)
  }
  return [...byPath.entries()].map(([pathId, rows]) => {
    const finished = rows.filter((row) => !row.censored)
    const waiting = rows.filter((row) => row.censored)
    const finishedHours = finished.map((row) => row.hours)
    const amounts = finished.map((row) => row.amountZar).filter((amount) => amount > 0)
    let meanHours = finishedHours.length
      ? finishedHours.reduce((sum, value) => sum + value, 0) / finishedHours.length
      : WIDE_SPEED_PRIOR.meanHours
    for (const wait of waiting) {
      if (wait.hours > meanHours) meanHours = wait.hours
    }
    const meanCapacityZar = amounts.length
      ? amounts.reduce((sum, value) => sum + value, 0) / amounts.length
      : WIDE_SPEED_PRIOR.meanCapacityZar
    const sdHours = finishedHours.length > 1
      ? Math.sqrt(finishedHours.reduce((sum, value) => sum + (value - meanHours) ** 2, 0) / (finishedHours.length - 1))
      : WIDE_SPEED_PRIOR.sdHours
    const sdCapacityZar = amounts.length > 1
      ? Math.sqrt(amounts.reduce((sum, value) => sum + (value - meanCapacityZar) ** 2, 0) / (amounts.length - 1))
      : WIDE_SPEED_PRIOR.sdCapacityZar
    return {
      pathId,
      meanHours,
      sdHours: Math.max(sdHours, waiting.length ? WIDE_SPEED_PRIOR.sdHours : 1),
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

export function onTimeProbability(route: RouteSpeedBelief, hoursLeft: number): number {
  const sd = Math.max(1, route.sdHours)
  return normalCdf((hoursLeft - route.meanHours) / sd)
}

export function chooseWithinPromise(input: {
  promiseHours: number
  amountZar: number
  routes: RouteSpeedBelief[]
  minProbability?: number
}): RouteSpeedBelief | null {
  const minProbability = input.minProbability ?? PROMISE_PROBABILITY
  const eligible = input.routes.filter(
    (route) =>
      onTimeProbability(route, input.promiseHours) >= minProbability &&
      route.meanCapacityZar + route.sdCapacityZar >= input.amountZar
  )
  if (!eligible.length) return null
  return [...eligible].sort((a, b) => a.meanHours - b.meanHours || b.meanCapacityZar - a.meanCapacityZar)[0] || null
}

export function learnSpeedsFromObservations(
  observations: Array<{ kind: string; pathId: string; amount: number; deliveryHours?: number; censoredHours?: number }>
): RouteSpeedBelief[] {
  const byPath = new Map<string, { finished: number[]; waiting: number[]; amounts: number[] }>()
  for (const row of observations) {
    const slot = byPath.get(row.pathId) || { finished: [], waiting: [], amounts: [] }
    if (row.kind === 'delivered' && row.deliveryHours != null) {
      slot.finished.push(row.deliveryHours)
      slot.amounts.push(row.amount)
    } else if (row.censoredHours != null) {
      slot.waiting.push(row.censoredHours)
    }
    byPath.set(row.pathId, slot)
  }
  return [...byPath.entries()].map(([pathId, slot]) => {
    let meanHours = slot.finished.length
      ? slot.finished.reduce((sum, value) => sum + value, 0) / slot.finished.length
      : WIDE_SPEED_PRIOR.meanHours
    for (const waited of slot.waiting) {
      if (waited > meanHours) meanHours = waited
    }
    const sdHours =
      slot.finished.length > 1
        ? Math.sqrt(slot.finished.reduce((sum, value) => sum + (value - meanHours) ** 2, 0) / (slot.finished.length - 1))
        : WIDE_SPEED_PRIOR.sdHours
    const meanCapacityZar = slot.amounts.length
      ? slot.amounts.reduce((sum, value) => sum + value, 0) / slot.amounts.length
      : WIDE_SPEED_PRIOR.meanCapacityZar
    return {
      pathId,
      meanHours,
      sdHours: Math.max(sdHours, slot.waiting.length ? WIDE_SPEED_PRIOR.sdHours : 1),
      meanCapacityZar,
      sdCapacityZar: WIDE_SPEED_PRIOR.sdCapacityZar / Math.max(1, slot.amounts.length + 1),
      sampleCount: slot.finished.length,
      waitingCount: slot.waiting.length,
    }
  })
}
