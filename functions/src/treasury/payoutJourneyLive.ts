/**
 * Payout journey — live mode (switched-on users only).
 *
 *  Part A  payouts follow the journey
 *          - `isJourneyUser` is the per-user switch (`payoutJourneySwitch/{uid}.enabled`).
 *          - `recordLiveAcceptance` makes sure a switched-on pay-in always gets a
 *            journey (retries), or tells the caller to fall back to the current
 *            flow and flags it.
 *  Part B  manual release by ops (bank API comes later)
 *          - `runJourneyReleaseTick` (every 5 min): moves slots ops did not
 *            confirm within 60 minutes, and instructs ops for every slot that is
 *            due (one email per tick, plus a durable instruction doc per slot).
 *          - `confirmJourneySlotSent`: ops says "sent". Only then is the slot
 *            paid — ledger, transaction, paid event, journey, all in one go.
 *
 * The immediate part (≤ R10k) is paid by the existing first-payout flow and
 * matched by `reconcilePayoutEvent`. Everything else is paid here, by ops.
 */

import * as admin from 'firebase-admin'
import * as functions from 'firebase-functions'
import { isOpsUid, OPS_UID } from './opsAccess'
import { sendEmailViaResend } from '../utils/resendEmail'
import { residualEftOutboundAllowlist } from './residualEftBankEmail'
import { allocateAndDebitReserve, ensureReserveAtLeast } from './reserveBooks'
import { ROUTE_SOURCE_BANK_KEYS, parseRouteSourceBank, type RouteSourceBankKey } from './routeBanks'
import { resolveUserPaymentReference } from './orderPayInRef'
import { enqueuePayoutPaidSms } from '../notifications/payoutPaidSms'
import { sastParts } from '../routing/routingTime'
import {
  PAYOUT_JOURNEYS,
  PAYOUT_JOURNEY_FLAGS,
  db,
  isJourneyUser,
  journeyRef,
  recordPayInAcceptance,
  roundMajor,
  sanitizeId,
  safely,
  type JourneyFlag,
  type PayoutJourney,
} from './payoutJourney'
import {
  MOVE_AFTER_MS,
  flipDueSlots,
  isOpenSlot,
  moveSlot,
  nextReleaseAfter,
  releaseNextAtFor,
  summarizeJourney,
  toCents,
  fromCents,
  type JourneySlot,
} from './payoutJourneyPlan'

export { isJourneyUser }
export const PAYOUT_RELEASE_INSTRUCTIONS = 'payoutReleaseInstructions'
/** The bank ops last said a release was sent from (prefills the next confirmation). */
const LAST_SOURCE_BANK_DOC = 'treasury/lastReleaseSourceBank'

export { isOpsUid, OPS_UID }

// ─────────────────────────────────────────────────────────────────────────────
// Part A — switch + guaranteed journey
// ─────────────────────────────────────────────────────────────────────────────

type BeneficiaryBank = {
  bankName: string
  accountHolderName: string
  accountNumber: string
  accountType: string
  branchCode: string
}

/** Where we pay this user: linked SA bank, else the Day-1 payout details on cashZAR. */
export async function readBeneficiary(userId: string): Promise<BeneficiaryBank | null> {
  const userSnap = await db().collection('users').doc(userId).get()
  const banks = (userSnap.data()?.linkedBanks || []) as Array<Record<string, unknown>>
  if (Array.isArray(banks) && banks.length) {
    const sa = banks.filter((b) => /south\s*africa|^za$/i.test(String(b.country || '')))
    const pool = sa.length ? sa : banks
    const hit = pool.find((b) => b.isDefault) || pool[0]
    if (hit && (hit.accountNumber || hit.bankName)) {
      return {
        bankName: String(hit.bankName || '').trim() || 'SA Bank',
        accountHolderName: String(hit.accountHolderName || '').trim(),
        accountNumber: String(hit.accountNumber || '').trim(),
        accountType: String(hit.accountType || '').trim() || 'Current',
        branchCode: String(hit.branchCode || '').trim(),
      }
    }
  }
  const zar = await db().collection('users').doc(userId).collection('wallets').doc('cashZAR').get()
  const d = zar.data()?.firstPayoutDetails as Record<string, unknown> | undefined
  if (d && (d.accountNumber || d.bankName)) {
    return {
      bankName: String(d.bankName || '').trim() || 'SA Bank',
      accountHolderName: String(d.accountHolderName || '').trim(),
      accountNumber: String(d.accountNumber || '').trim(),
      accountType: String(d.accountType || '').trim() || 'Current',
      branchCode: String(d.branchCode || '').trim(),
    }
  }
  return null
}

export function bankTagFor(b: BeneficiaryBank | null): string | null {
  if (!b) return null
  const digits = b.accountNumber.replace(/\s/g, '')
  const masked = digits.length > 4 ? `··${digits.slice(-4)}` : digits ? `··${digits}` : ''
  return masked ? `${b.bankName} ${masked}` : b.bankName
}

export type LiveAcceptance =
  | { ok: true; journey: PayoutJourney; journeyId: string }
  | { ok: false; reason: string }

/**
 * A switched-on pay-in must always get a journey. Retry a few times; if it still
 * fails, flag it and let the caller fall back to the current flow for this pay-in.
 */
export async function recordLiveAcceptance(params: {
  userId: string
  creditKey: string
  deltaMzn: number
  sellRate: number
  atMs: number
  attempts?: number
  /** test hook: make recording fail */
  recorder?: typeof recordPayInAcceptance
}): Promise<LiveAcceptance> {
  const attempts = params.attempts ?? 3
  const record = params.recorder ?? recordPayInAcceptance
  let lastError = 'unknown'
  const bankTag = bankTagFor(await readBeneficiary(params.userId).catch(() => null))
  for (let i = 1; i <= attempts; i++) {
    try {
      const res = await record({
        userId: params.userId,
        creditKey: params.creditKey,
        deltaMzn: params.deltaMzn,
        sellRate: params.sellRate,
        atMs: params.atMs,
        mode: 'live',
        payoutBankTag: bankTag,
      })
      if (res.created) return { ok: true, journey: res.journey, journeyId: res.journeyId }
      if (res.reason === 'already_recorded') {
        const snap = await journeyRef(res.journeyId!).get()
        const j = snap.data() as PayoutJourney | undefined
        if (j && j.mode === 'live') return { ok: true, journey: j, journeyId: res.journeyId! }
        lastError = 'existing_journey_not_live'
        break
      }
      lastError = res.reason // dust
      break
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error)
      functions.logger.warn('[payoutJourney] live acceptance attempt failed', {
        userId: params.userId,
        attempt: i,
        error: lastError,
      })
      if (i < attempts) await new Promise((r) => setTimeout(r, 150 * i))
    }
  }
  await safely('flag journey_record_failed', async () => {
    await db()
      .collection(PAYOUT_JOURNEY_FLAGS)
      .doc(sanitizeId(`${params.userId}__accept-${params.creditKey}`))
      .set(
        {
          type: 'journey_record_failed',
          severity: 'warn',
          userId: params.userId,
          creditKey: params.creditKey,
          deltaMzn: params.deltaMzn,
          reason: lastError,
          fallback: 'legacy_flow',
          createdAtMs: Date.now(),
        },
        { merge: true }
      )
  })
  return { ok: false, reason: lastError }
}

/** "today" / "tomorrow" / "Friday", judged in SAST, relative to `fromMs`. */
export function sastDayWord(targetMs: number, fromMs: number): string {
  const day = (ms: number) => {
    const p = sastParts(ms)
    return Math.floor(Date.UTC(p.year, p.month - 1, p.day) / 86_400_000)
  }
  const diff = day(targetMs) - day(fromMs)
  if (diff <= 0) return 'today'
  if (diff === 1) return 'tomorrow'
  return ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][
    sastParts(targetMs).weekday
  ]!
}

export function sastClockLabel(ms: number): string {
  const p = sastParts(ms)
  return `${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}`
}

export function journeyWaitingPostId(journeyId: string): string {
  return `journey-post-${journeyId}`.replace(/[^\w.-]+/g, '-').slice(0, 180)
}

/**
 * The budget is full and nothing pays now: the journey's own post in the stream,
 * written once from the record ("R… lands tomorrow at 09:00"). The slot cards
 * under it come from the journey as ops releases them. Idempotent.
 */
export async function publishJourneyWaitingPost(journey: PayoutJourney): Promise<string | null> {
  const open = journey.slots.filter((s) => s.kind === 'slot').sort((a, b) => a.plannedAtMs - b.plannedAtMs)
  const first = open[0]
  if (!first) return null
  const eventId = journeyWaitingPostId(journey.journeyId)
  const ref = db().collection('users').doc(journey.userId).collection('activityEvents').doc(eventId)
  const day = sastDayWord(first.plannedAtMs, journey.acceptedAtMs)
  const sentence = `${fmtZar(first.plannedAmountZar)} lands ${day} at ${sastClockLabel(first.plannedAtMs)}.`
  const rest = open.length > 1 ? ' The rest follows at the next release times.' : ''
  const now = admin.firestore.Timestamp.fromMillis(journey.acceptedAtMs)
  try {
    await ref.create({
      id: eventId,
      kind: 'WITHDRAWAL_INSTRUCTED',
      title: 'On its way',
      body: sentence + rest,
      deskSentence: sentence + rest,
      deskStatusChip: 'Scheduled',
      actorType: 'ai_manager',
      avatarKind: 'zar_withdrawn',
      amountCurrency: 'ZAR',
      amountValue: journey.totalZar,
      amountSign: 'debit',
      txId: eventId,
      groupId: eventId,
      hasDownloadButton: false,
      awaitingConfirm: false,
      routingBlocked: false,
      status: 'recorded',
      routingAction: 'journey_waiting',
      deskSpeaker: 'leo',
      journeyId: journey.journeyId,
      ...(journey.paymentReference ? { paymentReference: journey.paymentReference } : {}),
      createdAt: now,
      updatedAt: now,
      recordingSource: 'SYSTEM',
    })
  } catch (error) {
    // already exists → fine (idempotent)
    const code = (error as { code?: number | string })?.code
    if (code !== 6 && code !== 'already-exists') throw error
  }
  return eventId
}

// ─────────────────────────────────────────────────────────────────────────────
// Part B — release tick (instruct ops, move what was not confirmed)
// ─────────────────────────────────────────────────────────────────────────────

export type ReleaseInstruction = {
  id: string
  journeyId: string
  slotId: string
  userId: string
  userHandle: string
  amountZar: number
  plannedAtMs: number
  originalPlannedAtMs: number
  reference: string
  beneficiary: BeneficiaryBank | null
  status: 'pending' | 'confirmed' | 'moved'
  emailStatus: 'pending' | 'sent' | 'failed'
  createdAtMs: number
}

type ReleaseDeps = {
  /** Test seam: replaces the Resend call. */
  send?: (to: string, subject: string, html: string) => Promise<void>
}

export type ReleaseTickResult = {
  instructed: Array<{ journeyId: string; slotId: string; amountZar: number }>
  moved: Array<{ journeyId: string; slotId: string; toMs: number }>
  emailsSent: number
}

function moveEventId(slotId: string, n: number): string {
  return `journey-move-${slotId}-${n}`.replace(/[^\w.-]+/g, '-').slice(0, 180)
}

function paidEventId(slotId: string, n: number): string {
  return `journey-payout-${slotId}-${n}`.replace(/[^\w.-]+/g, '-').slice(0, 180)
}

function instructionId(journeyId: string, slotId: string, plannedAtMs: number): string {
  return sanitizeId(`${slotId}__${plannedAtMs}`) || sanitizeId(`${journeyId}__${plannedAtMs}`)
}

const fmtZar = (n: number) =>
  `R${n.toLocaleString('en-ZA', { minimumFractionDigits: n % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 })}`

function slotRemainderZar(s: JourneySlot): number {
  return fromCents(Math.max(0, toCents(s.plannedAmountZar) - toCents(s.paidAmountZar)))
}

export async function runJourneyReleaseTick(
  params: { nowMs?: number; limit?: number } & ReleaseDeps = {}
): Promise<ReleaseTickResult> {
  const nowMs = params.nowMs ?? Date.now()
  const out: ReleaseTickResult = { instructed: [], moved: [], emailsSent: 0 }

  const snap = await db()
    .collection(PAYOUT_JOURNEYS)
    .where('releaseNextAtMs', '<=', nowMs)
    .limit(params.limit ?? 200)
    .get()

  for (const doc of snap.docs) {
    const tick = await db().runTransaction(async (t) => {
      const fresh = await t.get(doc.ref)
      if (!fresh.exists) return null
      const j = fresh.data() as PayoutJourney
      if (j.mode !== 'live' || j.complete) return null

      let slots = flipDueSlots(j.slots, nowMs)
      const moved: Array<{ slotId: string; toMs: number; eventId: string; fromMs: number; amountZar: number }> = []
      const instructed: JourneySlot[] = []

      slots = slots.map((s) => {
        if (s.kind !== 'slot' || !isOpenSlot(s)) return s
        // 1) Not confirmed within 60 minutes of being asked → next release time.
        if (s.instructedAtMs != null && nowMs >= Math.max(s.plannedAtMs, s.instructedAtMs) + MOVE_AFTER_MS) {
          const toMs = nextReleaseAfter(nowMs)
          const eventId = moveEventId(s.id, s.moves.length + 1)
          moved.push({
            slotId: s.id,
            toMs,
            eventId,
            fromMs: s.plannedAtMs,
            amountZar: slotRemainderZar(s),
          })
          return moveSlot(s, toMs, nowMs, eventId)
        }
        // 2) Due and nobody has been asked yet.
        if (s.plannedAtMs <= nowMs && s.instructedAtMs == null) {
          const next = { ...s, status: s.status === 'planned' ? ('due' as const) : s.status, instructedAtMs: nowMs }
          instructed.push(next)
          return next
        }
        return s
      })

      if (!moved.length && !instructed.length && JSON.stringify(slots) === JSON.stringify(j.slots)) {
        return null
      }

      const summary = summarizeJourney(slots, j.totalZar, j.unplacedZar)
      const userRef = db().collection('users').doc(j.userId)
      for (const m of moved) {
        const slot = slots.find((s) => s.id === m.slotId)!
        t.set(userRef.collection('activityEvents').doc(m.eventId), {
          id: m.eventId,
          kind: 'WITHDRAWAL_INSTRUCTED',
          title: 'Part moved',
          body: `${fmtZar(m.amountZar)} moved to the next release time.`,
          deskSentence: `${fmtZar(m.amountZar)} moved to the next release time.`,
          deskStatusChip: 'Rerouted',
          actorType: 'ai_manager',
          avatarKind: 'zar_withdrawn',
          amountCurrency: 'ZAR',
          amountValue: m.amountZar,
          amountSign: 'debit',
          txId: m.eventId,
          groupId: m.eventId,
          hasDownloadButton: false,
          awaitingConfirm: false,
          routingBlocked: false,
          status: 'recorded',
          routingAction: 'part_rerouted',
          deskSpeaker: 'leo',
          journeyId: j.journeyId,
          journeySlotId: slot.id,
          rerouteFromMs: m.fromMs,
          rerouteToMs: m.toMs,
          rerouteAtMs: nowMs,
          ...(j.paymentReference ? { paymentReference: j.paymentReference } : {}),
          createdAt: admin.firestore.Timestamp.fromMillis(nowMs),
          recordingSource: 'SYSTEM',
        })
        // The old instruction is closed; the new time gets a fresh one when it comes.
        t.set(
          db().collection(PAYOUT_RELEASE_INSTRUCTIONS).doc(instructionId(j.journeyId, m.slotId, m.fromMs)),
          { status: 'moved', movedAtMs: nowMs, movedToMs: m.toMs },
          { merge: true }
        )
      }
      t.update(doc.ref, {
        slots,
        nextSlotAtMs: summary.nextSlotAtMs,
        nextPlannedAtMs: summary.nextPlannedAtMs,
        releaseNextAtMs: releaseNextAtFor(slots),
        updatedAtMs: nowMs,
      })
      return { journey: j, moved, instructed }
    })
    if (!tick) continue

    for (const m of tick.moved) out.moved.push({ journeyId: tick.journey.journeyId, slotId: m.slotId, toMs: m.toMs })

    if (tick.instructed.length) {
      const beneficiary = await readBeneficiary(tick.journey.userId).catch(() => null)
      const handle = String(
        (await db().collection('users').doc(tick.journey.userId).get()).data()?.handle || tick.journey.userId
      )
      const reference =
        tick.journey.paymentReference ||
        (await resolveUserPaymentReference(tick.journey.userId).catch(() => null)) ||
        `PAGA-${tick.journey.userId.slice(0, 6)}`
      for (const s of tick.instructed) {
        const instr: ReleaseInstruction = {
          id: instructionId(tick.journey.journeyId, s.id, s.plannedAtMs),
          journeyId: tick.journey.journeyId,
          slotId: s.id,
          userId: tick.journey.userId,
          userHandle: handle,
          amountZar: slotRemainderZar(s),
          plannedAtMs: s.plannedAtMs,
          originalPlannedAtMs: s.originalPlannedAtMs,
          reference,
          beneficiary,
          status: 'pending',
          emailStatus: 'pending',
          createdAtMs: nowMs,
        }
        await db()
          .collection(PAYOUT_RELEASE_INSTRUCTIONS)
          .doc(instr.id)
          .set({ ...instr, beneficiary: beneficiary ?? null }, { merge: true })
        out.instructed.push({ journeyId: instr.journeyId, slotId: instr.slotId, amountZar: instr.amountZar })
      }
    }
  }

  out.emailsSent = await sendPendingInstructions(params.send)
  return out
}

/**
 * Release instructions go to ONE ops inbox, never to users: the same ops inbox the
 * residual-EFT bank instructions use (first allow-listed address, `ygor@brics.ninja`),
 * unless `email.ops_release_to` is set. If the email can't be sent the instruction
 * is still on the release page (`/internal/releases`).
 */
export function opsReleaseRecipient(): string {
  let configured = ''
  try {
    configured = String(functions.config().email?.ops_release_to || '').trim().toLowerCase()
  } catch {
    configured = ''
  }
  return configured || residualEftOutboundAllowlist()[0] || ''
}

function opsRecipients(): string[] {
  const to = opsReleaseRecipient()
  return to ? [to] : []
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function sastLabel(ms: number): string {
  return new Date(ms).toLocaleString('en-GB', {
    timeZone: 'Africa/Johannesburg',
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
}

export function buildReleaseEmail(rows: ReleaseInstruction[], opsUrl: string): { subject: string; html: string } {
  const total = rows.reduce((s, r) => s + r.amountZar, 0)
  const subject = `[PAGA release] ${rows.length} payout${rows.length === 1 ? '' : 's'} due · ${fmtZar(roundMajor(total))}`
  const blocks = rows
    .map((r) => {
      const b = r.beneficiary
      const bank = b
        ? `${esc(b.bankName)} · ${esc(b.accountHolderName || '—')} · acc ${esc(b.accountNumber || '—')}${b.accountType ? ` (${esc(b.accountType)})` : ''}${b.branchCode ? ` · branch ${esc(b.branchCode)}` : ''}`
        : '<strong>NO BANK DETAILS ON FILE</strong>'
      return `<div style="border:1px solid #ddd;border-radius:8px;padding:12px;margin:0 0 12px">
<div><strong>${fmtZar(r.amountZar)}</strong> to <strong>${esc(r.userHandle)}</strong> · due ${esc(sastLabel(r.plannedAtMs))} SAST</div>
<div style="margin-top:4px">Beneficiary: ${bank}</div>
<div>Reference: <strong>${esc(r.reference)}</strong></div>
<div style="color:#777;font-size:12px">Slot ${esc(r.slotId)}</div>
</div>`
    })
    .join('')
  const html = `<!DOCTYPE html><html><body style="font-family:Arial,Helvetica,sans-serif;line-height:1.5;color:#222;max-width:640px">
<p>Send each payment below on the instant rail, then confirm <em>Sent</em> per slot. A slot not confirmed within 60 minutes moves to the next release time.</p>
${blocks}
<p><a href="${esc(opsUrl)}">Open the release desk</a></p>
</body></html>`
  return { subject, html }
}

async function sendPendingInstructions(send?: ReleaseDeps['send']): Promise<number> {
  const pending = await db()
    .collection(PAYOUT_RELEASE_INSTRUCTIONS)
    .where('emailStatus', '==', 'pending')
    .limit(50)
    .get()
  const rows = pending.docs
    .map((d) => d.data() as ReleaseInstruction)
    .filter((r) => r.status === 'pending')
  // Closed (moved/confirmed) instructions must not be mailed.
  const stale = pending.docs.filter((d) => (d.data() as ReleaseInstruction).status !== 'pending')
  for (const d of stale) await d.ref.set({ emailStatus: 'sent', emailSkipped: true }, { merge: true })
  if (!rows.length) return 0
  rows.sort((a, b) => a.plannedAtMs - b.plannedAtMs)

  const opsUrl = `${process.env.PUBLIC_WEB_URL || 'https://mozpaga.xyz'}/internal/releases`
  const { subject, html } = buildReleaseEmail(rows, opsUrl)
  const sender = send ?? ((to: string, s: string, h: string) => sendEmailViaResend(to, s, h))
  let lastError = ''
  for (const to of opsRecipients()) {
    try {
      await sender(to, subject, html)
      for (const r of rows) {
        await db()
          .collection(PAYOUT_RELEASE_INSTRUCTIONS)
          .doc(r.id)
          .set({ emailStatus: 'sent', emailedTo: to, emailedAtMs: Date.now() }, { merge: true })
      }
      return rows.length
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error)
    }
  }
  functions.logger.error('[payoutJourney] ops release email failed (instructions stay on the release desk)', {
    error: lastError,
  })
  for (const r of rows) {
    await db()
      .collection(PAYOUT_RELEASE_INSTRUCTIONS)
      .doc(r.id)
      .set({ emailStatus: 'pending', emailError: lastError }, { merge: true })
  }
  return 0
}

export const tx_payoutJourneyReleaseTick = functions
  .region('us-central1')
  .pubsub.schedule('every 5 minutes')
  .timeZone('Africa/Johannesburg')
  .onRun(async () => {
    const res = await safely('release tick', () => runJourneyReleaseTick())
    functions.logger.info('[payoutJourney] release tick', {
      instructed: res?.instructed.length ?? 0,
      moved: res?.moved.length ?? 0,
      emailsSent: res?.emailsSent ?? 0,
    })
  })

// ─────────────────────────────────────────────────────────────────────────────
// Part B — ops confirms "sent"
// ─────────────────────────────────────────────────────────────────────────────

export type ConfirmSentResult =
  | {
      ok: true
      journeyId: string
      slotId: string
      amountZar: number
      eventId: string
      slotPaid: boolean
      journeyComplete: boolean
    }
  | { ok: false; reason: 'not_found' | 'not_a_release_slot' | 'not_instructed' | 'already_paid' | 'bad_amount' }

export async function confirmJourneySlotSent(params: {
  journeyId: string
  slotId: string
  actorUid: string
  /** Defaults to what the slot still owes. */
  amountZar?: number
  nowMs?: number
  bankReference?: string
  /** Bank key the rand was sent from (optional; see routeBanks.ts). */
  sourceBank?: RouteSourceBankKey | null
}): Promise<ConfirmSentResult> {
  const nowMs = params.nowMs ?? Date.now()
  const ref = journeyRef(params.journeyId)
  const pre = await ref.get()
  if (!pre.exists) return { ok: false, reason: 'not_found' }
  const preJ = pre.data() as PayoutJourney
  const beneficiary = await readBeneficiary(preJ.userId).catch(() => null)
  // Money really left the desk: make sure the ZAR book can fund it (same top-up the
  // existing flow does before it pays).
  const preSlot = preJ.slots.find((s) => s.id === params.slotId)
  const wantZar = preSlot ? params.amountZar ?? slotRemainderZar(preSlot) : 0
  if (wantZar > 0) await safely('ensure ZAR reserve', () => ensureReserveAtLeast('ZAR', wantZar))

  const result = await db().runTransaction(async (t): Promise<ConfirmSentResult> => {
    const snap = await t.get(ref)
    if (!snap.exists) return { ok: false, reason: 'not_found' }
    const j = snap.data() as PayoutJourney
    const slot = j.slots.find((s) => s.id === params.slotId)
    if (!slot || j.mode !== 'live' || slot.kind !== 'slot') return { ok: false, reason: 'not_a_release_slot' }
    if (!isOpenSlot(slot)) return { ok: false, reason: 'already_paid' }
    // Only slots ops has actually been asked to release (or that were, before they moved).
    if (slot.instructedAtMs == null && slot.moves.length === 0) {
      return { ok: false, reason: 'not_instructed' }
    }

    const remaining = slotRemainderZar(slot)
    const amount = roundMajor(params.amountZar ?? remaining)
    if (!(amount > 0.004) || toCents(amount) > toCents(remaining)) return { ok: false, reason: 'bad_amount' }

    const userRef = db().collection('users').doc(j.userId)
    const mznRef = userRef.collection('wallets').doc('cashMZN')
    const mznSnap = await t.get(mznRef)
    const eventRef = userRef.collection('activityEvents').doc(paidEventId(slot.id, slot.payments.length + 1))
    const eventSnap = await t.get(eventRef)
    if (eventSnap.exists) return { ok: false, reason: 'already_paid' }
    // Reads first, writes after: the reserve read lives inside allocateAndDebitReserve.
    const funded = await allocateAndDebitReserve(t, 'ZAR', amount)

    const eventId = eventRef.id
    const mzn = mznSnap.data() || {}
    const wantMzn = roundMajor(amount * j.sellRate)
    const balance = roundMajor(Number(mzn.fiatBalance || 0))
    const mznDebit = Math.min(balance, wantMzn)
    const queue = roundMajor(Number(mzn.liquidityQueueMzn || 0))
    const queueAfter = roundMajor(Math.max(0, queue - mznDebit))
    t.set(
      mznRef,
      {
        fiatBalance: roundMajor(balance - mznDebit),
        liquidityQueueMzn: queueAfter,
        ...(queueAfter > 0.005
          ? {}
          : {
              liquidityQueuedAtMs: admin.firestore.FieldValue.delete(),
              liquidityQueueDayKey: admin.firestore.FieldValue.delete(),
            }),
        updatedAt: admin.firestore.Timestamp.fromMillis(nowMs),
      },
      { merge: true }
    )
    if (queueAfter > 0.005) {
      t.set(
        db().collection('liquidityQueueMzn').doc(j.userId),
        { uid: j.userId, queueMzn: queueAfter, updatedAt: admin.firestore.Timestamp.fromMillis(nowMs) },
        { merge: true }
      )
    } else {
      t.delete(db().collection('liquidityQueueMzn').doc(j.userId))
    }

    const amountMinor = Math.round(amount * 100)
    const now = admin.firestore.Timestamp.fromMillis(nowMs)
    t.set(db().collection('transactions').doc(eventId), {
      id: eventId,
      userId: j.userId,
      type: 'BANK_WITHDRAWAL',
      transactionType: 'BANK_WITHDRAWAL',
      uiAction: 'WITHDRAW',
      instructionSource: 'SYSTEM',
      recordingSource: 'SYSTEM',
      executionChannel: 'MANUAL_BANK',
      status: 'SETTLED',
      instructionStatus: 'SETTLED',
      settlementPath: 'journey_release',
      sourceCurrency: 'ZAR',
      destinationCurrency: 'ZAR',
      currency: 'ZAR',
      sourceAmountMinor: amountMinor,
      expectedDestinationAmountMinor: amountMinor,
      actualDestinationAmountMinor: amountMinor,
      amountZar: amount,
      mznDebited: mznDebit,
      sellRateMZNperZAR: j.sellRate,
      reserveDebitedZar: funded,
      journeyId: j.journeyId,
      journeySlotId: slot.id,
      confirmedBy: params.actorUid,
      bankReference: params.bankReference || null,
      createdAt: now,
      settledAt: now,
      statusUpdatedAt: now,
      updatedAt: now,
    })

    const bankTag = j.payoutBankTag || bankTagFor(beneficiary) || 'your account'
    const sentence = `${fmtZar(amount)} is in your account.`
    t.set(eventRef, {
      id: eventId,
      kind: 'WITHDRAWAL_INSTRUCTED',
      title: 'Paid out',
      body: sentence,
      deskSentence: sentence,
      dropdownTitle: 'Paid out',
      dropdownBody: `${fmtZar(amount)} · ${bankTag}`,
      deskStatusChip: 'Paid',
      deskLedgerRows: [
        { label: 'Paid', value: fmtZar(amount), valueStrong: true },
        { label: 'To', value: bankTag },
      ],
      deskStep: 5,
      actorType: 'ai_manager',
      avatarKind: 'zar_withdrawn',
      amountCurrency: 'ZAR',
      amountValue: amount,
      amountSign: 'debit',
      txId: eventId,
      groupId: eventId,
      hasDownloadButton: true,
      awaitingConfirm: false,
      routingBlocked: false,
      status: 'recorded',
      routingAction: 'daily_liquid_zar_payout',
      deskSpeaker: 'leo',
      payoutScheduled: false,
      payoutPaidAtMs: nowMs,
      payoutBankTag: bankTag,
      journeyId: j.journeyId,
      journeySlotId: slot.id,
      ...(j.paymentReference ? { paymentReference: j.paymentReference } : {}),
      createdAt: now,
      updatedAt: now,
      recordingSource: 'SYSTEM',
    })

    // Journey: this slot only, by id. Never "whatever is next".
    const paidCents = toCents(slot.paidAmountZar) + toCents(amount)
    const full = paidCents >= toCents(slot.plannedAmountZar)
    const slots = j.slots.map((s) =>
      s.id !== slot.id
        ? s
        : {
            ...s,
            paidAmountZar: fromCents(paidCents),
            payments: [...s.payments, { eventId, amountZar: amount, paidAtMs: nowMs }],
            status: full ? ('paid' as const) : s.status,
            paidAtMs: full ? nowMs : s.paidAtMs,
            ...(params.sourceBank ? { sourceBank: params.sourceBank } : {}),
          }
    )
    const summary = summarizeJourney(slots, j.totalZar, j.unplacedZar)
    const flags: JourneyFlag[] = [...j.flags]
    t.update(ref, {
      slots,
      flags,
      matchedEventIds: [...j.matchedEventIds, eventId],
      paidZar: summary.paidZar,
      complete: summary.complete,
      completedAtMs: summary.complete ? j.completedAtMs ?? nowMs : null,
      nextSlotAtMs: summary.nextSlotAtMs,
      nextPlannedAtMs: summary.nextPlannedAtMs,
      releaseNextAtMs: releaseNextAtFor(slots),
      payoutBankTag: j.payoutBankTag || bankTagFor(beneficiary),
      updatedAtMs: nowMs,
    })
    if (full) {
      t.set(
        db().collection(PAYOUT_RELEASE_INSTRUCTIONS).doc(instructionId(j.journeyId, slot.id, slot.plannedAtMs)),
        { status: 'confirmed', confirmedAtMs: nowMs, confirmedBy: params.actorUid },
        { merge: true }
      )
    }
    return {
      ok: true,
      journeyId: j.journeyId,
      slotId: slot.id,
      amountZar: amount,
      eventId,
      slotPaid: full,
      journeyComplete: summary.complete,
    }
  })

  // The payout is committed. Queue its SMS (exactly once per payout event; a failure
  // here can never undo or delay the payout).
  if (result.ok) {
    await enqueuePayoutPaidSms({ userId: preJ.userId, eventId: result.eventId })
    try {
      const { recordCustomerPaidFromPayout } = await import('../belief/recordProduction')
      const paidSlot = preJ.slots.find((slot) => slot.id === result.slotId)
      await recordCustomerPaidFromPayout({
        userId: preJ.userId,
        eventId: result.eventId,
        amountZar: result.amountZar,
        paidAtMs: Date.now(),
        paymentReference: preJ.paymentReference,
        promisedAtMs: paidSlot?.originalPlannedAtMs ?? paidSlot?.plannedAtMs ?? null,
      })
    } catch (error) {
      const { countRecordSaveFailure } = await import('../belief/paymentClocks')
      await countRecordSaveFailure('customerPayoutClock')
      functions.logger.warn('[payoutJourneyLive] customer paid clock skipped', {
        error: error instanceof Error ? error.message : String(error),
      })
    }
  }
  return result
}

// ─────────────────────────────────────────────────────────────────────────────
// Ops callables (release desk)
// ─────────────────────────────────────────────────────────────────────────────

function requireOps(context: functions.https.CallableContext): string {
  if (!context.auth?.uid) throw new functions.https.HttpsError('unauthenticated', 'Login required')
  if (!isOpsUid(context.auth.uid)) throw new functions.https.HttpsError('permission-denied', 'Ops only')
  return context.auth.uid
}

export const ops_listJourneyReleases = functions
  .region('us-central1')
  .https.onCall(async (_data, context) => {
    requireOps(context)
    const snap = await db()
      .collection(PAYOUT_RELEASE_INSTRUCTIONS)
      .where('status', '==', 'pending')
      .limit(200)
      .get()
    const rows = snap.docs
      .map((d) => d.data() as ReleaseInstruction)
      .sort((a, b) => a.plannedAtMs - b.plannedAtMs)
    const last = (await db().doc(LAST_SOURCE_BANK_DOC).get()).data()
    return {
      releases: rows,
      nowMs: Date.now(),
      sourceBanks: ROUTE_SOURCE_BANK_KEYS,
      lastSourceBank: parseRouteSourceBank(last?.bank),
    }
  })

export const ops_confirmJourneySlotSent = functions
  .region('us-central1')
  .https.onCall(async (data, context) => {
    const actor = requireOps(context)
    const journeyId = typeof data?.journeyId === 'string' ? data.journeyId : ''
    const slotId = typeof data?.slotId === 'string' ? data.slotId : ''
    if (!journeyId || !slotId) {
      throw new functions.https.HttpsError('invalid-argument', 'journeyId and slotId required')
    }
    const amountZar = typeof data?.amountZar === 'number' ? data.amountZar : undefined
    const bankReference = typeof data?.bankReference === 'string' ? data.bankReference : undefined
    // Optional. Anything not on the list is refused rather than stored.
    const rawBank = typeof data?.sourceBank === 'string' ? data.sourceBank.trim() : ''
    const sourceBank = rawBank ? parseRouteSourceBank(rawBank) : null
    if (rawBank && !sourceBank) {
      throw new functions.https.HttpsError('invalid-argument', 'Unknown source bank')
    }
    const res = await confirmJourneySlotSent({
      journeyId,
      slotId,
      actorUid: actor,
      amountZar,
      bankReference,
      sourceBank,
    })
    // Remember it so the next confirmation is prefilled. Never blocks the confirmation.
    if (res.ok && sourceBank) {
      await db()
        .doc(LAST_SOURCE_BANK_DOC)
        .set({ bank: sourceBank, by: actor, atMs: Date.now() }, { merge: true })
        .catch((err) => functions.logger.warn('[ops_confirmJourneySlotSent] last bank not saved', err))
    }
    return res
  })

/**
 * Ops-only: turn the payout journey on/off for one user (default: the caller).
 * Only switched-on users follow the journey; everyone else stays on the current flow.
 */
export const ops_setPayoutJourneySwitch = functions
  .region('us-central1')
  .https.onCall(async (data, context) => {
    const actor = requireOps(context)
    const enabled = data?.enabled === true
    let userId = typeof data?.userId === 'string' && data.userId.trim() ? data.userId.trim() : ''
    const handle =
      typeof data?.handle === 'string' ? data.handle.trim().replace(/^@/, '').toLowerCase() : ''
    if (!userId && handle) {
      const byHandle = await db().collection('users').where('handle', '==', handle).limit(2).get()
      if (byHandle.size !== 1) {
        throw new functions.https.HttpsError('not-found', `No single user with handle "${handle}"`)
      }
      userId = byHandle.docs[0]!.id
    }
    if (!userId) userId = actor
    const userSnap = await db().collection('users').doc(userId).get()
    if (!userSnap.exists) throw new functions.https.HttpsError('not-found', 'No such user')
    await db()
      .collection('payoutJourneySwitch')
      .doc(userId)
      .set({ enabled, setBy: actor, updatedAtMs: Date.now() }, { merge: true })
    return { ok: true, userId, handle: String(userSnap.data()?.handle || ''), enabled }
  })

/** Ops can run the tick on demand (testing / catch-up). */
export const ops_runJourneyReleaseTick = functions
  .region('us-central1')
  .https.onCall(async (_data, context) => {
    requireOps(context)
    return runJourneyReleaseTick()
  })
