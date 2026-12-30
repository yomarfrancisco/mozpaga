/**
 * Shadow speed decisions. Saves what the new engine would have chosen.
 * Decides nothing live and sends nothing to a bank.
 */
import * as admin from 'firebase-admin'
import type { RouteEvidence } from '../belief/types'
import { SPEED_SHADOW_COLLECTION } from '../belief/collections'
import { supplierInvoiceOnFileOf } from '../../belief/supplierInvoice'
import {
  chooseWithinPromise,
  learnRouteSpeeds,
  priorForPath,
  qualifiesForSpeedLearning,
} from './learn'
import { loadAllRouteEvidence } from '../../belief/evidenceLoad'
import { DEADLINE_HOURS } from '../simulator/corridorSim'

export const SPEED_SHADOW_VERSION = 'speed-shadow-1'

export type SpeedShadowRecord = {
  observationId: string
  economicPaymentId: string | null
  pagaCode: string | null
  pathId: string | null
  predictedHours: number
  predictedPathId: string | null
  promiseHours: number
  happenedHours: number | null
  happenedStatus: string | null
  modelVersion: string
  ranLive: false
  sentToBank: false
  recordedAt: string
}

export async function recordSpeedShadow(row: RouteEvidence): Promise<void> {
  if (supplierInvoiceOnFileOf(row) !== 'yes') return
  if ((row.channel || 'card') !== 'eft') return
  if (!qualifiesForSpeedLearning(row) && row.clocks?.bankInstructed?.source !== 'bank_stated') return
  const pathId = row.eftCorridorId || row.issuerAcquirerPairId
  let learned = [priorForPath(pathId || 'unseen', [])]
  try {
    learned = learnRouteSpeeds(await loadAllRouteEvidence(), new Date().toISOString())
    if (pathId) learned = [priorForPath(pathId, learned), ...learned.filter((item) => item.pathId !== pathId)]
  } catch {
    learned = [priorForPath(pathId || 'unseen', [])]
  }
  const chosen = chooseWithinPromise({
    promiseHours: DEADLINE_HOURS,
    amountZar: row.requestedZar,
    routes: learned.length ? learned : [priorForPath(pathId || 'unseen', [])],
  })
  const start = row.clocks?.bankInstructed?.at
  const finish = row.clocks?.floatFree?.source === 'bank_stated' ? row.clocks.floatFree.at : null
  const happenedHours =
    start && finish && Number.isFinite(Date.parse(start)) && Number.isFinite(Date.parse(finish))
      ? (Date.parse(finish) - Date.parse(start)) / 3_600_000
      : null
  const record: SpeedShadowRecord = {
    observationId: row.observationId,
    economicPaymentId: row.economicPaymentId,
    pagaCode: row.pagaCode ?? null,
    pathId,
    predictedHours: chosen?.meanHours ?? priorForPath(pathId || 'unseen', []).meanHours,
    predictedPathId: chosen?.pathId ?? null,
    promiseHours: DEADLINE_HOURS,
    happenedHours,
    happenedStatus: row.clockStatus ?? null,
    modelVersion: SPEED_SHADOW_VERSION,
    ranLive: false,
    sentToBank: false,
    recordedAt: new Date().toISOString(),
  }
  await admin.firestore().collection(SPEED_SHADOW_COLLECTION).doc(row.observationId).create(record)
}
