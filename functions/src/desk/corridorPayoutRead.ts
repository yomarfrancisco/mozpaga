/**
 * Corridor read payload for MCP get_rates / get_payments.
 * Landing times come from each payment's payout journey — not a desk-wide cut-off.
 */
import { sastParts } from '../routing/routingTime'
import {
  PAYOUT_BUDGETS,
  PAYOUT_JOURNEYS,
  roundMajor,
  type PayoutJourney,
} from '../treasury/payoutJourney'
import {
  CYCLE_MS,
  DAILY_PAYOUT_BUDGET_ZAR,
  IMMEDIATE_PAYOUT_CAP_ZAR,
  PAYOUT_RELEASE_TIMES_SAST,
  cycleKeyAt,
  cycleStartMs,
  type JourneySlot,
} from '../treasury/payoutJourneyPlan'

const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

/** e.g. "Thu 18 Dec 09:00 SAST" */
export function formatPayoutWhenLabel(ms: number): string | null {
  if (!Number.isFinite(ms) || ms <= 0) return null
  const p = sastParts(ms)
  return `${WD[p.weekday]} ${pad2(p.day)} ${MON[p.month - 1]} ${pad2(p.hour)}:${pad2(p.minute)} SAST`
}

export function payoutRulesPayload() {
  return {
    immediateCapZar: IMMEDIATE_PAYOUT_CAP_ZAR,
    immediateRule:
      'Up to and including R10 000 in one payout is paid immediately. Amounts above that pay R10 000 immediately; the rest is paid in parts at the release times.',
    releaseTimesSast: [...PAYOUT_RELEASE_TIMES_SAST],
    dailyBudgetZar: DAILY_PAYOUT_BUDGET_ZAR,
    cycle: '09:00–09:00 SAST',
    budgetRule:
      'R10m per 09:00–09:00 SAST cycle, committed when a pay-in is accepted, first come first served. Any overflow rolls to the next cycle.',
    landingRule:
      'When a payment lands is on that payment’s journey (get_payments.journeys / slots), not a desk-wide cut-off.',
  }
}

export function serializeJourneySlot(slot: JourneySlot) {
  return {
    id: slot.id,
    kind: slot.kind,
    status: slot.status,
    amountZar: roundMajor(Number(slot.plannedAmountZar) || 0),
    paidZar: roundMajor(Number(slot.paidAmountZar) || 0),
    atMs: slot.plannedAtMs,
    atLabel: formatPayoutWhenLabel(slot.plannedAtMs),
    paidAtMs: slot.paidAtMs,
    paidAtLabel: slot.paidAtMs ? formatPayoutWhenLabel(slot.paidAtMs) : null,
  }
}

export function serializeJourney(j: PayoutJourney) {
  const totalZar = roundMajor(Number(j.totalZar) || 0)
  const paidZar = roundMajor(Number(j.paidZar) || 0)
  const remainingZar = roundMajor(Math.max(0, totalZar - paidZar))
  const nextLandingAtMs = j.complete ? null : j.nextSlotAtMs ?? null
  return {
    journeyId: j.journeyId,
    paymentReference: j.paymentReference,
    acceptedAtMs: j.acceptedAtMs,
    acceptedAtLabel: formatPayoutWhenLabel(j.acceptedAtMs),
    mznAccepted: roundMajor(Number(j.mznAccepted) || 0),
    sellRate: Number(j.sellRate) || 0,
    totalZar,
    immediateZar: roundMajor(Number(j.immediateZar) || 0),
    paidZar,
    remainingZar,
    complete: Boolean(j.complete),
    nextLandingAtMs,
    nextLandingLabel: nextLandingAtMs ? formatPayoutWhenLabel(nextLandingAtMs) : null,
    payoutBankTag: j.payoutBankTag || null,
    slots: Array.isArray(j.slots) ? j.slots.map(serializeJourneySlot) : [],
  }
}

export async function loadJourneyRecordsForUser(db: FirebaseFirestore.Firestore, uid: string) {
  const snap = await db.collection(PAYOUT_JOURNEYS).where('userId', '==', uid).limit(25).get()
  const rows = snap.docs.map((d) => d.data() as PayoutJourney)
  rows.sort((a, b) => (Number(b.acceptedAtMs) || 0) - (Number(a.acceptedAtMs) || 0))
  return rows
}

export async function loadJourneysForUser(db: FirebaseFirestore.Firestore, uid: string) {
  return (await loadJourneyRecordsForUser(db, uid)).map(serializeJourney)
}

export async function loadCycleBudget(db: FirebaseFirestore.Firestore, nowMs: number) {
  const start = cycleStartMs(nowMs)
  const cycleKey = cycleKeyAt(nowMs)
  const snap = await db.collection(PAYOUT_BUDGETS).doc(cycleKey).get()
  const d = snap.data() || {}
  const budgetZar =
    Number(d.budgetZar) > 0 ? Number(d.budgetZar) : DAILY_PAYOUT_BUDGET_ZAR
  const committedZar = roundMajor(Number(d.committedZar) || 0)
  return {
    cycleKey,
    cycleStartAtMs: start,
    cycleEndAtMs: start + CYCLE_MS,
    cycleStartLabel: formatPayoutWhenLabel(start),
    cycleEndLabel: formatPayoutWhenLabel(start + CYCLE_MS),
    budgetZar,
    committedZar,
    remainingZar: roundMajor(Math.max(0, budgetZar - committedZar)),
    meaning:
      'R10m per 09:00–09:00 SAST cycle, committed at acceptance, first come first served. Overflow rolls to the next cycle.',
  }
}
