/**
 * Optional Firestore append for route evidence.
 * Simulation must use ROUTE_EVIDENCE_SIM_COLLECTION so production folds never see it.
 * Application code never updates or deletes an existing evidence document.
 * Ambiguous / unmatched evidence goes to quarantine — never the production fold.
 */
import * as admin from 'firebase-admin'
import type { RouteEvidence } from '../engine/belief/types'
import {
  FUNCTIONS_WRITER,
  defaultClockStatus,
  defaultClocks,
  defaultRecordOrigin,
  evidenceFingerprint,
  isAlreadySavedError,
  saveRecordFailOpen,
} from './paymentClocks'
import { evidencePayloadEquals } from '../engine/belief/appendOnly'
import { classifySupplierInvoiceOnFile } from './supplierInvoice'
import {
  DECISION_RECORDS_COLLECTION,
  ROUTE_EVIDENCE_COLLECTION,
  ROUTE_EVIDENCE_QUARANTINE_COLLECTION,
  ROUTE_EVIDENCE_SIM_COLLECTION,
} from '../engine/belief/collections'

export {
  DECISION_RECORDS_COLLECTION,
  ROUTE_BELIEFS_COLLECTION,
  ROUTE_EVIDENCE_COLLECTION,
  ROUTE_EVIDENCE_QUARANTINE_COLLECTION,
  ROUTE_EVIDENCE_SIM_COLLECTION,
} from '../engine/belief/collections'

function db() {
  return admin.firestore()
}

export type PersistEvidenceResult =
  | { wrote: true; status: 'written' }
  | { wrote: false; status: 'duplicate' }
  | { wrote: false; status: 'conflict'; reason: string }
  | { wrote: false; status: 'quarantined'; reason: string }
  | { wrote: false; status: 'skipped'; reason: string }

function isAmbiguous(row: RouteEvidence): string | null {
  if (!row.merchantPrincipalId && !row.economicPaymentId && !row.invoiceId) {
    return 'missing merchantPrincipalId and payment/invoice identity'
  }
  if (row.kind === 'zar_available' && (row.settledZar == null || row.settledZar <= 0)) {
    return 'zar_available without settledZar'
  }
  return null
}

/**
 * Append-only write. Duplicate webhook → original observation (wrote: false, duplicate).
 * Conflicting reuse of observationId → rejected (conflict). Never update/delete.
 */
function stampSystemRecord(row: RouteEvidence): RouteEvidence {
  const ingestedAt = row.ingestedAt || new Date().toISOString()
  const recordOrigin = row.recordOrigin || defaultRecordOrigin(row.source)
  const stamped: RouteEvidence = {
    ...row,
    ingestedAt,
    clocks:
      row.clocks ||
      defaultClocks({
        kind: row.kind,
        eventAt: row.eventAt,
        settledAt: row.settledAt,
        ingestedAt,
        provenance: row.provenance,
      }),
    clockStatus: row.clockStatus || defaultClockStatus(row.kind),
    recordOrigin,
    trainEligible: row.trainEligible ?? (row.source !== 'simulation' && recordOrigin === 'system'),
    writtenBy: FUNCTIONS_WRITER,
    supplierInvoiceOnFile: classifySupplierInvoiceOnFile(row),
  }
  stamped.evidenceFingerprint = evidenceFingerprint(stamped)
  return stamped
}

export async function persistRouteEvidence(input: RouteEvidence): Promise<PersistEvidenceResult> {
  const saved = await saveRecordFailOpen('routeEvidence', async () => {
    const row = stampSystemRecord(input)
    const ambiguous = isAmbiguous(row)
    if (ambiguous) {
      try {
        await db()
          .collection(ROUTE_EVIDENCE_QUARANTINE_COLLECTION)
          .doc(row.observationId)
          .create({ ...row, quarantineReason: ambiguous, quarantinedAt: new Date().toISOString() })
      } catch (error) {
        if (!isAlreadySavedError(error)) throw error
      }
      return { wrote: false, status: 'quarantined', reason: ambiguous } as PersistEvidenceResult
    }

    const collection =
      row.source === 'simulation' ? ROUTE_EVIDENCE_SIM_COLLECTION : ROUTE_EVIDENCE_COLLECTION
    const ref = db().collection(collection).doc(row.observationId)
    const existing = await ref.get()
    if (existing.exists) {
      const prev = existing.data() as RouteEvidence
      if (evidencePayloadEquals(prev, row)) {
        return { wrote: false, status: 'duplicate' } as PersistEvidenceResult
      }
      return {
        wrote: false,
        status: 'conflict',
        reason: 'observationId already used with a different payload',
      } as PersistEvidenceResult
    }
    try {
      await ref.create(row)
    } catch (error) {
      if (!isAlreadySavedError(error)) throw error
      const raced = await ref.get()
      const prev = raced.data() as RouteEvidence | undefined
      if (prev && evidencePayloadEquals(prev, row)) {
        return { wrote: false, status: 'duplicate' } as PersistEvidenceResult
      }
      return {
        wrote: false,
        status: 'conflict',
        reason: 'observationId already used with a different payload',
      } as PersistEvidenceResult
    }
    try {
      const { recordSpeedShadow } = await import('../engine/speed/shadow')
      await recordSpeedShadow(row)
    } catch (error) {
      console.warn('[speed] shadow skipped', error)
    }
    return { wrote: true, status: 'written' } as PersistEvidenceResult
  })
  return saved || { wrote: false, status: 'skipped', reason: 'save_failed' }
}

/** Decision records are create-once; never overwrite. Save failure must not block the cycle. */
export async function persistDecisionRecord(record: Record<string, unknown>): Promise<void> {
  const id = String(record.decisionId || '')
  if (!id) throw new Error('decisionId required')
  await saveRecordFailOpen('decisionRecord', async () => {
    await db().collection(DECISION_RECORDS_COLLECTION).doc(id).create(record)
  })
}
