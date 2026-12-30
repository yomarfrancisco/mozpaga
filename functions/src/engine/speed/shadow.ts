/**
 * Speed predictions. Saves what the speed engine chose or would have chosen.
 * A prediction is written before the result and is never changed.
 * Card routing stays on the live controller.
 */
import * as admin from 'firebase-admin'
import type { RouteEvidence } from '../belief/types'
import { CLIENT_SUPPLIER_INVOICE_COLLECTION, SPEED_SHADOW_COLLECTION, SPEED_SHADOW_OUTCOME_COLLECTION } from '../belief/collections'
import {
  chooseWithinPromise,
  joinPaymentRecords,
  learnRouteSpeeds,
  priorForPath,
  qualifiesJoinedPayment,
} from './learn'
import { loadAllRouteEvidence } from '../../belief/evidenceLoad'
import { DEADLINE_HOURS } from '../simulator/corridorSim'
import { isAlreadySavedError } from '../../belief/paymentClocks'

export const SPEED_SHADOW_VERSION = 'speed-shadow-1'

export type SpeedShadowRecord = {
  observationId: string
  economicPaymentId: string | null
  pagaCode: string | null
  pathId: string | null
  predictedHours: number
  predictedPathId: string | null
  promiseHours: number
  promiseProbability: number
  modelVersion: string
  ranLive: boolean
  sentToBank: false
  recordedAt: string
}

export type SpeedShadowOutcome = {
  economicPaymentId: string
  observationId: string
  happenedHours: number | null
  happenedStatus: string | null
  recordedAt: string
}

async function attachedInvoices(): Promise<Record<string, 'yes' | 'no' | 'unknown'>> {
  const snap = await admin.firestore().collection(CLIENT_SUPPLIER_INVOICE_COLLECTION).get()
  const out: Record<string, 'yes' | 'no' | 'unknown'> = {}
  for (const doc of snap.docs) {
    const data = doc.data() as { onFile?: 'yes' | 'no' | 'unknown'; generatedBySystem?: boolean }
    out[doc.id] = data.generatedBySystem ? 'no' : data.onFile || 'unknown'
  }
  return out
}

export async function recordSpeedShadow(row: RouteEvidence): Promise<void> {
  if ((row.channel || 'card') !== 'eft') return
  const paymentId = String(row.economicPaymentId || '').trim()
  if (!paymentId) return
  let evidence: RouteEvidence[] = [row]
  let invoices: Record<string, 'yes' | 'no' | 'unknown'> = {}
  try {
    evidence = await loadAllRouteEvidence()
    invoices = await attachedInvoices()
  } catch {
    evidence = [row]
  }
  const payment = joinPaymentRecords(evidence, invoices).find((item) => item.paymentId === paymentId)
  if (!payment || !qualifiesJoinedPayment(payment)) return
  const pathId = payment.pathId
  const predictionRef = admin.firestore().collection(SPEED_SHADOW_COLLECTION).doc(paymentId)

  if (!payment.finish) {
    let learned = [priorForPath(pathId || 'unseen', [])]
    try {
      learned = learnRouteSpeeds(evidence, new Date().toISOString(), invoices)
      if (pathId) learned = [priorForPath(pathId, learned), ...learned.filter((item) => item.pathId !== pathId)]
    } catch {
      learned = [priorForPath(pathId || 'unseen', [])]
    }
    const chosen = chooseWithinPromise({
      promiseHours: DEADLINE_HOURS,
      amountZar: row.requestedZar,
      routes: learned.length ? learned : [priorForPath(pathId || 'unseen', [])],
    })
    const record: SpeedShadowRecord = {
      observationId: row.observationId,
      economicPaymentId: paymentId,
      pagaCode: row.pagaCode ?? null,
      pathId,
      predictedHours: chosen?.meanHours ?? priorForPath(pathId || 'unseen', []).meanHours,
      predictedPathId: chosen?.pathId ?? null,
      promiseHours: DEADLINE_HOURS,
      promiseProbability: 0.8,
      modelVersion: SPEED_SHADOW_VERSION,
      ranLive: true,
      sentToBank: false,
      recordedAt: new Date().toISOString(),
    }
    try {
      await predictionRef.create(record)
    } catch (error) {
      if (!isAlreadySavedError(error)) throw error
    }
    return
  }

  const existing = await predictionRef.get()
  if (!existing.exists) return
  const start =
    payment.bankStart?.clocks?.bankInstructed?.source === 'bank_stated'
      ? payment.bankStart.clocks.bankInstructed.at
      : payment.start?.clocks?.bankInstructed?.at
  const finish = payment.finish.clocks?.floatFree?.source === 'bank_stated' ? payment.finish.clocks.floatFree.at : null
  const happenedHours =
    start && finish && Number.isFinite(Date.parse(start)) && Number.isFinite(Date.parse(finish))
      ? (Date.parse(finish) - Date.parse(start)) / 3_600_000
      : null
  const outcome: SpeedShadowOutcome = {
    economicPaymentId: paymentId,
    observationId: payment.finish.observationId,
    happenedHours,
    happenedStatus: payment.finish.clockStatus ?? null,
    recordedAt: new Date().toISOString(),
  }
  try {
    await admin.firestore().collection(SPEED_SHADOW_OUTCOME_COLLECTION).doc(paymentId).create(outcome)
  } catch (error) {
    if (!isAlreadySavedError(error)) throw error
  }
}
