/**
 * Record-only payment clocks. These stamps do not choose routes or move money.
 */
import { createHash } from 'crypto'
import type {
  ClockStamp,
  ClockStatus,
  PaymentClocks,
  RecordOrigin,
  RouteChooser,
  RouteEvidence,
  RouteEvidenceKind,
} from '../engine/belief/types'

export const FUNCTIONS_WRITER = 'paga-functions'
export const CUSTOMER_TURNAWAYS_COLLECTION = 'customerTurnaways'

export function missingClock(): ClockStamp {
  return { at: null, source: 'missing' }
}

export function recordedClock(at: string | null | undefined): ClockStamp {
  return at ? { at, source: 'recorded_by_us' } : missingClock()
}

export function bankClock(at: string | null | undefined): ClockStamp {
  return at ? { at, source: 'bank_stated' } : missingClock()
}

export function inferredClock(at: string | null | undefined): ClockStamp {
  return at ? { at, source: 'inferred' } : missingClock()
}

export function emptyClocks(): PaymentClocks {
  return {
    accepted: missingClock(),
    floatCommitted: missingClock(),
    bankInstructed: missingClock(),
    customerPaid: missingClock(),
    bankEvidenceReceived: missingClock(),
    floatFree: missingClock(),
  }
}

export function looksLikeBankDate(value: string | null | undefined): boolean {
  if (!value) return false
  const raw = value.trim()
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(raw) ||
    /^\d{1,2} \w+ \d{4}$/.test(raw) ||
    /^\d{2}\/\d{2}\/\d{4}$/.test(raw) ||
    /^\d{2}\/\d{2}\/\d{2}/.test(raw)
  )
}

export function defaultClockStatus(kind: RouteEvidenceKind): ClockStatus {
  if (kind === 'declined' || kind === 'reversed') return 'declined'
  if (kind === 'zar_available' || kind === 'settlement_credited') return 'complete'
  return 'waiting'
}

export function defaultClocks(input: {
  kind: RouteEvidenceKind
  eventAt: string
  settledAt: string | null
  ingestedAt: string
  provenance: string
}): PaymentClocks {
  const clocks = emptyClocks()
  if (input.kind === 'authorised' || input.kind === 'captured') {
    clocks.accepted = recordedClock(input.eventAt)
    clocks.bankInstructed = inferredClock(input.eventAt)
    clocks.floatCommitted = inferredClock(input.eventAt)
    return clocks
  }
  if (input.kind === 'zar_available' || input.kind === 'settlement_credited') {
    clocks.bankEvidenceReceived = recordedClock(input.ingestedAt)
    const finish = input.settledAt || input.eventAt
    clocks.floatFree = looksLikeBankDate(finish) || input.provenance === 'bank_mail' ? bankClock(finish) : recordedClock(finish)
    return clocks
  }
  if (input.kind === 'declined') {
    clocks.accepted = recordedClock(input.eventAt)
    clocks.bankEvidenceReceived =
      input.provenance === 'bank_mail' ? recordedClock(input.ingestedAt) : missingClock()
    return clocks
  }
  clocks.accepted = recordedClock(input.eventAt)
  return clocks
}

export function deskPaymentId(input: {
  testRunId: string
  cycleNumber: number
  cardId: number | string
  machineId: number | string
  revision?: number
}): string {
  const rev = Math.max(1, Math.floor(Number(input.revision) || 1))
  return `${input.testRunId}-c${input.cycleNumber}-${input.cardId}-${input.machineId}-v${rev}`
}

export function evidenceFingerprint(row: {
  kind: string
  economicPaymentId: string | null
  requestedZar: number
  settledZar: number | null
  eventAt: string
  settledAt: string | null
  clocks?: PaymentClocks
}): string {
  return createHash('sha256')
    .update(
      JSON.stringify({
        kind: row.kind,
        economicPaymentId: row.economicPaymentId,
        requestedZar: row.requestedZar,
        settledZar: row.settledZar,
        eventAt: row.eventAt,
        settledAt: row.settledAt,
        clocks: row.clocks || null,
      })
    )
    .digest('hex')
    .slice(0, 24)
}

export function trainsModel(row: Pick<RouteEvidence, 'trainEligible' | 'recordOrigin' | 'source'>): boolean {
  if (row.trainEligible === false) return false
  if (row.recordOrigin === 'hand_edit' || row.recordOrigin === 'simulation' || row.recordOrigin === 'planned') {
    return false
  }
  if (row.source === 'simulation') return false
  return true
}

export function defaultRecordOrigin(source: string, planned = false): RecordOrigin {
  if (source === 'simulation') return 'simulation'
  if (planned) return 'planned'
  return 'system'
}

export function chooserRecord(input: { engineUsed: boolean; engineVersion: string; fallbackVersion: string }): RouteChooser {
  return input.engineUsed
    ? { kind: 'engine', version: input.engineVersion }
    : { kind: 'fallback', version: input.fallbackVersion }
}

/** Record writes must never change the payment result. */
export async function saveRecordFailOpen<T>(label: string, save: () => Promise<T>): Promise<T | null> {
  try {
    return await save()
  } catch (error) {
    console.warn(`[records] ${label} skipped`, error)
    return null
  }
}

export function payoutSkipAfterTurnaway(
  skipped: string,
  mode?: 'none'
): { converted: false; zarAmount: 0; skipped: string; mode?: 'none' } {
  return mode ? { converted: false, zarAmount: 0, skipped, mode } : { converted: false, zarAmount: 0, skipped }
}
