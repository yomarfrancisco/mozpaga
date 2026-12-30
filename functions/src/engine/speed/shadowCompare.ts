/**
 * Record a shadow comparison of speed policies beside a live residual choice.
 * This record never chooses the bank path and never sends a bank email.
 */
import * as admin from 'firebase-admin'
import { isAlreadySavedError } from '../../belief/paymentClocks'
import { loadAllRouteEvidence } from '../../belief/evidenceLoad'
import { loadCheckedSupplierInvoices } from '../../belief/attachSupplierInvoice'
import { CUSTOMER_PAYOUT_CLOCKS_COLLECTION } from '../../belief/paymentClocks'
import { joinPaymentRecords, learnRouteSpeeds, speedSampleFromJoined } from './learn'
import { learnHierarchicalSpeeds } from './hierarchicalSpeed'
import { compareSpeedPolicies } from './policyCompare'
import { joinPaymentClocks, type CustomerPayoutClock } from './clockJoin'
import { accountRailPathIdOf } from './residualPathMap'
import { DEADLINE_HOURS } from '../simulator/corridorSim'

export const SPEED_POLICY_SHADOW_COLLECTION = 'speedPolicyShadow'

export async function recordSpeedPolicyShadow(input: {
  paymentId: string
  clockMs: number
  amountZar: number
  livePathId: string
  startedAt?: string | null
}): Promise<void> {
  const evidence = await loadAllRouteEvidence()
  const invoices = await loadCheckedSupplierInvoices()
  const payments = joinPaymentRecords(evidence, invoices)
  const nowIso = new Date(input.clockMs).toISOString()
  const learned = learnRouteSpeeds(evidence, nowIso, invoices)
  const samples = payments
    .map((payment) => speedSampleFromJoined(payment, nowIso))
    .filter((row): row is NonNullable<typeof row> => Boolean(row))
    .map((sample) => ({ ...sample, pathId: accountRailPathIdOf(sample.pathId) || sample.pathId }))
  const hierarchical = learnHierarchicalSpeeds(samples)
  const started = input.startedAt ? Date.parse(input.startedAt) : input.clockMs
  const elapsed = Number.isFinite(started) ? Math.max(0, (input.clockMs - started) / 3_600_000) : 0
  const hoursLeft = Math.max(0, DEADLINE_HOURS - elapsed)
  const policies = compareSpeedPolicies({
    clockMs: input.clockMs,
    amountZar: input.amountZar,
    learned,
    hierarchical,
    hoursLeft,
  })
  let payouts: CustomerPayoutClock[] = []
  try {
    const snap = await admin.firestore().collection(CUSTOMER_PAYOUT_CLOCKS_COLLECTION).get()
    payouts = snap.docs.map((doc) => doc.data() as CustomerPayoutClock)
  } catch {
    payouts = []
  }
  const payment = payments.find((row) => row.paymentId === input.paymentId)
  const clocks = payment ? joinPaymentClocks(payment, payouts) : null
  const record = {
    paymentId: input.paymentId,
    livePathId: input.livePathId,
    liveAccountRailId: accountRailPathIdOf(input.livePathId),
    hoursLeft,
    policies,
    clocks,
    sentToBank: false,
    ranLiveChoice: false,
    recordedAt: nowIso,
  }
  try {
    await admin.firestore().collection(SPEED_POLICY_SHADOW_COLLECTION).doc(input.paymentId).create(record)
  } catch (error) {
    if (!isAlreadySavedError(error)) throw error
  }
}
