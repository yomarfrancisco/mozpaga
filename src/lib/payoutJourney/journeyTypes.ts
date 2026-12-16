/**
 * Client view of the backend payout journey (`payoutJourneys/{ref}`).
 * The desk stream for switched-on users is rendered ONLY from this record.
 */

export type JourneySlotStatus = 'planned' | 'due' | 'paid' | 'moved' | 'failed'

export type JourneySlotPayment = {
  eventId: string
  amountZar: number
  paidAtMs: number
}

export type JourneySlotMove = {
  fromMs: number
  toMs: number
  atMs: number
  eventId: string
}

export type JourneySlot = {
  id: string
  kind: 'immediate' | 'slot'
  index: number
  plannedAtMs: number
  originalPlannedAtMs: number
  plannedAmountZar: number
  status: JourneySlotStatus
  paidAmountZar: number
  paidAtMs: number | null
  payments: JourneySlotPayment[]
  moves: JourneySlotMove[]
}

export type PayoutJourney = {
  journeyId: string
  userId: string
  mode: 'record' | 'live'
  paymentReference: string | null
  acceptedAtMs: number
  totalZar: number
  immediateZar: number
  unplacedZar: number
  slots: JourneySlot[]
  paidZar: number
  complete: boolean
  completedAtMs: number | null
  /** Real bank we pay, e.g. "FNB ··5678". Null until the record has one. */
  payoutBankTag: string | null
}

/** Normalise a Firestore doc into the client shape (tolerates missing fields). */
export function journeyFromDoc(id: string, data: Record<string, unknown>): PayoutJourney {
  const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d)
  const slotsRaw = Array.isArray(data.slots) ? (data.slots as Record<string, unknown>[]) : []
  return {
    journeyId: String(data.journeyId || id),
    userId: String(data.userId || ''),
    mode: data.mode === 'live' ? 'live' : 'record',
    paymentReference:
      typeof data.paymentReference === 'string' && data.paymentReference ? data.paymentReference : null,
    acceptedAtMs: num(data.acceptedAtMs),
    totalZar: num(data.totalZar),
    immediateZar: num(data.immediateZar),
    unplacedZar: num(data.unplacedZar),
    slots: slotsRaw.map((s) => ({
      id: String(s.id || ''),
      kind: s.kind === 'immediate' ? 'immediate' : 'slot',
      index: num(s.index),
      plannedAtMs: num(s.plannedAtMs),
      originalPlannedAtMs: num(s.originalPlannedAtMs, num(s.plannedAtMs)),
      plannedAmountZar: num(s.plannedAmountZar),
      status: (['planned', 'due', 'paid', 'moved', 'failed'] as const).includes(
        s.status as JourneySlotStatus
      )
        ? (s.status as JourneySlotStatus)
        : 'planned',
      paidAmountZar: num(s.paidAmountZar),
      paidAtMs: typeof s.paidAtMs === 'number' ? s.paidAtMs : null,
      payments: Array.isArray(s.payments) ? (s.payments as JourneySlotPayment[]) : [],
      moves: Array.isArray(s.moves) ? (s.moves as JourneySlotMove[]) : [],
    })),
    paidZar: num(data.paidZar),
    complete: data.complete === true,
    completedAtMs: typeof data.completedAtMs === 'number' ? data.completedAtMs : null,
    payoutBankTag:
      typeof data.payoutBankTag === 'string' && data.payoutBankTag.trim() ? data.payoutBankTag.trim() : null,
  }
}

/**
 * The journey a paid-out post belongs to. Exact match first (the journey's own
 * record of that payout event), then the same payment reference. No guessing:
 * returns null when neither matches. Callers check `mode`: only `live` journeys
 * drive what the user sees; `record` journeys are the shadow record of a pay-in that
 * finished on the earlier flow.
 */
export function findJourneyForPayout(
  journeys: PayoutJourney[],
  payout: { id: string; paymentReference?: string | null; paidAtMs?: number | null }
): PayoutJourney | null {
  const byEvent = journeys.find((j) => j.slots.some((s) => s.payments.some((p) => p.eventId === payout.id)))
  if (byEvent) return byEvent
  const ref = String(payout.paymentReference || '').trim()
  if (!ref) return null
  const sameRef = journeys
    .filter((j) => j.paymentReference === ref)
    .sort((a, b) => a.acceptedAtMs - b.acceptedAtMs)
  if (!sameRef.length) return null
  const at = payout.paidAtMs ?? Number.POSITIVE_INFINITY
  // Latest journey accepted before this payout landed.
  const before = sameRef.filter((j) => j.acceptedAtMs <= at + 60_000)
  return (before.length ? before[before.length - 1] : sameRef[0]) ?? null
}
