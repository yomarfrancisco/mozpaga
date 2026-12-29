/**
 * Cursor-based settlement event feed derived from payout journey records.
 * Read-only. Does not invent due times, proofs, or routing decisions.
 */

import { sastParts } from '@/lib/routing/routingTime'

export const SETTLEMENT_EVENT_DEFAULT_LIMIT = 20
export const SETTLEMENT_EVENT_MAX_LIMIT = 50

export type SettlementEventType =
  | 'journey.accepted'
  | 'slot.paid'
  | 'slot.moved'
  | 'journey.completed'

export type SettlementEvent = {
  id: string
  type: SettlementEventType
  atMs: number
  atLabel: string | null
  journeyId: string
  paymentReference: string | null
  partNo: number | null
  slotId: string | null
  amountZar: number | null
  paidZar: number | null
  status: string | null
  fromMs: number | null
  toMs: number | null
  fromLabel: string | null
  toLabel: string | null
}

export type SettlementJourneyInput = {
  journeyId: string
  paymentReference?: string | null
  acceptedAtMs: number
  complete?: boolean
  completedAtMs?: number | null
  slots?: Array<{
    id: string
    index?: number
    originalPlannedAtMs?: number
    plannedAtMs?: number
    atMs?: number
    plannedAmountZar?: number
    amountZar?: number
    paidAmountZar?: number
    paidZar?: number
    status?: string
    paidAtMs?: number | null
    payments?: Array<{ eventId?: string; amountZar?: number; paidAtMs?: number }>
    moves?: Array<{ eventId?: string; fromMs?: number; toMs?: number; atMs?: number }>
  }>
}

export type SettlementEventsQuery = {
  cursor?: unknown
  limit?: unknown
  paymentReference?: unknown
  payment_reference?: unknown
}

export type SettlementEventsPage = {
  ok: true
  events: SettlementEvent[]
  nextCursor: string | null
  latestCursor: string | null
  hasMore: boolean
  note: string
}

const FEED_NOTE =
  'Events are derived from this pairing’s payout journeys. They are not webhooks. Start each poll with no cursor, then pass nextCursor while hasMore is true. Keep the event ids you have already handled. get_payments remains the current snapshot. These events do not include a proof identifier.'

const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

function formatPayoutWhenLabel(ms: number): string | null {
  if (!Number.isFinite(ms) || ms <= 0) return null
  const p = sastParts(ms)
  return `${WD[p.weekday]} ${pad2(p.day)} ${MON[p.month - 1]} ${pad2(p.hour)}:${pad2(p.minute)} SAST`
}

function roundMajor(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100
}

function slotAmount(slot: NonNullable<SettlementJourneyInput['slots']>[number]): number {
  return roundMajor(Number(slot.plannedAmountZar ?? slot.amountZar) || 0)
}

function slotPaid(slot: NonNullable<SettlementJourneyInput['slots']>[number]): number {
  return roundMajor(Number(slot.paidAmountZar ?? slot.paidZar) || 0)
}

function partNumbers(slots: NonNullable<SettlementJourneyInput['slots']>): Map<string, number> {
  const ordered = [...slots].sort((a, b) => {
    const aAt = Number(a.originalPlannedAtMs ?? a.plannedAtMs ?? a.atMs) || 0
    const bAt = Number(b.originalPlannedAtMs ?? b.plannedAtMs ?? b.atMs) || 0
    return aAt - bAt || (Number(a.index) || 0) - (Number(b.index) || 0)
  })
  return new Map(ordered.map((slot, index) => [slot.id, index + 1]))
}

const TYPE_ORDER: Record<SettlementEventType, number> = {
  'journey.accepted': 0,
  'slot.paid': 1,
  'slot.moved': 2,
  'journey.completed': 3,
}

function compareEvents(a: SettlementEvent, b: SettlementEvent): number {
  return a.atMs - b.atMs || TYPE_ORDER[a.type] - TYPE_ORDER[b.type] || a.id.localeCompare(b.id)
}

export function settlementEventsFromJourneys(journeys: SettlementJourneyInput[]): SettlementEvent[] {
  const events: SettlementEvent[] = []
  for (const journey of journeys) {
    const journeyId = String(journey.journeyId || journey.paymentReference || '')
    if (!journeyId) continue
    const paymentReference =
      typeof journey.paymentReference === 'string' && journey.paymentReference
        ? journey.paymentReference
        : journeyId
    const acceptedAtMs = Number(journey.acceptedAtMs) || 0
    if (acceptedAtMs > 0) {
      events.push({
        id: `journey.accepted:${journeyId}`,
        type: 'journey.accepted',
        atMs: acceptedAtMs,
        atLabel: formatPayoutWhenLabel(acceptedAtMs),
        journeyId,
        paymentReference,
        partNo: null,
        slotId: null,
        amountZar: null,
        paidZar: null,
        status: null,
        fromMs: null,
        toMs: null,
        fromLabel: null,
        toLabel: null,
      })
    }

    const slots = Array.isArray(journey.slots) ? journey.slots : []
    const parts = partNumbers(slots)
    for (const slot of slots) {
      const slotId = String(slot.id || '')
      if (!slotId) continue
      const partNo = parts.get(slotId) || null
      const payments = Array.isArray(slot.payments) ? slot.payments : []
      if (payments.length) {
        for (const payment of payments) {
          const atMs = Number(payment.paidAtMs) || 0
          if (atMs <= 0) continue
          const paymentId = String(payment.eventId || atMs)
          events.push({
            id: `slot.paid:${slotId}:${paymentId}`,
            type: 'slot.paid',
            atMs,
            atLabel: formatPayoutWhenLabel(atMs),
            journeyId,
            paymentReference,
            partNo,
            slotId,
            amountZar: slotAmount(slot),
            paidZar: roundMajor(Number(payment.amountZar) || 0),
            status: slot.status || null,
            fromMs: null,
            toMs: null,
            fromLabel: null,
            toLabel: null,
          })
        }
      } else if (slot.status === 'paid' && Number(slot.paidAtMs) > 0) {
        const atMs = Number(slot.paidAtMs)
        events.push({
          id: `slot.paid:${slotId}:${atMs}`,
          type: 'slot.paid',
          atMs,
          atLabel: formatPayoutWhenLabel(atMs),
          journeyId,
          paymentReference,
          partNo,
          slotId,
          amountZar: slotAmount(slot),
          paidZar: slotPaid(slot),
          status: 'paid',
          fromMs: null,
          toMs: null,
          fromLabel: null,
          toLabel: null,
        })
      }

      const moves = Array.isArray(slot.moves) ? slot.moves : []
      for (const move of moves) {
        const atMs = Number(move.atMs) || 0
        if (atMs <= 0) continue
        const fromMs = Number(move.fromMs) || null
        const toMs = Number(move.toMs) || null
        const moveId = String(move.eventId || atMs)
        events.push({
          id: `slot.moved:${slotId}:${moveId}`,
          type: 'slot.moved',
          atMs,
          atLabel: formatPayoutWhenLabel(atMs),
          journeyId,
          paymentReference,
          partNo,
          slotId,
          amountZar: slotAmount(slot),
          paidZar: slotPaid(slot),
          status: slot.status || 'moved',
          fromMs,
          toMs,
          fromLabel: fromMs ? formatPayoutWhenLabel(fromMs) : null,
          toLabel: toMs ? formatPayoutWhenLabel(toMs) : null,
        })
      }
    }

    const completedAtMs = Number(journey.completedAtMs) || 0
    if (journey.complete && completedAtMs > 0) {
      events.push({
        id: `journey.completed:${journeyId}`,
        type: 'journey.completed',
        atMs: completedAtMs,
        atLabel: formatPayoutWhenLabel(completedAtMs),
        journeyId,
        paymentReference,
        partNo: null,
        slotId: null,
        amountZar: null,
        paidZar: null,
        status: null,
        fromMs: null,
        toMs: null,
        fromLabel: null,
        toLabel: null,
      })
    }
  }
  return events.sort(compareEvents)
}

export function encodeSettlementCursor(
  event: Pick<SettlementEvent, 'atMs' | 'type' | 'id'>,
): string {
  return Buffer.from(
    JSON.stringify({ v: 1, atMs: event.atMs, type: event.type, id: event.id }),
    'utf8',
  ).toString('base64url')
}

export function decodeSettlementCursor(
  cursor: string,
): { atMs: number; type: SettlementEventType; id: string } | null {
  try {
    const parsed = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) as {
      v?: unknown
      atMs?: unknown
      type?: unknown
      id?: unknown
    }
    if (parsed?.v !== 1) return null
    const atMs = Number(parsed.atMs)
    const id = typeof parsed.id === 'string' ? parsed.id : ''
    const type = parsed.type
    if (!Number.isFinite(atMs) || atMs <= 0 || !id) return null
    if (type !== 'journey.accepted' && type !== 'slot.paid' && type !== 'slot.moved' && type !== 'journey.completed') {
      return null
    }
    return { atMs, type, id }
  } catch {
    return null
  }
}

export function parseSettlementEventsQuery(body: SettlementEventsQuery):
  | { ok: true; cursor: { atMs: number; type: SettlementEventType; id: string } | null; limit: number; paymentReference: string | null }
  | { ok: false; error: string } {
  const rawLimit = body.limit
  let limit = SETTLEMENT_EVENT_DEFAULT_LIMIT
  if (rawLimit != null && rawLimit !== '') {
    const parsed = Number(rawLimit)
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > SETTLEMENT_EVENT_MAX_LIMIT) {
      return { ok: false, error: 'limit must be an integer from 1 to 50' }
    }
    limit = parsed
  }

  const rawCursor = body.cursor
  let cursor: { atMs: number; type: SettlementEventType; id: string } | null = null
  if (rawCursor != null && rawCursor !== '') {
    if (typeof rawCursor !== 'string') return { ok: false, error: 'cursor is invalid' }
    cursor = decodeSettlementCursor(rawCursor)
    if (!cursor) return { ok: false, error: 'cursor is invalid' }
  }

  const paymentReference = String(body.paymentReference || body.payment_reference || '').trim()
  return {
    ok: true,
    cursor,
    limit,
    paymentReference: paymentReference || null,
  }
}

function isAfterCursor(
  event: SettlementEvent,
  cursor: { atMs: number; type: SettlementEventType; id: string },
): boolean {
  return compareEvents(event, cursor as SettlementEvent) > 0
}

export function pageSettlementEvents(
  events: SettlementEvent[],
  query: {
    cursor: { atMs: number; type: SettlementEventType; id: string } | null
    limit: number
    paymentReference: string | null
  },
): SettlementEventsPage {
  const filtered = query.paymentReference
    ? events.filter((event) => event.paymentReference === query.paymentReference)
    : events
  const remaining = query.cursor ? filtered.filter((event) => isAfterCursor(event, query.cursor!)) : filtered
  const page = remaining.slice(0, query.limit)
  const lastPage = page[page.length - 1] || null
  const lastFiltered = filtered[filtered.length - 1] || null
  return {
    ok: true,
    events: page,
    nextCursor: remaining.length > page.length && lastPage ? encodeSettlementCursor(lastPage) : null,
    latestCursor: lastFiltered
      ? encodeSettlementCursor(lastFiltered)
      : query.cursor
        ? encodeSettlementCursor(query.cursor)
        : null,
    hasMore: remaining.length > page.length,
    note: FEED_NOTE,
  }
}

export function assembleSettlementEvents(
  journeys: SettlementJourneyInput[],
  body: SettlementEventsQuery,
): { status: number; json: Record<string, unknown> } {
  const parsed = parseSettlementEventsQuery(body)
  if (!parsed.ok) return { status: 400, json: { error: parsed.error } }
  return {
    status: 200,
    json: pageSettlementEvents(settlementEventsFromJourneys(journeys), parsed),
  }
}
