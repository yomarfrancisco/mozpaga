/**
 * Desk stream for switched-on users — rendered ONLY from the payout journey record.
 *
 *  - Part 1 (the immediate paid post + celebration) is the paid-out message itself.
 *  - After it: one plan card, then one card per REAL event (a part paid, a part moved),
 *    then "all paid" when every slot is paid.
 *  - A slot is shown paid only if the record says it was paid (with the time it was
 *    paid) — never because its planned time has passed.
 *  - Nothing is invented: no estimated times, no synthetic reroutes, no fallback
 *    schedule. If the pay-in has no journey yet, the stream says it is planning.
 *  - Bank logos appear only when the record has a real bank.
 */

import { formatDeskMajorZar } from '@/lib/desk/deskMoneyFormat'
import { sastParts } from '@/lib/routing/routingTime'
import { partRoute } from './partRoute'
import {
  clockHm,
  payoutBankSrc,
  dayBucketLabel,
  formatDurationShort,
  formatEarlyOrLate,
  formatWholeHoursLeft,
  weekdayClock,
  type MultipartRowStatus,
  type MultipartStreamCard,
  type MultipartStreamGroup,
  type MultipartStreamRow,
} from '@/lib/notifications/multipartPayoutStream'
import type { JourneySlot, PayoutJourney } from './journeyTypes'

const WD_ORDER = ['Yesterday', 'Today', 'Tomorrow', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MAX_ROWS = 4
const PAY_EPS = 0.004

/** Logo of the user's payout bank, only where the record has one. */
export function journeyPayoutBankSrc(journey: PayoutJourney): string | undefined {
  return payoutBankSrc(journey.payoutBankTag)
}

type SlotView = {
  slot: JourneySlot
  /** Part number in the original plan order (1 = the immediate part). */
  part: number
  paid: boolean
  /** When it is planned to go (after any moves up to `t`), or when it was paid. */
  atMs: number
  paidAmountZar: number
}

function partOrder(journey: PayoutJourney): Map<string, number> {
  const ordered = [...journey.slots].sort(
    (a, b) => a.originalPlannedAtMs - b.originalPlannedAtMs || a.index - b.index
  )
  return new Map(ordered.map((s, i) => [s.id, i + 1] as const))
}

/** The record as it stood at time `t` — replayed from payments and moves. */
function viewsAt(journey: PayoutJourney, t: number): SlotView[] {
  const order = partOrder(journey)
  return journey.slots
    .map((slot) => {
      const paidNow = slot.payments.filter((p) => p.paidAtMs <= t)
      const paidAmountZar = paidNow.reduce((s, p) => s + p.amountZar, 0)
      const fullyPaid =
        slot.status === 'paid' &&
        slot.paidAtMs != null &&
        slot.paidAtMs <= t &&
        paidAmountZar >= slot.plannedAmountZar - PAY_EPS
      const moves = slot.moves.filter((m) => m.atMs <= t)
      const plannedAt = moves.length ? moves[moves.length - 1]!.toMs : slot.originalPlannedAtMs
      return {
        slot,
        part: order.get(slot.id) || slot.index + 1,
        paid: fullyPaid,
        atMs: fullyPaid ? (slot.paidAtMs as number) : plannedAt,
        paidAmountZar,
      }
    })
    .sort((a, b) => a.atMs - b.atMs || a.part - b.part)
}

function rowFor(view: SlotView, t: number, destSrc: string | undefined): MultipartStreamRow {
  const remaining = Math.max(0, view.slot.plannedAmountZar - view.paidAmountZar)
  let status: MultipartRowStatus = 'pending'
  if (view.paid) status = 'paid'
  // Due and waiting on ops is "active" — it is never "paid" because the time passed.
  else if (view.atMs <= t) status = 'active'
  const route = partRoute({
    paid: view.paid,
    seed: view.slot.id,
    sourceBank: view.slot.sourceBank,
    destSrc,
  })
  return {
    status,
    timeLabel: clockHm(view.atMs),
    bankLogos: route.bankLogos,
    routePlus: route.routePlus,
    routeFaint: route.routeFaint,
    amountLabel: formatDeskMajorZar(view.paid ? view.slot.plannedAmountZar : remaining),
  }
}

// ─── Days ────────────────────────────────────────────────────────────────────
// A "day" is a budget cycle (09:00 → 09:00 SAST), the same unit the budget uses.

const DAY_MS = 86_400_000
const CYCLE_SHIFT_MS = 7 * 3_600_000 // 09:00 SAST = 07:00 UTC
const WD_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const
const WD_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const

const cycleOrdinal = (ms: number) => Math.floor((ms - CYCLE_SHIFT_MS) / DAY_MS)
const cycleStartOf = (ord: number) => ord * DAY_MS + CYCLE_SHIFT_MS
const dayShort = (ord: number) => WD_SHORT[sastParts(cycleStartOf(ord)).weekday]!
const dayLong = (ord: number) => WD_LONG[sastParts(cycleStartOf(ord)).weekday]!

type DaySpan = {
  firstOrd: number
  lastOrd: number
  /** The day the clock is in, kept inside the journey's days. */
  curOrd: number
  /** Effective day of each view: paid parts stay where they were paid; a part still to
   *  come that is already past its day waits in the current day. */
  ordOf: Map<string, number>
}

const daySpan = (journey: PayoutJourney, views: SlotView[], t: number): DaySpan => {
  const curRaw = cycleOrdinal(t)
  const ordOf = new Map<string, number>()
  for (const v of views) {
    const o = cycleOrdinal(v.atMs)
    ordOf.set(v.slot.id, v.paid ? o : Math.max(o, curRaw))
  }
  const firstOrd = Math.min(
    ...journey.slots.map((s) => cycleOrdinal(s.originalPlannedAtMs)),
    ...Array.from(ordOf.values())
  )
  const lastOrd = Math.max(...Array.from(ordOf.values()), firstOrd)
  return { firstOrd, lastOrd, curOrd: Math.min(lastOrd, Math.max(firstOrd, curRaw)), ordOf }
}

const isMultiDay = (span: DaySpan) => span.lastOrd > span.firstOrd

/** Multi-day record as it stood at `t`. */
function spanAt(journey: PayoutJourney, t: number): { views: SlotView[]; span: DaySpan } {
  const views = viewsAt(journey, t)
  return { views, span: daySpan(journey, views, t) }
}

const partsWord = (n: number) => `${n} part${n === 1 ? '' : 's'}`

function foldedRow(
  label: string,
  parts: number,
  totalZar: number,
  status: MultipartRowStatus
): MultipartStreamRow {
  return {
    status,
    timeLabel: label,
    foldParts: partsWord(parts),
    bankLogos: [],
    amountLabel: formatDeskMajorZar(totalZar),
  }
}

const landedIn = (views: SlotView[], span: DaySpan, ord: number) =>
  views
    .filter((v) => span.ordOf.get(v.slot.id) === ord)
    .reduce((sum, v) => sum + (v.paid ? v.slot.plannedAmountZar : v.paidAmountZar), 0)

/** One folded row per day, as it stands: earlier days ticked, later days still to come. */
function dayRows(views: SlotView[], span: DaySpan, ords: number[], status: MultipartRowStatus) {
  return ords.map((ord) => {
    const inDay = views.filter((v) => span.ordOf.get(v.slot.id) === ord)
    const total =
      status === 'paid'
        ? landedIn(views, span, ord)
        : inDay.reduce((sum, v) => sum + Math.max(0, v.slot.plannedAmountZar - v.paidAmountZar), 0)
    return foldedRow(dayShort(ord), inDay.length, total, status)
  })
}

function daysWithParts(views: SlotView[], span: DaySpan): number[] {
  return Array.from(new Set(views.map((v) => span.ordOf.get(v.slot.id)!))).sort((a, b) => a - b)
}

function groupsAt(journey: PayoutJourney, t: number): MultipartStreamGroup[] {
  const destSrc = journeyPayoutBankSrc(journey)
  const { views, span } = spanAt(journey, t)

  if (isMultiDay(span)) {
    const ords = daysWithParts(views, span)
    const past = ords.filter((o) => o < span.curOrd)
    const later = ords.filter((o) => o > span.curOrd)
    const today = views.filter((v) => span.ordOf.get(v.slot.id) === span.curOrd)
    const groups: MultipartStreamGroup[] = []
    if (past.length) groups.push({ label: 'Earlier', rows: dayRows(views, span, past, 'paid') })
    // The current day in full.
    if (today.length) groups.push({ label: 'Today', rows: today.map((v) => rowFor(v, t, destSrc)) })
    // Later days fold to one row each; no route tiles.
    if (later.length) groups.push({ label: 'Next', rows: dayRows(views, span, later, 'pending') })
    return groups
  }

  const paid = views.filter((v) => v.paid)
  const open = views.filter((v) => !v.paid)
  // Latest paid part, then what is still to come.
  const picked = [...paid.slice(-1), ...open].slice(0, MAX_ROWS)
  const byDay = new Map<string, MultipartStreamRow[]>()
  for (const v of picked) {
    const label = dayBucketLabel(v.atMs, t)
    const list = byDay.get(label) || []
    list.push(rowFor(v, t, destSrc))
    byDay.set(label, list)
  }
  return WD_ORDER.filter((k) => byDay.has(k)).map((label) => ({ label, rows: byDay.get(label)! }))
}

/** Multi-day wording for a card as of `t`: null for a pay-in that fits in one day. */
function dayCopy(journey: PayoutJourney, t: number) {
  const { views, span } = spanAt(journey, t)
  if (!isMultiDay(span)) return null
  const days = span.lastOrd - span.firstOrd + 1
  const dayNo = span.curOrd - span.firstOrd + 1
  const overview = `${journey.slots.length} parts over ${days} days.`
  if (dayNo < 2) return { overview, lead: null }
  const prev = span.curOrd - 1
  return {
    overview,
    lead: {
      title: `Day ${dayNo} is on its way.`,
      subtitle: `${dayLong(prev)}\u2019s ${formatDeskMajorZar(landedIn(views, span, prev))} landed.`,
    },
  }
}

/** When the last part lands, per the record at time `t` (last open slot, else the last paid). */
export function journeyLandsByMs(journey: PayoutJourney, t: number = Number.POSITIVE_INFINITY): number | null {
  const views = viewsAt(journey, t)
  if (!views.length) return null
  return Math.max(...views.map((v) => v.atMs))
}

function promiseMs(journey: PayoutJourney): number {
  return Math.max(...journey.slots.map((s) => s.originalPlannedAtMs), 0)
}

function startMs(journey: PayoutJourney): number {
  const imm = journey.slots.find((s) => s.kind === 'immediate')
  return imm?.paidAtMs ?? journey.acceptedAtMs
}

function timerAt(journey: PayoutJourney, t: number, snapshotMs: number) {
  const start = startMs(journey)
  const end = journeyLandsByMs(journey, snapshotMs) ?? start
  const left = end - t
  const span = Math.max(1, end - start)
  // Whole pay-in, not just today.
  const pct = Math.max(1, Math.min(99, Math.round((Math.max(0, t - start) / span) * 100)))
  // Beyond today (multi-day only): name the day and time instead of counting hours.
  if (isMultiDay(spanAt(journey, snapshotMs).span) && dayBucketLabel(end, t) !== 'Today') {
    return { label: 'All of it lands by', value: weekdayClock(end), pct }
  }
  return {
    label: 'All of it lands in',
    value: left <= 0 ? 'now' : formatWholeHoursLeft(left),
    pct,
  }
}

type JourneyEvent =
  | { type: 'paid'; atMs: number; slotId: string }
  /** A new day (09:00 budget cycle) has begun for a multi-day pay-in. */
  | { type: 'day'; atMs: number; ord: number }
  | { type: 'moved'; atMs: number; slotId: string; fromMs: number; toMs: number; eventId: string }

/** Real events after part 1: each part paid, each part moved. Nothing else. */
export function journeyEvents(journey: PayoutJourney): JourneyEvent[] {
  const events: JourneyEvent[] = []
  for (const slot of journey.slots) {
    if (slot.kind === 'immediate') continue
    for (const p of slot.payments) events.push({ type: 'paid', atMs: p.paidAtMs, slotId: slot.id })
    for (const m of slot.moves) {
      events.push({
        type: 'moved',
        atMs: m.atMs,
        slotId: slot.id,
        fromMs: m.fromMs,
        toMs: m.toMs,
        eventId: m.eventId,
      })
    }
  }
  return events.sort((a, b) => a.atMs - b.atMs)
}

/** Each 09:00 that has begun after the first day, while the pay-in still has parts on that day. */
function dayEvents(journey: PayoutJourney, nowMs: number): JourneyEvent[] {
  const first = spanAt(journey, startMs(journey)).span.firstOrd
  const out: JourneyEvent[] = []
  for (let ord = first + 1; cycleStartOf(ord) <= nowMs; ord++) {
    const at = cycleStartOf(ord)
    if (journey.complete && (journey.completedAtMs ?? Infinity) < at) break
    const { views, span } = spanAt(journey, at)
    // The day must exist in the record (a part is planned or was paid in it).
    if (!views.some((v) => span.ordOf.get(v.slot.id) === ord)) continue
    out.push({ type: 'day', atMs: at, ord })
    if (ord > first + 400) break
  }
  return out
}

export function buildPlanningCard(id: string): MultipartStreamCard {
  return {
    id: `planning-${id}`,
    kind: 'plan',
    title: 'Planning the rest.',
    subtitle: 'The times appear here as soon as they are set.',
    timerLabel: 'All of it lands in',
    timerValue: 'Planning',
    progressPct: 0,
    groups: [],
  }
}

export function buildJourneyStreamCards(
  journey: PayoutJourney,
  nowMs: number = Date.now()
): MultipartStreamCard[] {
  const total = journey.slots.length
  const events = [...journeyEvents(journey), ...dayEvents(journey, nowMs)].sort(
    // On a tie the new day opens first.
    (a, b) => a.atMs - b.atMs || (a.type === 'day' ? -1 : 0) - (b.type === 'day' ? -1 : 0)
  )
  const order = partOrder(journey)
  const cards: MultipartStreamCard[] = []
  const start = startMs(journey)
  const more = Math.max(0, total - 1)

  const lastIsLive = (i: number, count: number) => i === count - 1 && !journey.complete

  // Plan card — as of part 1.
  const planCount = 1 + events.length + (journey.complete ? 1 : 0)
  {
    const live = lastIsLive(0, planCount)
    const t = live ? nowMs : start
    const lands = journeyLandsByMs(journey, t)
    const timer = timerAt(journey, t, t)
    const day = lands ? dayBucketLabel(lands, t) : ''
    const landing = lands ? `${day === 'Today' ? '' : `${day} `}${clockHm(lands)}` : ''
    const copy = dayCopy(journey, t)
    cards.push({
      id: `plan-${journey.journeyId}`,
      kind: 'plan',
      title: 'Routing the rest.',
      subtitle:
        copy?.overview ??
        `${more} more part${more === 1 ? '' : 's'}${landing ? `, landing by ${landing}` : ''}.`,
      timerLabel: timer.label,
      timerValue: timer.value,
      progressPct: timer.pct,
      groups: groupsAt(journey, t),
    })
  }

  events.forEach((e, idx) => {
    const cardIndex = idx + 1
    const live = lastIsLive(cardIndex, planCount)
    const snap = e.atMs
    const t = live ? nowMs : snap
    const views = viewsAt(journey, snap)
    const landed = views.filter((v) => v.paid).length

    if (e.type === 'day') {
      const timer = timerAt(journey, t, snap)
      const copy = dayCopy(journey, snap)
      cards.push({
        id: `day-${journey.journeyId}-${e.ord}`,
        kind: 'progress',
        title: copy?.lead?.title ?? 'A new day begins.',
        subtitle: copy?.lead?.subtitle ?? '',
        timerLabel: timer.label,
        timerValue: timer.value,
        progressPct: timer.pct,
        groups: groupsAt(journey, snap),
      })
      return
    }

    if (e.type === 'paid') {
      // The payment that finishes the journey becomes the "all paid" card instead.
      if (landed >= total) return
      const next = views.find((v) => !v.paid)
      const part = next?.part ?? total
      const timer = timerAt(journey, t, snap)
      // Multi-day: "Day 2 is on its way." from the second day, else "N parts over D days."
      const copy = dayCopy(journey, snap)
      cards.push({
        id: `progress-${journey.journeyId}-${e.slotId}-${snap}`,
        kind: 'progress',
        title: copy?.lead?.title ?? `Part ${part} is on its way.`,
        subtitle: copy?.lead?.subtitle ?? copy?.overview ?? `${landed} of ${total} landed.`,
        timerLabel: timer.label,
        timerValue: timer.value,
        progressPct: timer.pct,
        groups: groupsAt(journey, snap),
      })
      return
    }

    const slot = journey.slots.find((s) => s.id === e.slotId)!
    const part = order.get(slot.id) || slot.index + 1
    const remaining = Math.max(
      0,
      slot.plannedAmountZar -
        slot.payments.filter((p) => p.paidAtMs <= snap).reduce((s, p) => s + p.amountZar, 0)
    )
    const amountLabel = formatDeskMajorZar(remaining)
    // A moved part is not paid yet: its expected route, faint.
    const route = partRoute({
      paid: false,
      seed: slot.id,
        destSrc: journeyPayoutBankSrc(journey),
    })
    const timer = timerAt(journey, t, snap)
    const past = e.toMs > promiseMs(journey) + 5 * 60_000
    cards.push({
      id: `reroute-${e.eventId || `${journey.journeyId}-${e.slotId}-${snap}`}`,
      kind: 'reroute',
      title: `Part ${part} moves to ${clockHm(e.toMs)}.`,
      subtitle: past ? 'Past the promised deadline.' : 'Still on time.',
      timerLabel: timer.label,
      timerValue: timer.value,
      progressPct: timer.pct,
      groups: [
        {
          label: dayBucketLabel(e.fromMs, snap),
          rows: [
            {
              status: 'moved',
              timeLabel: clockHm(e.fromMs),
              struckTimeLabel: clockHm(e.fromMs),
              bankLogos: route.bankLogos,
              routePlus: route.routePlus,
              routeFaint: route.routeFaint,
              amountLabel,
            },
          ],
        },
        {
          label: dayBucketLabel(e.toMs, snap),
          rows: [
            {
              status: 'pending',
              timeLabel: clockHm(e.toMs),
              bankLogos: route.bankLogos,
              routePlus: route.routePlus,
              routeFaint: route.routeFaint,
              amountLabel,
            },
          ],
        },
      ],
    })
  })

  if (journey.complete) {
    const finished = journey.completedAtMs ?? Math.max(...journey.slots.map((s) => s.paidAtMs ?? 0))
    const door = formatDurationShort(Math.max(60_000, finished - start))
    // Multi-day: one ticked row per day, and "N parts over D days · <day> <time>".
    const done = spanAt(journey, finished)
    const multi = isMultiDay(done.span)
    cards.push({
      id: `allpaid-${journey.journeyId}`,
      kind: 'all_paid',
      title: journey.totalZar > 0 ? `All ${formatDeskMajorZar(journey.totalZar)} paid.` : 'All paid.',
      subtitle: multi
        ? `${total} parts over ${done.span.lastOrd - done.span.firstOrd + 1} days · ${weekdayClock(finished)}`
        : `${total} parts in ${door} · ${weekdayClock(finished)}`,
      timerLabel: 'All of it landed',
      timerValue: formatEarlyOrLate(promiseMs(journey), finished),
      progressPct: 100,
      groups: multi
        ? [
            {
              label: 'By day',
              rows: dayRows(done.views, done.span, daysWithParts(done.views, done.span), 'paid'),
            },
          ]
        : [],
      proofsTotal: total,
    })
  }

  return cards
}

/** Part-1 celebration copy for journey users: real next time, or "planning". */
export function journeyPartOneMeta(
  journey: PayoutJourney | null,
  nowMs: number = Date.now()
): { celebrationLine: string; paidMetaLine: string; total: number | null } {
  if (!journey) {
    return { celebrationLine: 'Part 1 · planning the rest', paidMetaLine: 'Part 1 · planning the rest', total: null }
  }
  const total = journey.slots.length
  const views = viewsAt(journey, nowMs)
  // Part 1 is the immediate payment itself; "next" is the next open later part.
  const next = views.find((v) => !v.paid && v.slot.kind !== 'immediate')
  const celebrationLine = next
    ? `Part 1 of ${total} · next at ${clockHm(next.atMs)}`
    : `Part 1 of ${total} · all paid`
  return { celebrationLine, paidMetaLine: celebrationLine, total }
}
