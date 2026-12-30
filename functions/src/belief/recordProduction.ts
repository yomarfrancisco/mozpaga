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
  evidenceFromEftInstructed,
  evidenceFromEftMznMoved,
  evidenceFromZarAvailable,
} from './emitters'
import { defaultEftCorridorId } from '../routing/channelSplit'
import { foldEvidence } from './fold'
import { persistRouteEvidence } from './persist'
import { ROUTE_BELIEFS_COLLECTION } from '../engine/belief/collections'
import { routeIdentityFromBankDecline, routeIdentityFromDeskPair } from '../engine/belief/routeIdentity'
import { causeClassFromBankReason } from '../engine/belief/declineCause'
import type { CauseClass, RouteChooser, RouteEvidence } from '../engine/belief/types'
import { BELIEF_SCHEMA_VERSION } from '../engine/belief/types'
import { refreshCapacityBelief } from '../liquidity/liveBelief'
import {
  CUSTOMER_PAYOUT_CLOCKS_COLLECTION,
  CUSTOMER_PAYOUT_WAITS_COLLECTION,
  CUSTOMER_TURNAWAYS_COLLECTION,
  bankClock,
  deskPaymentId,
  inferredClock,
  missingClock,
  parseBankStatedAt,
  recordedClock,
  saveRecordFailOpen,
} from './paymentClocks'
import { INVOICE_COLLECTION } from '../settlement/invoice'
import {
  loadAllRouteEvidence,
  loadRouteEvidenceByInvoiceNumber,
  loadRouteEvidenceByPagaCode,
  loadRouteEvidenceByPaymentId,
} from './evidenceLoad'
import {
  allocatePagaTransferCode,
  lookupPagaTransferCode,
  pagaCodeFromText,
} from './pagaTransferCode'

function db() {
  return admin.firestore()
}

async function refreshBeliefSnapshots(hintKeys?: string[]): Promise<void> {
  try {
    const evidence = (await loadAllRouteEvidence()).filter(
      (row) =>
        row.trainEligible !== false &&
        row.recordOrigin !== 'hand_edit' &&
        row.recordOrigin !== 'planned' &&
        row.recordOrigin !== 'simulation' &&
        row.matchStatus !== 'unmatched' &&
        row.kind !== 'mzn_moved'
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

function uniquePaymentIds(rows: RouteEvidence[]): string[] {
  return [...new Set(rows.map((row) => row.economicPaymentId).filter((id): id is string => Boolean(id)))]
}

export function invoiceNumberFromText(value: string | null | undefined): string | null {
  const match = String(value || '')
    .toUpperCase()
    .match(/\b[A-Z]{2,4}-EFT-\d{8}-\d{6}\b/)
  return match ? match[0] : null
}

async function matchedStart(economicPaymentId: string): Promise<RouteEvidence | null> {
  const rows = await loadRouteEvidenceByPaymentId(economicPaymentId)
  return (
    rows.find((row) => (row.channel || 'card') === 'eft' && row.kind === 'authorised' && row.economicPaymentId) || null
  )
}

async function matchOpenEftPayment(input: {
  bankReference?: string | null
  economicPaymentId?: string | null
  description?: string | null
}): Promise<{ economicPaymentId: string; requestedZar: number; matched: boolean; pagaCode: string | null }> {
  try {
    const code =
      pagaCodeFromText(input.bankReference) ||
      pagaCodeFromText(input.description) ||
      pagaCodeFromText(input.economicPaymentId)
    if (code) {
      const mapped = await lookupPagaTransferCode(code)
      if (mapped) {
        const rows = await loadRouteEvidenceByPaymentId(mapped.economicPaymentId)
        const start = rows.find((row) => (row.channel || 'card') === 'eft' && row.kind === 'authorised' && row.economicPaymentId)
        return {
          economicPaymentId: mapped.economicPaymentId,
          requestedZar: start?.requestedZar || 0,
          matched: true,
          pagaCode: start?.pagaCode || code,
        }
      }
      const rows = await loadRouteEvidenceByPagaCode(code)
      const start = rows.find((row) => (row.channel || 'card') === 'eft' && row.kind === 'authorised' && row.economicPaymentId)
      if (start?.economicPaymentId) {
        return {
          economicPaymentId: start.economicPaymentId,
          requestedZar: start.requestedZar,
          matched: true,
          pagaCode: start.pagaCode || code,
        }
      }
    }
    const invoiceNumber =
      invoiceNumberFromText(input.bankReference) ||
      invoiceNumberFromText(input.description) ||
      invoiceNumberFromText(input.economicPaymentId)
    const invoiceMatch = await matchDeskPaymentId({
      paymentReference: invoiceNumber || input.bankReference || input.economicPaymentId || input.description,
    })
    const wanted = [
      input.economicPaymentId,
      input.bankReference,
      input.bankReference ? `eft-${input.bankReference}` : null,
      invoiceNumber,
      invoiceMatch.matchStatus === 'matched' ? invoiceMatch.deskPaymentId : null,
    ]
      .map((value) => String(value || '').trim())
      .filter(Boolean)
    for (const id of wanted) {
      const rows = await loadRouteEvidenceByPaymentId(id)
      const starts = rows.filter(
        (row) => (row.channel || 'card') === 'eft' && row.kind === 'authorised' && row.economicPaymentId
      )
      const ids = uniquePaymentIds(starts)
      if (ids.length === 1) {
        const start = starts.find((row) => row.economicPaymentId === ids[0])
        return {
          economicPaymentId: ids[0]!,
          requestedZar: start?.requestedZar || 0,
          matched: true,
          pagaCode: start?.pagaCode || null,
        }
      }
    }
    if (invoiceNumber) {
      const rows = await loadRouteEvidenceByInvoiceNumber(invoiceNumber)
      const starts = rows.filter(
        (row) => (row.channel || 'card') === 'eft' && row.kind === 'authorised' && row.economicPaymentId
      )
      const ids = uniquePaymentIds(starts)
      if (ids.length === 1) {
        const start = starts.find((row) => row.economicPaymentId === ids[0])
        return {
          economicPaymentId: ids[0]!,
          requestedZar: start?.requestedZar || 0,
          matched: true,
          pagaCode: start?.pagaCode || null,
        }
      }
    }
    if (invoiceMatch.matchStatus === 'matched' && invoiceMatch.deskPaymentId) {
      const start = await matchedStart(invoiceMatch.deskPaymentId)
      return {
        economicPaymentId: invoiceMatch.deskPaymentId,
        requestedZar: start?.requestedZar || 0,
        matched: true,
        pagaCode: start?.pagaCode || null,
      }
    }
  } catch (error) {
    console.warn('[belief] EFT payment match skipped', error)
  }
  const fallback = input.economicPaymentId || (input.bankReference ? `eft-${input.bankReference}` : null)
  return { economicPaymentId: fallback || 'eft-unmatched', requestedZar: 0, matched: false, pagaCode: null }
}

async function matchDeskPaymentId(input: {
  deskPaymentId?: string | null
  paymentReference?: string | null
}): Promise<{ deskPaymentId: string | null; matchStatus: 'matched' | 'unmatched' }> {
  const wanted = [input.deskPaymentId, input.paymentReference]
    .map((value) => String(value || '').trim())
    .filter(Boolean)
  if (!wanted.length) return { deskPaymentId: null, matchStatus: 'unmatched' }
  try {
    for (const id of wanted) {
      const code = pagaCodeFromText(id)
      if (code) {
        const mapped = await lookupPagaTransferCode(code)
        if (mapped) return { deskPaymentId: mapped.economicPaymentId, matchStatus: 'matched' }
      }
      const rows = await loadRouteEvidenceByPaymentId(id)
      const ids = uniquePaymentIds(rows)
      if (ids.length === 1) return { deskPaymentId: ids[0]!, matchStatus: 'matched' }
      const invoices = await db().collection(INVOICE_COLLECTION).where('economicPaymentId', '==', id).limit(2).get()
      if (invoices.size === 1) return { deskPaymentId: id, matchStatus: 'matched' }
      const byNumber = await db().collection(INVOICE_COLLECTION).where('invoiceNumber', '==', id).limit(2).get()
      if (byNumber.size === 1) {
        const economicPaymentId = String(byNumber.docs[0]!.data()?.economicPaymentId || '').trim()
        if (economicPaymentId) return { deskPaymentId: economicPaymentId, matchStatus: 'matched' }
      }
      const invoiceKey = invoiceNumberFromText(id) || id.toUpperCase()
      const evidence = await loadRouteEvidenceByInvoiceNumber(invoiceKey)
      const evidenceIds = uniquePaymentIds(evidence)
      if (evidenceIds.length === 1) return { deskPaymentId: evidenceIds[0]!, matchStatus: 'matched' }
      const outbound = await db().collection('opsBankEftEmails').where('invoiceNumber', '==', invoiceKey).limit(2).get()
      if (outbound.size === 1) return { deskPaymentId: outbound.docs[0]!.id, matchStatus: 'matched' }
    }
  } catch (error) {
    console.warn('[belief] desk payment match skipped', error)
  }
  return { deskPaymentId: input.deskPaymentId || null, matchStatus: 'unmatched' }
}

export async function recordEftInstructed(input: {
  eftCorridorId: string
  economicPaymentId: string
  requestedZar: number
  eventAt: string
  testRunId?: string | null
  cycleNumber?: number | null
  invoiceNumber?: string | null
}): Promise<string | null> {
  if (!input.economicPaymentId || !(input.requestedZar > 0)) return null
  let pagaCode: string | null = null
  try {
    const existing = await loadRouteEvidenceByPaymentId(input.economicPaymentId)
    pagaCode = existing.find((row) => row.pagaCode)?.pagaCode || null
    if (!pagaCode) {
      pagaCode = await allocatePagaTransferCode({
        economicPaymentId: input.economicPaymentId,
        kind: 'eft',
      })
    }
  } catch (error) {
    console.warn('[belief] PAGA transfer code skipped', error)
  }
  const row = evidenceFromEftInstructed({
    eftCorridorId: input.eftCorridorId,
    cardIssuerBankId: 'fnb_mozambique',
    economicPaymentId: input.economicPaymentId,
    testRunId: input.testRunId,
    cycleNumber: input.cycleNumber,
    requestedZar: input.requestedZar,
    eventAt: input.eventAt,
  })
  row.pagaCode = pagaCode
  row.invoiceNumber = input.invoiceNumber ? String(input.invoiceNumber).trim().toUpperCase() : null
  await persistRouteEvidence(row)
  return pagaCode
}

/**
 * FNB MZ transfer mail proves meticais moved. It does not prove rand arrived.
 */
export async function recordEftFromBankTransfer(input: {
  evidenceId: string
  amountMzn: number
  destinationNib?: string | null
  bankReference?: string | null
  description?: string | null
  eventAt?: string
  bankStatedAt?: string | null
  economicPaymentId?: string | null
}): Promise<void> {
  if (!(input.amountMzn > 0)) return
  const recordedAt = new Date().toISOString()
  const bankAt = parseBankStatedAt(input.bankStatedAt, recordedAt)
  const eventAt = bankAt || input.eventAt || recordedAt
  const corridor = defaultEftCorridorId(
    'fnb_mozambique',
    input.destinationNib ? `nib_${input.destinationNib.slice(-6)}` : 'sa_corridor'
  )
  const match = await matchOpenEftPayment({
    bankReference: input.bankReference,
    economicPaymentId: input.economicPaymentId,
    description: input.description,
  })
  const start = match.matched ? await matchedStart(match.economicPaymentId) : null
  const row = evidenceFromEftMznMoved({
    eftCorridorId: start?.eftCorridorId || corridor,
    cardIssuerBankId: 'fnb_mozambique',
    economicPaymentId: match.economicPaymentId,
    amountMzn: input.amountMzn,
    eventAt,
    evidenceRef: input.evidenceId,
    matchStatus: match.matched ? 'matched' : 'unmatched',
  })
  row.pagaCode = match.pagaCode || start?.pagaCode || null
  row.invoiceNumber = start?.invoiceNumber || invoiceNumberFromText(input.bankReference) || invoiceNumberFromText(input.description)
  row.clocks = {
    accepted: missingClock(),
    floatCommitted: missingClock(),
    bankInstructed: bankAt ? bankClock(bankAt) : recordedClock(eventAt),
    customerPaid: missingClock(),
    bankEvidenceReceived: recordedClock(recordedAt),
    floatFree: missingClock(),
  }
  row.clockStatus = 'waiting'
  row.trainEligible = match.matched
  row.matchStatus = match.matched ? 'matched' : 'unmatched'
  if (!match.matched) row.trainEligible = false
  await persistRouteEvidence(row)
}

/** Rand available only when a bank record states the rand amount that arrived. */
export async function recordEftZarAvailable(input: {
  evidenceId: string
  amountZar: number
  economicPaymentId?: string | null
  bankReference?: string | null
  description?: string | null
  destinationNib?: string | null
  eventAt?: string
  bankStatedAt?: string | null
}): Promise<void> {
  if (!(input.amountZar > 0)) return
  const match = await matchOpenEftPayment({
    economicPaymentId: input.economicPaymentId,
    bankReference: input.bankReference,
    description: input.description,
  })
  const economicPaymentId = match.economicPaymentId
  const recordedAt = new Date().toISOString()
  const bankAt = parseBankStatedAt(input.bankStatedAt, recordedAt)
  const eventAt = bankAt || input.eventAt || recordedAt
  const start = match.matched ? await matchedStart(economicPaymentId) : null
  const corridor = defaultEftCorridorId(
    'fnb_mozambique',
    input.destinationNib ? `nib_${input.destinationNib.slice(-6)}` : 'sa_corridor'
  )
  const row = evidenceFromEftBankTransfer({
    eftCorridorId: start?.eftCorridorId || corridor,
    cardIssuerBankId: 'fnb_mozambique',
    economicPaymentId,
    requestedZar: input.amountZar,
    settledZar: input.amountZar,
    eventAt,
    evidenceRef: input.evidenceId,
    notes: ['Rand arrived on the EFT corridor'],
  })
  row.clocks = {
    accepted: missingClock(),
    floatCommitted: missingClock(),
    bankInstructed: missingClock(),
    customerPaid: missingClock(),
    bankEvidenceReceived: recordedClock(recordedAt),
    floatFree: bankAt ? bankClock(bankAt) : recordedClock(eventAt),
  }
  row.clockStatus = match.matched ? 'complete' : 'waiting'
  row.pagaCode = match.pagaCode || start?.pagaCode || null
  row.invoiceNumber = start?.invoiceNumber || invoiceNumberFromText(input.bankReference) || invoiceNumberFromText(input.description)
  row.matchStatus = match.matched ? 'matched' : 'unmatched'
  row.trainEligible = match.matched
  if (!match.matched) row.trainEligible = false
  const result = await persistRouteEvidence(row)
  if (result.wrote && match.matched) {
    await refreshBeliefSnapshots([`eft:${start?.eftCorridorId || corridor}`, 'fnb_mozambique'])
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

export async function recordPayoutSlotWait(input: {
  userId: string
  creditKey: string
  amount: number
  currency: 'MZN' | 'ZAR'
  atMs?: number
  promisedAtMs?: number | null
}): Promise<void> {
  if (!(input.amount > 0)) return
  const atMs = input.atMs ?? Date.now()
  const id = `${input.userId}_${input.creditKey}_waiting_for_slot`.replace(/[^\w.-]+/g, '_').slice(0, 700)
  await saveRecordFailOpen('customerPayoutWait', async () => {
    await db()
      .collection(CUSTOMER_PAYOUT_WAITS_COLLECTION)
      .doc(id)
      .create({
        userId: input.userId,
        creditKey: input.creditKey,
        amount: input.amount,
        currency: input.currency,
        reason: 'waiting_for_slot',
        recordedAtMs: atMs,
        recordedAt: new Date(atMs).toISOString(),
        promisedAt: input.promisedAtMs ? new Date(input.promisedAtMs).toISOString() : null,
        clockStatus: 'waiting_for_slot',
        trainEligible: false,
        recordOrigin: 'system',
        writtenBy: 'paga-functions',
      })
  })
}

export async function recordCustomerPaidFromPayout(input: {
  userId: string
  eventId: string
  amountZar: number
  paidAtMs: number
  bankStatedAtMs?: number | null
  paymentReference?: string | null
  deskPaymentId?: string | null
  promisedAtMs?: number | null
}): Promise<void> {
  if (!(input.amountZar > 0) || !input.eventId) return
  const paidAt = input.bankStatedAtMs
    ? { at: new Date(input.bankStatedAtMs).toISOString(), source: 'bank_stated' as const }
    : { at: new Date(input.paidAtMs).toISOString(), source: 'recorded_by_us' as const }
  const deskMatch = await matchDeskPaymentId({
    deskPaymentId: input.deskPaymentId,
    paymentReference: input.paymentReference,
  })
  const deskPaymentId = deskMatch.deskPaymentId
  const matchStatus = deskMatch.matchStatus
  let promisedAtMs = input.promisedAtMs ?? null
  let acceptedAtMs: number | null = null
  try {
    const journeys = await db().collection('payoutJourneys').where('userId', '==', input.userId).get()
    for (const doc of journeys.docs) {
      const data = doc.data() || {}
      const slots = Array.isArray(data.slots) ? data.slots : []
      const paid = slots.find(
        (slot: { payments?: Array<{ eventId?: string }>; originalPlannedAtMs?: number; plannedAtMs?: number }) =>
          Array.isArray(slot.payments) && slot.payments.some((payment) => payment.eventId === input.eventId)
      )
      if (paid || (input.paymentReference && data.paymentReference === input.paymentReference)) {
        if (promisedAtMs == null && paid) {
          promisedAtMs = Number(paid.originalPlannedAtMs || paid.plannedAtMs || 0) || null
        }
        acceptedAtMs = Number(data.acceptedAtMs || 0) || acceptedAtMs
        if (paid) break
      }
    }
  } catch (error) {
    console.warn('[belief] journey time lookup skipped', error)
  }
  await saveRecordFailOpen('customerPayoutClock', async () => {
    await db()
      .collection(CUSTOMER_PAYOUT_CLOCKS_COLLECTION)
      .doc(input.eventId.replace(/[^\w.-]+/g, '_').slice(0, 700))
      .create({
        userId: input.userId,
        eventId: input.eventId,
        amountZar: input.amountZar,
        paymentReference: input.paymentReference || null,
        deskPaymentId,
        matchStatus,
        promisedAt: promisedAtMs ? new Date(promisedAtMs).toISOString() : null,
        promisedAtSource: promisedAtMs ? 'recorded_by_us' : 'missing',
        clocks: {
          accepted: acceptedAtMs ? recordedClock(new Date(acceptedAtMs).toISOString()) : missingClock(),
          floatCommitted: missingClock(),
          bankInstructed: missingClock(),
          customerPaid: paidAt,
          bankEvidenceReceived: missingClock(),
          floatFree: missingClock(),
        },
        clockStatus: 'complete',
        trainEligible: false,
        recordOrigin: 'system',
        writtenBy: 'paga-functions',
        recordedAt: new Date().toISOString(),
      })
  })
}
