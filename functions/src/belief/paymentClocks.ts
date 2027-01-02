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
export const CUSTOMER_PAYOUT_WAITS_COLLECTION = 'customerPayoutWaits'
export const CUSTOMER_PAYOUT_CLOCKS_COLLECTION = 'customerPayoutClocks'
export const RECORD_SAVE_STATS_COLLECTION = 'recordSaveStats'
export const RECORD_SAVE_STATS_DOC = 'failures'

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
    /^\d{2}\/\d{2}\/\d{2}/.test(raw) ||
    /^\d{1,2}\s*[A-Za-z]{3}\s+\d{1,2}:\d{2}$/.test(raw) ||
    /^\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}(?:\s+\d{1,2}:\d{2})?/.test(raw)
  )
}

const MONTHS: Record<string, number> = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
  jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
}

/** Bank email times are stated in SAST. The stored ISO time is UTC. */
function sastBankTimeUtcMs(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
): number {
  return Date.UTC(year, month, day, hour - 2, minute, second)
}

/**
 * Turn a bank email time into ISO.
 * Yearless FNB times use the most recent occurrence that is not after the receipt time.
 */
export function parseBankStatedAt(value: string | null | undefined, receivedAt?: string | null): string | null {
  if (!value) return null
  const raw = value.trim()
  const iso = Date.parse(raw)
  if (Number.isFinite(iso) && /T|\d{4}-\d{2}-\d{2}/.test(raw)) return new Date(iso).toISOString()

  const received = receivedAt && Number.isFinite(Date.parse(receivedAt)) ? new Date(receivedAt) : new Date()
  const year = received.getUTCFullYear()

  const dmy = raw.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/)
  if (dmy) {
    const day = Number(dmy[1])
    const month = Number(dmy[2]) - 1
    const fullYear = dmy[3]!.length === 2 ? 2000 + Number(dmy[3]) : Number(dmy[3])
    const hour = Number(dmy[4] || 0)
    const minute = Number(dmy[5] || 0)
    const second = Number(dmy[6] || 0)
    return new Date(sastBankTimeUtcMs(fullYear, month, day, hour, minute, second)).toISOString()
  }

  const fnb = raw.match(/^(\d{1,2})\s*([A-Za-z]{3})\s+(\d{1,2}):(\d{2})$/)
  if (fnb) {
    const month = MONTHS[fnb[2]!.toLowerCase()]
    if (month == null) return null
    const day = Number(fnb[1])
    const hour = Number(fnb[3])
    const minute = Number(fnb[4])
    let statedMs = sastBankTimeUtcMs(year, month, day, hour, minute, 0)
    if (statedMs > received.getTime()) {
      statedMs = sastBankTimeUtcMs(year - 1, month, day, hour, minute, 0)
    }
    return new Date(statedMs).toISOString()
  }

  return Number.isFinite(iso) ? new Date(iso).toISOString() : null
}

export function defaultClockStatus(kind: RouteEvidenceKind): ClockStatus {
  if (kind === 'declined' || kind === 'reversed') return 'declined'
  if (kind === 'zar_available' || kind === 'settlement_credited') return 'complete'
  return 'waiting'
}

export function canonicalValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalValue)
  if (value && typeof value === 'object') {
    const input = value as Record<string, unknown>
    const out: Record<string, unknown> = {}
    for (const key of Object.keys(input).sort()) {
      out[key] = canonicalValue(input[key])
    }
    return out
  }
  return value ?? null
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
  cardIssuerBankId?: string | null
  acquirerBankId?: string | null
  eftCorridorId?: string | null
  channel?: string | null
  cardId?: string | null
  posTerminalId?: string | null
  issuerAcquirerPairId?: string | null
  attemptEligibility?: string | null
  causeClass?: string | null
  notes?: string[] | null
  amountMzn?: number | null
  pagaCode?: string | null
  invoiceNumber?: string | null
  matchStatus?: string | null
  deskPaymentId?: string | null
  promisedAt?: string | null
  supplierInvoiceOnFile?: string | null
}): string {
  return createHash('sha256')
    .update(
      JSON.stringify(
        canonicalValue({
          kind: row.kind,
          economicPaymentId: row.economicPaymentId,
          requestedZar: row.requestedZar,
          settledZar: row.settledZar,
          eventAt: row.eventAt,
          settledAt: row.settledAt,
          clocks: row.clocks || null,
          cardIssuerBankId: row.cardIssuerBankId ?? null,
          acquirerBankId: row.acquirerBankId ?? null,
          eftCorridorId: row.eftCorridorId ?? null,
          channel: row.channel ?? null,
          cardId: row.cardId ?? null,
          posTerminalId: row.posTerminalId ?? null,
          issuerAcquirerPairId: row.issuerAcquirerPairId ?? null,
          attemptEligibility: row.attemptEligibility ?? null,
          causeClass: row.causeClass ?? null,
          notes: row.notes ?? null,
          amountMzn: row.amountMzn ?? null,
          pagaCode: row.pagaCode ?? null,
          invoiceNumber: row.invoiceNumber ?? null,
          matchStatus: row.matchStatus ?? null,
          deskPaymentId: row.deskPaymentId ?? null,
          promisedAt: row.promisedAt ?? null,
          supplierInvoiceOnFile: row.supplierInvoiceOnFile ?? null,
        })
      )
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

let recordSaveFailureCount = 0

export function readRecordSaveFailureCount(): number {
  return recordSaveFailureCount
}

export function resetRecordSaveFailureCount(): void {
  recordSaveFailureCount = 0
}

export async function countRecordSaveFailure(label: string): Promise<void> {
  recordSaveFailureCount += 1
  try {
    const admin = await import('firebase-admin')
    if (!admin.apps.length) return
    await admin
      .firestore()
      .collection(RECORD_SAVE_STATS_COLLECTION)
      .doc(RECORD_SAVE_STATS_DOC)
      .set(
        {
          count: admin.firestore.FieldValue.increment(1),
          lastLabel: label,
          lastFailedAt: new Date().toISOString(),
        },
        { merge: true }
      )
  } catch {
    // Counting must never throw into the payment path.
  }
}

export function isAlreadySavedError(error: unknown): boolean {
  const code = (error as { code?: number | string } | null)?.code
  return code === 6 || code === 'already-exists' || code === 'ALREADY_EXISTS'
}

/** Record writes must never change the payment result. */
export async function saveRecordFailOpen<T>(label: string, save: () => Promise<T>): Promise<T | null> {
  try {
    return await save()
  } catch (error) {
    if (isAlreadySavedError(error)) return null
    console.warn(`[records] ${label} skipped`, error)
    await countRecordSaveFailure(label)
    return null
  }
}

export function payoutSkipAfterTurnaway(
  skipped: string,
  mode?: 'none'
): { converted: false; zarAmount: 0; skipped: string; mode?: 'none' } {
  return mode ? { converted: false, zarAmount: 0, skipped, mode } : { converted: false, zarAmount: 0, skipped }
}
