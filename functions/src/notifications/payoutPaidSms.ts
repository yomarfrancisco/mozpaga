/**
 * SMS for every payout that is actually paid (the immediate part, and each slot when
 * ops confirms it sent), with a link to the proof-of-payment PDF.
 *
 * Flow
 *   1. The payout code calls `enqueuePayoutPaidSms` AFTER the payout is committed
 *      (never for a scheduled payout). It claims `users/{uid}/smsClaims/payout_paid_<eventId>`
 *      in a transaction (the same guard as the deposit SMS), so processing the same
 *      confirmation twice queues exactly one SMS. It also writes `payoutSmsLog/{uid}__{eventId}`,
 *      which is what ops sees on /internal/releases.
 *   2. `onPayoutSmsQueued` (Firestore trigger, holds the Twilio secrets) builds the
 *      text, creates the proof links and sends it. Any failure is logged on the claim
 *      and the log doc; the payout itself is never touched.
 *
 * Links are `https://www.mozpaga.xyz/p/<token>` (192 random bits, no expiry, no login).
 * `proofLinks/{token}` holds a frozen snapshot of the payout; ops revoke by flipping
 * `revoked`. The Next route renders the PDF from the snapshot with the app's template.
 */

import * as admin from 'firebase-admin'
import * as crypto from 'crypto'
import * as functions from 'firebase-functions'
import { depositLandedSmsSecrets, resolveUserPhone, sendTwilioSmsDetailed } from './sendDepositLandedSms'
import {
  buildPayoutSmsText,
  estimateSmsSegments,
  parseBankTag,
  parseSmsLang,
  type SmsLang,
} from './payoutSmsText'
import { PAYOUT_JOURNEYS, type PayoutJourney } from '../treasury/payoutJourney'

export const PAYOUT_SMS_LOG = 'payoutSmsLog'
export const PROOF_LINKS = 'proofLinks'
export const PROOF_LINK_ORIGIN = 'https://www.mozpaga.xyz'

const PAID_ROUTING_ACTIONS = new Set(['payout_confirmed', 'daily_liquid_zar_payout'])

function db() {
  return admin.firestore()
}

export type PayoutSmsStatus = 'queued' | 'sending' | 'sent' | 'failed' | 'skipped_no_phone' | 'skipped'

export function payoutSmsClaimId(eventId: string): string {
  return `payout_paid_${eventId}`
}

export function payoutSmsLogId(userId: string, eventId: string): string {
  return `${userId}__${eventId}`
}

/**
 * 192 random bits as 32 URL-safe characters: unguessable (2^192), and short enough that
 * the whole SMS stays inside one 160-character GSM-7 segment.
 */
export function newProofToken(): string {
  return crypto.randomBytes(24).toString('base64url')
}

function proofUrl(token: string): string {
  return `${PROOF_LINK_ORIGIN}/p/${token}`
}

type PaidEvent = Record<string, unknown> & {
  routingAction?: string
  payoutScheduled?: boolean
  deskPendingChip?: string
  amountValue?: number
  payoutPaidAtMs?: number
  payoutBankTag?: string
  txId?: string
  journeyId?: string
}

function isPaidPayoutEvent(ev: PaidEvent | undefined): ev is PaidEvent {
  if (!ev) return false
  if (!PAID_ROUTING_ACTIONS.has(String(ev.routingAction || ''))) return false
  if (ev.payoutScheduled === true) return false
  if (/^scheduled$/i.test(String(ev.deskPendingChip || ''))) return false
  return Number(ev.amountValue) > 0
}

/**
 * Queue the SMS for one paid payout. Safe to call any number of times for the same
 * event; never throws (a failed SMS must not touch the payout).
 */
export async function enqueuePayoutPaidSms(params: {
  userId: string
  eventId: string
}): Promise<{ queued: boolean; skipped?: string }> {
  const { userId, eventId } = params
  try {
    const { isTestAccount } = await import('../treasury/payoutReleaseGate')
    if (await isTestAccount(userId)) return { queued: false, skipped: 'test_account' }

    const evSnap = await db().collection('users').doc(userId).collection('activityEvents').doc(eventId).get()
    const ev = evSnap.data() as PaidEvent | undefined
    if (!isPaidPayoutEvent(ev)) return { queued: false, skipped: 'not_a_paid_payout' }

    const claimRef = db().collection('users').doc(userId).collection('smsClaims').doc(payoutSmsClaimId(eventId))
    const logRef = db().collection(PAYOUT_SMS_LOG).doc(payoutSmsLogId(userId, eventId))
    const amountZar = Number(ev.amountValue)

    const claimed = await db().runTransaction(async (tx) => {
      const snap = await tx.get(claimRef)
      if (snap.exists) return false
      const nowMs = Date.now()
      tx.set(claimRef, {
        kind: 'payout_paid',
        eventId,
        amountZar,
        status: 'queued' as PayoutSmsStatus,
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
      })
      tx.set(logRef, {
        userId,
        eventId,
        amountZar,
        status: 'queued' as PayoutSmsStatus,
        createdAtMs: nowMs,
        updatedAtMs: nowMs,
      })
      return true
    })
    return claimed ? { queued: true } : { queued: false, skipped: 'already_claimed' }
  } catch (error) {
    functions.logger.error('[payoutPaidSms] enqueue failed', {
      userId,
      eventId,
      error: error instanceof Error ? error.message : String(error),
    })
    return { queued: false, skipped: 'error' }
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Building the message
// ─────────────────────────────────────────────────────────────────────────────

type SlotPayment = { eventId: string; amountZar: number; paidAtMs: number }

type PaymentRow = {
  eventId: string
  partNo: number
  amountZar: number
  paidAtMs: number
  slotId: string
}

/** Part numbers by original plan order (same rule as the routing card). */
export function paymentRowsFor(journey: PayoutJourney): PaymentRow[] {
  const order = [...journey.slots].sort(
    (a, b) => a.originalPlannedAtMs - b.originalPlannedAtMs || a.index - b.index
  )
  const partNo = new Map(order.map((s, i) => [s.id, i + 1]))
  const rows: PaymentRow[] = []
  for (const slot of journey.slots) {
    for (const p of (slot.payments || []) as SlotPayment[]) {
      rows.push({
        eventId: p.eventId,
        partNo: partNo.get(slot.id) || 1,
        amountZar: Number(p.amountZar),
        paidAtMs: Number(p.paidAtMs),
        slotId: slot.id,
      })
    }
  }
  return rows.sort((a, b) => a.partNo - b.partNo || a.paidAtMs - b.paidAtMs)
}

async function findLiveJourney(userId: string, eventId: string, ev: PaidEvent): Promise<PayoutJourney | null> {
  let journey: PayoutJourney | null = null
  if (typeof ev.journeyId === 'string' && ev.journeyId) {
    const snap = await db().collection(PAYOUT_JOURNEYS).doc(ev.journeyId).get()
    journey = (snap.data() as PayoutJourney | undefined) ?? null
  } else {
    // Single-field query on purpose: it needs no composite index.
    const q = await db().collection(PAYOUT_JOURNEYS).where('matchedEventIds', 'array-contains', eventId).limit(5).get()
    const hit = q.docs.map((d) => d.data() as PayoutJourney).find((j) => j.userId === userId)
    journey = hit ?? null
  }
  if (!journey || journey.userId !== userId || journey.mode !== 'live') return null
  return journey
}

function sanitizeProofId(raw: unknown, fallback: string): string {
  return String(raw || fallback).replace(/[^\w-]+/g, '').slice(0, 64)
}

export type PayoutSmsPlan = {
  lang: SmsLang
  amountZar: number
  bankTag: string | null
  paidAtMs: number
  partNo: number
  partTotal: number
  isFinal: boolean
  totalZar: number
  journeyId: string | null
  snapshotBase: {
    beneficiaryName: string | null
    payerName: string | null
    payinAmountMzn: number | null
    receivedAtMs: number | null
    fxRate: number | null
    paymentReference: string | null
    payoutBankTag: string
    partTotal: number
    parts: Array<{ proofId: string; partNo: number; amountZar: number; paidAtMs: number }>
    thisIndex: number
  }
}

export async function planPayoutSms(userId: string, eventId: string): Promise<PayoutSmsPlan> {
  const evSnap = await db().collection('users').doc(userId).collection('activityEvents').doc(eventId).get()
  const ev = evSnap.data() as PaidEvent | undefined
  if (!isPaidPayoutEvent(ev)) throw new Error('event_is_not_a_paid_payout')

  const amountZar = Number(ev.amountValue)
  const paidAtMs = Number(ev.payoutPaidAtMs) > 0 ? Number(ev.payoutPaidAtMs) : Date.now()
  const [userSnap, zarSnap] = await Promise.all([
    db().collection('users').doc(userId).get(),
    db().collection('users').doc(userId).collection('wallets').doc('cashZAR').get(),
  ])
  const user = userSnap.data() || {}
  const zar = zarSnap.data() || {}
  const details = (zar.firstPayoutDetails || {}) as { accountHolderName?: string }
  const lang = parseSmsLang(user.language)

  const journey = await findLiveJourney(userId, eventId, ev)
  const thisProofId = sanitizeProofId(ev.txId, eventId)
  const bankTag =
    String(ev.payoutBankTag || '').trim() || (journey?.payoutBankTag ? String(journey.payoutBankTag) : '') || null

  let parts = [{ proofId: thisProofId, partNo: 1, amountZar, paidAtMs }]
  let partTotal = 1
  let isFinal = false
  let totalZar = amountZar
  let thisIndex = 0
  let receivedAtMs: number | null = null
  let fxRate: number | null = null
  let payinAmountMzn: number | null = null
  let paymentReference: string | null = String(ev.paymentReference || '').trim() || null

  if (journey) {
    const rows = paymentRowsFor(journey)
    const mine = rows.find((r) => r.eventId === eventId)
    if (mine) {
      // Proof ids come from each payment's own event (txId), same as the in-app PDF.
      const refs = rows.map((r) => db().collection('users').doc(userId).collection('activityEvents').doc(r.eventId))
      const snaps = refs.length ? await db().getAll(...refs) : []
      parts = rows.map((r, i) => ({
        proofId: sanitizeProofId((snaps[i]?.data() as PaidEvent | undefined)?.txId, r.eventId),
        partNo: r.partNo,
        amountZar: r.amountZar,
        paidAtMs: r.paidAtMs,
      }))
      thisIndex = rows.findIndex((r) => r.eventId === eventId)
      partTotal = journey.slots.length
      totalZar = Number(journey.totalZar) || rows.reduce((s, r) => s + r.amountZar, 0)
      // Final = the journey is complete AND this is the payment that completed it
      // (a late retry of an earlier part must not claim it).
      const latest = [...rows].sort(
        (a, b) =>
          a.paidAtMs - b.paidAtMs ||
          journey.matchedEventIds.indexOf(a.eventId) - journey.matchedEventIds.indexOf(b.eventId)
      )[rows.length - 1]
      isFinal = journey.complete === true && partTotal > 1 && latest?.eventId === eventId
      receivedAtMs = Number(journey.acceptedAtMs) || null
      fxRate = Number(journey.sellRate) > 0 ? Number(journey.sellRate) : null
      payinAmountMzn = Number(journey.mznAccepted) > 0 ? Number(journey.mznAccepted) : null
      paymentReference = journey.paymentReference || paymentReference
    }
  }

  const authName = await admin
    .auth()
    .getUser(userId)
    .then((u) => u.displayName || null)
    .catch(() => null)

  return {
    lang,
    amountZar,
    bankTag,
    paidAtMs,
    partNo: parts[thisIndex]?.partNo ?? 1,
    partTotal,
    isFinal,
    totalZar,
    journeyId: journey?.journeyId ?? null,
    snapshotBase: {
      beneficiaryName:
        (typeof details.accountHolderName === 'string' && details.accountHolderName.trim()) || null,
      payerName: (typeof user.fullName === 'string' && user.fullName.trim()) || authName,
      payinAmountMzn,
      receivedAtMs,
      fxRate,
      paymentReference,
      payoutBankTag: bankTag || 'Your bank',
      partTotal,
      parts,
      thisIndex,
    },
  }
}

async function createProofLink(params: {
  userId: string
  logId: string
  eventId: string
  journeyId: string | null
  kind: 'part' | 'combined'
  plan: PayoutSmsPlan
}): Promise<string> {
  const { plan } = params
  const base = plan.snapshotBase
  // A part link shows the parts paid up to and including this one; the combined link, all.
  const upTo = base.parts.slice(0, base.thisIndex + 1)
  const snapshot = {
    issuedAtMs: Date.now(),
    beneficiaryName: base.beneficiaryName,
    payerName: base.payerName,
    payinAmountMzn: base.payinAmountMzn,
    receivedAtMs: base.receivedAtMs,
    fxRate: base.fxRate,
    paymentReference: base.paymentReference,
    payoutBankTag: base.payoutBankTag,
    partTotal: base.partTotal,
    parts: params.kind === 'combined' ? base.parts : upTo,
    pages: params.kind === 'combined' ? base.parts.map((_, i) => i) : [base.thisIndex],
  }
  const token = newProofToken()
  await db().collection(PROOF_LINKS).doc(token).set({
    token,
    userId: params.userId,
    kind: params.kind,
    logId: params.logId,
    eventId: params.eventId,
    journeyId: params.journeyId,
    revoked: false,
    createdAtMs: Date.now(),
    snapshot,
  })
  return token
}

// ─────────────────────────────────────────────────────────────────────────────
// Sending
// ─────────────────────────────────────────────────────────────────────────────

async function setStatus(
  userId: string,
  eventId: string,
  patch: Record<string, unknown> & { status: PayoutSmsStatus }
): Promise<void> {
  const claimRef = db().collection('users').doc(userId).collection('smsClaims').doc(payoutSmsClaimId(eventId))
  const logRef = db().collection(PAYOUT_SMS_LOG).doc(payoutSmsLogId(userId, eventId))
  await Promise.all([
    claimRef.set({ ...patch, updatedAt: admin.firestore.FieldValue.serverTimestamp() }, { merge: true }),
    logRef.set({ ...patch, updatedAtMs: Date.now() }, { merge: true }),
  ])
}

/** Build, create links, send. Records the outcome; never throws. */
export async function processPayoutSms(userId: string, eventId: string): Promise<{ status: PayoutSmsStatus }> {
  const logId = payoutSmsLogId(userId, eventId)
  try {
    await setStatus(userId, eventId, { status: 'sending' })

    const userSnap = await db().collection('users').doc(userId).get()
    const proofPhone = String(userSnap.data()?.proofSmsE164 || '').trim()
    const phone = /^\+[1-9]\d{7,14}$/.test(proofPhone) ? proofPhone : await resolveUserPhone(userId)
    if (!phone) {
      await setStatus(userId, eventId, { status: 'skipped_no_phone', error: 'no_phone_on_account' })
      functions.logger.warn('[payoutPaidSms] no phone', { userId, eventId })
      return { status: 'skipped_no_phone' }
    }

    const plan = await planPayoutSms(userId, eventId)
    const partToken = await createProofLink({
      userId,
      logId,
      eventId,
      journeyId: plan.journeyId,
      kind: 'part',
      plan,
    })
    const links: Array<{ token: string; kind: 'part' | 'combined' }> = [{ token: partToken, kind: 'part' }]
    let combinedUrl: string | null = null
    if (plan.isFinal) {
      const t = await createProofLink({
        userId,
        logId,
        eventId,
        journeyId: plan.journeyId,
        kind: 'combined',
        plan,
      })
      links.push({ token: t, kind: 'combined' })
      combinedUrl = proofUrl(t)
    }

    const body = buildPayoutSmsText({
      lang: plan.lang,
      amountZar: plan.amountZar,
      bankTag: plan.bankTag,
      paidAtMs: plan.paidAtMs,
      proofUrl: proofUrl(partToken),
      part: plan.partTotal > 1 ? { no: plan.partNo, total: plan.partTotal } : null,
      final: combinedUrl ? { totalZar: plan.totalZar, allProofsUrl: combinedUrl } : null,
    })

    const sent = await sendTwilioSmsDetailed(phone, body)
    const est = estimateSmsSegments(body)
    const bank = parseBankTag(plan.bankTag)
    await setStatus(userId, eventId, {
      status: 'sent',
      toSuffix: phone.slice(-4),
      twilioSid: sent.sid,
      segments: sent.segments ?? est.segments,
      ucs2: est.ucs2,
      lang: plan.lang,
      partNo: plan.partNo,
      partTotal: plan.partTotal,
      final: plan.isFinal,
      bankName: bank.name,
      last4: bank.last4,
      links,
      error: admin.firestore.FieldValue.delete(),
      sentAt: admin.firestore.FieldValue.serverTimestamp(),
    })
    functions.logger.info('[payoutPaidSms] sent', {
      userId,
      eventId,
      sid: sent.sid,
      segments: sent.segments ?? est.segments,
    })
    return { status: 'sent' }
  } catch (error) {
    const message = (error instanceof Error ? error.message : String(error)).slice(0, 300)
    functions.logger.error('[payoutPaidSms] failed', { userId, eventId, message })
    await setStatus(userId, eventId, { status: 'failed', error: message }).catch(() => undefined)
    return { status: 'failed' }
  }
}

/** Trigger: one SMS per queued log doc. Holds the Twilio secrets. */
export const onPayoutSmsQueued = functions
  .region('us-central1')
  .runWith({ secrets: depositLandedSmsSecrets })
  .firestore.document(`${PAYOUT_SMS_LOG}/{logId}`)
  .onCreate(async (snap) => {
    const data = snap.data() as { userId?: string; eventId?: string; status?: string }
    if (!data?.userId || !data?.eventId || data.status !== 'queued') return
    await processPayoutSms(data.userId, data.eventId)
  })
