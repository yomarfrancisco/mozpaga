/**
 * Production writers: bank / desk events → RouteEvidence + belief snapshots.
 * Updates route beliefs and the paper capacity belief from settlement outcomes.
 */
import * as admin from 'firebase-admin'
import type { SettlementInvoice } from '../settlement/invoice'
import {
  evidenceFromAuthorisation,
  evidenceFromBankDecline,
  evidenceFromEftBankTransfer,
  evidenceFromZarAvailable,
} from './emitters'
import { defaultEftCorridorId } from '../routing/channelSplit'
import { foldEvidence } from './fold'
import { persistRouteEvidence } from './persist'
import { ROUTE_BELIEFS_COLLECTION, ROUTE_EVIDENCE_COLLECTION } from '../engine/belief/collections'
import { routeIdentityFromBankDecline, routeIdentityFromDeskPair } from '../engine/belief/routeIdentity'
import { causeClassFromBankReason } from '../engine/belief/declineCause'
import type { CauseClass, RouteChooser, RouteEvidence } from '../engine/belief/types'
import { BELIEF_SCHEMA_VERSION } from '../engine/belief/types'
import { refreshCapacityBelief } from '../liquidity/liveBelief'
import { recentEvidenceByDay } from '../engine/belief/capacityBelief'
import {
  CUSTOMER_TURNAWAYS_COLLECTION,
  bankClock,
  deskPaymentId,
  inferredClock,
  missingClock,
  recordedClock,
  saveRecordFailOpen,
} from './paymentClocks'
import { INVOICE_COLLECTION } from '../settlement/invoice'

function db() {
  return admin.firestore()
}

async function refreshBeliefSnapshots(hintKeys?: string[]): Promise<void> {
  try {
    const snap = await db().collection(ROUTE_EVIDENCE_COLLECTION).limit(1000).get()
    const evidence = recentEvidenceByDay(
      snap.docs
        .map((doc) => doc.data() as RouteEvidence)
        .filter((row) => row.trainEligible !== false && row.recordOrigin !== 'hand_edit'),
      400
    )
    const asOf = new Date().toISOString()
    const beliefs = foldEvidence(evidence, asOf)
    const batch = db().batch()
    const write =
      hintKeys && hintKeys.length
        ? beliefs.filter((row) => hintKeys.some((k) => k && row.beliefKey.includes(k)))
        : beliefs
    for (const row of write.slice(0, 80)) {
      batch.set(
        db().collection(ROUTE_BELIEFS_COLLECTION).doc(row.beliefKey.replace(/[^\w.-]+/g, '_')),
        { ...row, updatedAt: asOf, schemaVersion: BELIEF_SCHEMA_VERSION },
        { merge: true }
      )
    }
    await batch.commit()
    await refreshCapacityBelief(evidence)
  } catch (error) {
    console.warn('[belief] snapshot refresh skipped', error)
  }
}

export async function recordZarAvailableFromInvoice(input: {
  invoice: SettlementInvoice
  amountZar: number
  settlementDocId: string
  at?: string
}): Promise<void> {
  const { invoice } = input
  if (invoice.deskCardId == null || invoice.machineId == null) return
  const identity = routeIdentityFromDeskPair({
    deskCardId: invoice.deskCardId,
    machineId: invoice.machineId,
    merchantPrincipalId: invoice.issuerId === 'imani' ? 'imani_beauty' : invoice.issuerId,
    invoiceId: invoice.id,
    economicPaymentId: invoice.economicPaymentId,
    testRunId: invoice.testRunId,
    cycleNumber: invoice.cycleNumber,
  })
  if (!identity) return
  const recordedAt = new Date().toISOString()
  const bankAt = input.at || null
  const eventAt = bankAt || recordedAt
  const row = evidenceFromZarAvailable({
    ...identity,
    requestedZar: invoice.totalZar,
    settledZar: input.amountZar,
    eventAt,
    settledAt: eventAt,
    evidenceRef: input.settlementDocId,
  })
  row.clocks = {
    accepted: missingClock(),
    floatCommitted: missingClock(),
    bankInstructed: missingClock(),
    customerPaid: missingClock(),
    bankEvidenceReceived: recordedClock(recordedAt),
    floatFree: bankAt ? bankClock(bankAt) : recordedClock(recordedAt),
  }
  row.clockStatus = 'complete'
  const result = await persistRouteEvidence(row)
  if (result.wrote) {
    await refreshBeliefSnapshots([
      identity.cardId || '',
      identity.acquirerBankId || '',
      identity.cardIssuerBankId || '',
    ])
  }
}

async function invoicePaymentId(input: {
  testRunId: string
  cycleNumber: number
  cardId: number
  machineId: number
}): Promise<{ economicPaymentId: string; invoiceId: string | null }> {
  const fallback = deskPaymentId(input)
  try {
    const snap = await db()
      .collection(INVOICE_COLLECTION)
      .where('testRunId', '==', input.testRunId)
      .where('cycleNumber', '==', input.cycleNumber)
      .limit(40)
      .get()
    const match = snap.docs
      .map((doc) => doc.data() as SettlementInvoice)
      .find(
        (invoice) =>
          invoice.kind === 'customer' &&
          invoice.deskCardId === input.cardId &&
          invoice.machineId === input.machineId &&
          invoice.economicPaymentId
      )
    if (match?.economicPaymentId) {
      return { economicPaymentId: match.economicPaymentId, invoiceId: match.id }
    }
  } catch (error) {
    console.warn('[belief] invoice payment id lookup skipped', error)
  }
  return { economicPaymentId: fallback, invoiceId: null }
}

export async function recordAuthorisationsFromAssignments(input: {
  assignments: Array<{ cardId: number; machineId: number; amount: number }>
  testRunId: string
  cycleNumber: number
  eventAt?: string
  chooser?: RouteChooser | null
  planned?: boolean
}): Promise<void> {
  const eventAt = input.eventAt || new Date().toISOString()
  const hintKeys: string[] = []
  for (const row of input.assignments) {
    const payment = await invoicePaymentId({
      testRunId: input.testRunId,
      cycleNumber: input.cycleNumber,
      cardId: row.cardId,
      machineId: row.machineId,
    })
    const identity = routeIdentityFromDeskPair({
      deskCardId: row.cardId,
      machineId: row.machineId,
      economicPaymentId: payment.economicPaymentId,
      invoiceId: payment.invoiceId,
      testRunId: input.testRunId,
      cycleNumber: input.cycleNumber,
    })
    if (!identity) continue
    const evidence = evidenceFromAuthorisation({
      ...identity,
      requestedZar: row.amount,
      eventAt,
      attemptEligibility: 'eligible_submitted',
    })
    evidence.clocks = {
      accepted: recordedClock(eventAt),
      floatCommitted: inferredClock(eventAt),
      bankInstructed: inferredClock(eventAt),
      customerPaid: missingClock(),
      bankEvidenceReceived: missingClock(),
      floatFree: missingClock(),
    }
    evidence.clockStatus = 'waiting'
    evidence.chooser = input.chooser ?? null
    if (input.planned) {
      evidence.recordOrigin = 'planned'
      evidence.trainEligible = false
    }
    const result = await persistRouteEvidence(evidence)
    if (result.wrote) {
      hintKeys.push(identity.cardId || '', identity.acquirerBankId || '')
    }
  }
  if (hintKeys.length) await refreshBeliefSnapshots(hintKeys)
}

export async function recordDeclineFromBankReceipt(input: {
  evidenceId: string
  amountZar: number
  cardLast4: string | null
  merchant: string | null
  bankLabel: string
  causeClass?: CauseClass
  declineReason?: string | null
  eventAt?: string
}): Promise<void> {
  const mapped = routeIdentityFromBankDecline({
    cardLast4: input.cardLast4,
    merchant: input.merchant,
    amountZar: input.amountZar,
    evidenceId: input.evidenceId,
  })
  if (!mapped) return
  const eventAt = input.eventAt || new Date().toISOString()
  const payload = evidenceFromBankDecline({
    ...mapped.identity,
    eventAt,
    requestedZar: input.amountZar,
    causeClass: input.causeClass || causeClassFromBankReason(input.declineReason),
    evidenceRef: input.evidenceId,
    notes: [
      `${input.bankLabel} decline receipt`,
      ...(input.declineReason ? [`Reason: ${input.declineReason}`] : []),
    ],
  })
  const result = await persistRouteEvidence(payload)
  if (result.wrote) {
    await refreshBeliefSnapshots([mapped.identity.cardId || '', mapped.identity.cardIssuerBankId || ''])
  }
}

/**
 * FNB MZ bank_transfer / funding credit → EFT corridor zar_available (never card×POS).
 * amountZar is the ZAR-equivalent of the transfer when known; else pass MZN/cost approx.
 */
export async function recordEftFromBankTransfer(input: {
  evidenceId: string
  amountZar: number
  destinationNib?: string | null
  bankReference?: string | null
  eventAt?: string
  bankStatedAt?: string | null
  economicPaymentId?: string | null
}): Promise<void> {
  if (!(input.amountZar > 0)) return
  const eventAt = input.eventAt || new Date().toISOString()
  const corridor = defaultEftCorridorId(
    'fnb_mozambique',
    input.destinationNib ? `nib_${input.destinationNib.slice(-6)}` : 'sa_corridor'
  )
  const recordedAt = new Date().toISOString()
  const row = evidenceFromEftBankTransfer({
    eftCorridorId: corridor,
    cardIssuerBankId: 'fnb_mozambique',
    economicPaymentId:
      input.economicPaymentId ||
      (input.bankReference ? `eft-${input.bankReference}` : `eft-${input.evidenceId}`),
    requestedZar: input.amountZar,
    settledZar: input.amountZar,
    eventAt,
    evidenceRef: input.evidenceId,
    notes: ['Funding/conversion EFT bank_transfer matched to corridor'],
  })
  row.clocks = {
    accepted: missingClock(),
    floatCommitted: missingClock(),
    bankInstructed: missingClock(),
    customerPaid: missingClock(),
    bankEvidenceReceived: recordedClock(recordedAt),
    floatFree: input.bankStatedAt ? bankClock(input.bankStatedAt) : recordedClock(eventAt),
  }
  row.clockStatus = 'complete'
  const result = await persistRouteEvidence(row)
  if (result.wrote) {
    await refreshBeliefSnapshots([`eft:${corridor}`, 'fnb_mozambique'])
  }
}

export async function recordCustomerTurnaway(input: {
  userId: string
  creditKey: string
  amount: number
  currency: 'MZN' | 'ZAR'
  reason: string
  atMs?: number
}): Promise<void> {
  if (!(input.amount > 0) || !input.reason) return
  const atMs = input.atMs ?? Date.now()
  const id = `${input.userId}_${input.creditKey}_${input.reason}`.replace(/[^\w.-]+/g, '_').slice(0, 700)
  await saveRecordFailOpen('customerTurnaway', async () => {
    await db()
      .collection(CUSTOMER_TURNAWAYS_COLLECTION)
      .doc(id)
      .create({
        userId: input.userId,
        creditKey: input.creditKey,
        amount: input.amount,
        currency: input.currency,
        reason: input.reason,
        recordedAtMs: atMs,
        recordedAt: new Date(atMs).toISOString(),
        clockStatus: 'turned_away',
        trainEligible: false,
        recordOrigin: 'system',
        writtenBy: 'paga-functions',
      })
  })
}

export async function recordTurnawayThenSkip(
  input: {
    userId: string
    creditKey: string
    amount: number
    currency: 'MZN' | 'ZAR'
    reason: string
    skipped: string
    atMs?: number
    mode?: 'none'
  },
  save: typeof recordCustomerTurnaway = recordCustomerTurnaway
): Promise<{ converted: false; zarAmount: 0; skipped: string; mode?: 'none' }> {
  await saveRecordFailOpen('customerTurnaway', () =>
    save({
      userId: input.userId,
      creditKey: input.creditKey,
      amount: input.amount,
      currency: input.currency,
      reason: input.reason,
      atMs: input.atMs,
    })
  )
  return input.mode
    ? { converted: false, zarAmount: 0, skipped: input.skipped, mode: input.mode }
    : { converted: false, zarAmount: 0, skipped: input.skipped }
}
