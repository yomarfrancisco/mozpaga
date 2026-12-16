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
  /** Bank the rand was sent from, recorded by ops when the slot was confirmed sent. */
  sourceBank: string | null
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
  /** Bank key the pay-in landed at (e.g. 'MOZA'). Null on older records (all Moza). */
  payInBank: string | null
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
      sourceBank: typeof s.sourceBank === 'string' && s.sourceBank ? s.sourceBank : null,
    })),
    paidZar: num(data.paidZar),
    complete: data.complete === true,
    completedAtMs: typeof data.completedAtMs === 'number' ? data.completedAtMs : null,
    payoutBankTag:
      typeof data.payoutBankTag === 'string' && data.payoutBankTag.trim() ? data.payoutBankTag.trim() : null,
    payInBank: typeof data.payInBank === 'string' && data.payInBank.trim() ? data.payInBank.trim() : null,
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

/** Events a live journey owns after its first payment: later parts, reroutes, completion. */
const MEMBER_ACTIONS = new Set([
  'daily_liquid_zar_payout',
  'part_rerouted',
  'part_estimate_updated',
  'payout_complete',
])

export type JourneyRole = {
  journey: PayoutJourney
  /** `host` = the immediate paid post (stream hangs under it); `member` = lives in that stream. */
  role: 'host' | 'member'
}

type RoleItem = {
  id: string
  routingAction?: string
  journeyId?: string
  paymentReference?: string | null
  payoutPaidAtMs?: number
  createdAt?: number
}

/**
 * Which live journey (if any) owns a feed event. Decided from the journey record —
 * never from the payment reference alone, because one user reuses one reference for
 * every pay-in. Returns null for anything on the earlier flow.
 */
export function journeyRoleFor(journeys: PayoutJourney[], item: RoleItem): JourneyRole | null {
  if (!journeys.length) return null
  const action = item.routingAction || ''
  if (item.journeyId && MEMBER_ACTIONS.has(action)) {
    const j = journeys.find((x) => x.journeyId === item.journeyId && x.mode === 'live')
    return j ? { journey: j, role: 'member' } : null
  }
  if (action === 'payout_confirmed') {
    const paidAt =
      typeof item.payoutPaidAtMs === 'number' && item.payoutPaidAtMs > 0
        ? item.payoutPaidAtMs
        : item.createdAt ?? null
    const j = findJourneyForPayout(journeys, {
      id: item.id,
      paymentReference: item.paymentReference,
      paidAtMs: paidAt,
    })
    return j && j.mode === 'live' ? { journey: j, role: 'host' } : null
  }
  if (action === 'daily_liquid_zar_payout') {
    const j = journeys.find(
      (x) =>
        x.mode === 'live' &&
        x.slots.some((s) => s.kind === 'slot' && s.payments.some((p) => p.eventId === item.id))
    )
    return j ? { journey: j, role: 'member' } : null
  }
  return null
}

/**
 * The record may lag the paid post by a moment. The paid post IS the immediate payment,
 * so until the record shows it, treat the immediate part as paid at the post's own time.
 */
export function journeyWithHostPaid(
  journey: PayoutJourney,
  host: { id: string; paidAtMs: number; amountZar?: number }
): PayoutJourney {
  const imm = journey.slots.find((s) => s.kind === 'immediate')
  if (!imm || (imm.status === 'paid' && imm.paidAtMs != null)) return journey
  const amount = host.amountZar && host.amountZar > 0 ? host.amountZar : imm.plannedAmountZar
  return {
    ...journey,
    slots: journey.slots.map((s) =>
      s.id === imm.id
        ? {
            ...s,
            status: 'paid' as const,
            paidAmountZar: amount,
            paidAtMs: host.paidAtMs,
            payments: s.payments.length
              ? s.payments
              : [{ eventId: host.id, amountZar: amount, paidAtMs: host.paidAtMs }],
          }
        : s
    ),
  }
}
