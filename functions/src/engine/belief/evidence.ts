import { createHash } from 'crypto'
import { evidenceDay } from './capacityBelief'
import type { NewRouteEvidenceInput, RouteEvidence } from './types'
import { BELIEF_SCHEMA_VERSION } from './types'
import {
  FUNCTIONS_WRITER,
  defaultClockStatus,
  defaultClocks,
  defaultRecordOrigin,
  evidenceFingerprint,
} from '../../belief/paymentClocks'
import { classifySupplierInvoiceOnFile } from '../../belief/supplierInvoice'

function stable(value: unknown): string {
  if (value == null) return ''
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return String(value)
  }
  return JSON.stringify(value)
}

/** Deterministic observation ID from provenance keys (idempotent append). */
export function observationIdFor(input: NewRouteEvidenceInput): string {
  const parts = [
    input.source,
    input.provenance,
    input.kind,
    input.economicPaymentId || '',
    input.invoiceId || '',
    input.eventAt,
    String(input.requestedZar),
    input.cardId || '',
    input.posTerminalId || '',
    input.merchantPrincipalId || '',
    input.acquirerBankId || '',
    input.cardIssuerBankId || '',
    input.channel || 'card',
    input.eftCorridorId || '',
    input.linkedObservationId || '',
  ]
  return createHash('sha256').update(parts.map(stable).join('|')).digest('hex').slice(0, 32)
}

/** Card-issuing bank × acquirer bank pair — never merchant principal. */
export function pairId(cardIssuerBankId: string | null, acquirerBankId: string | null): string | null {
  if (!cardIssuerBankId || !acquirerBankId) return null
  return `${cardIssuerBankId}__${acquirerBankId}`
}

export function latencyMs(eventAt: string, settledAt: string | null): number | null {
  if (!settledAt) return null
  const a = Date.parse(eventAt)
  const b = Date.parse(settledAt)
  if (!Number.isFinite(a) || !Number.isFinite(b) || b < a) return null
  return b - a
}

export function buildRouteEvidence(
  input: NewRouteEvidenceInput,
  nowIso = new Date().toISOString()
): RouteEvidence {
  const ingestedAt = input.ingestedAt || nowIso
  const issuerAcquirerPairId =
    input.issuerAcquirerPairId !== undefined
      ? input.issuerAcquirerPairId
      : pairId(input.cardIssuerBankId, input.acquirerBankId)
  const trustClass =
    input.trustClass ||
    (input.provenance === 'operator_report'
      ? 'operator_observation'
      : input.provenance === 'simulation'
        ? 'simulation'
        : input.provenance === 'timeout_rule'
          ? 'rule_derived'
          : input.provenance === 'bank_mail'
            ? 'verified_bank'
            : 'verified_match')
  const channel = input.channel || 'card'
  const eftCorridorId = channel === 'eft' ? input.eftCorridorId ?? null : input.eftCorridorId ?? null
  const clocks =
    input.clocks ||
    defaultClocks({
      kind: input.kind,
      eventAt: input.eventAt,
      settledAt: input.settledAt,
      ingestedAt,
      provenance: input.provenance,
    })
  const recordOrigin = input.recordOrigin || defaultRecordOrigin(input.source)
  const row: RouteEvidence = {
    ...input,
    channel,
    eftCorridorId,
    issuerAcquirerPairId,
    trustClass,
    linkedObservationId: input.linkedObservationId ?? null,
    operatorUid: input.operatorUid ?? null,
    evidenceRef: input.evidenceRef ?? null,
    observationId: observationIdFor({ ...input, channel, eftCorridorId, issuerAcquirerPairId, trustClass }),
    schemaVersion: BELIEF_SCHEMA_VERSION,
    ingestedAt,
    latencyMs: latencyMs(input.eventAt, input.settledAt),
    clocks,
    clockStatus: input.clockStatus || defaultClockStatus(input.kind),
    trainEligible: input.trainEligible ?? (input.source !== 'simulation' && recordOrigin === 'system'),
    recordOrigin,
    writtenBy: FUNCTIONS_WRITER,
    chooser: input.chooser ?? null,
    supplierInvoiceOnFile: classifySupplierInvoiceOnFile(input),
  }
  row.evidenceFingerprint = evidenceFingerprint(row)
  return row
}

/** Canonical order for fold replay: event time (settledAt for terminal settles), ingestion, id. */
export function compareEvidence(a: RouteEvidence, b: RouteEvidence): number {
  const aKey =
    (a.kind === 'zar_available' || a.kind === 'settlement_credited') && a.settledAt
      ? a.settledAt
      : a.eventAt
  const bKey =
    (b.kind === 'zar_available' || b.kind === 'settlement_credited') && b.settledAt
      ? b.settledAt
      : b.eventAt
  const dayCmp = (evidenceDay(aKey) || aKey).localeCompare(evidenceDay(bKey) || bKey)
  if (dayCmp !== 0) return dayCmp
  const ea = aKey.localeCompare(bKey)
  if (ea !== 0) return ea
  const ia = (evidenceDay(a.ingestedAt) || a.ingestedAt).localeCompare(evidenceDay(b.ingestedAt) || b.ingestedAt)
  if (ia !== 0) return ia
  const ingested = a.ingestedAt.localeCompare(b.ingestedAt)
  if (ingested !== 0) return ingested
  return a.observationId.localeCompare(b.observationId)
}

export function sortEvidence(rows: RouteEvidence[]): RouteEvidence[] {
  return [...rows].sort(compareEvidence)
}

/** Append with idempotency: duplicate observationId is a no-op. */
export function appendEvidence(log: RouteEvidence[], row: RouteEvidence): RouteEvidence[] {
  if (log.some((existing) => existing.observationId === row.observationId)) return log
  return sortEvidence([...log, row])
}
