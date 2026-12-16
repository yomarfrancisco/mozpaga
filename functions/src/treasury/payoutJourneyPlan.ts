/**
 * Payout journey — pure planner (Stage 1: record only).
 *
 * A journey is the fixed plan for one pay-in: what we owe the user in ZAR, the
 * part that goes out immediately, and the planned slots for the rest. The plan
 * is computed once when the pay-in is accepted and is never regenerated.
 *
 * Rules (all money handled in integer cents; tunables live in payoutJourneyConfig):
 *  - Budget: R10m per 09:00→09:00 SAST cycle, consumed at ACCEPTANCE (not at
 *    payout), first come first served. Unused budget does not carry over.
 *  - total ≤ R10k  → one immediate payout, counted against the current cycle.
 *  - total > R10k  → R10k immediately; the rest is split randomly into future
 *    slots before the next 09:00. Each slot ≥ R1000, except a final leftover
 *    under R1000, which becomes a single slot.
 *  - Slots are released manually by ops, so they may only sit on the fixed
 *    release times (PAYOUT_RELEASE_TIMES_SAST), at most one slot per time. The
 *    immediate part sits on the cycle open (first release time).
 *  - Whatever doesn't fit in the current cycle's remaining budget or in the
 *    release times left today rolls into the next cycle (and the one after).
 *
 * No Firestore / firebase imports: testable and reasoned about on its own.
 * See payoutJourney.ts for persistence + reconcile.
 */

import { sastParts, sastToUtcMs } from '../routing/routingTime'
import {
  IMMEDIATE_PAYOUT_CAP_ZAR,
  MAX_PLAN_CYCLES,
  MIN_SLOT_ZAR,
  MOVE_UNCONFIRMED_AFTER_MIN,
  PAYOUT_RELEASE_TIMES_SAST,
} from './payoutJourneyConfig'

export {
  DAILY_PAYOUT_BUDGET_ZAR,
  IMMEDIATE_PAYOUT_CAP_ZAR,
  MAX_PLAN_CYCLES,
  MIN_SLOT_ZAR,
  PAYOUT_RELEASE_TIMES_SAST,
} from './payoutJourneyConfig'

export const CYCLE_MS = 24 * 60 * 60_000
export const MOVE_AFTER_MS = MOVE_UNCONFIRMED_AFTER_MIN * 60_000
const MINUTE_MS = 60_000
const MIN_SLOT_CENTS = MIN_SLOT_ZAR * 100

export type SlotStatus = 'planned' | 'due' | 'paid' | 'moved' | 'failed'
export type SlotKind = 'immediate' | 'slot'

/** One real payout (or part of one) applied to a slot. */
export type SlotPayment = {
  eventId: string
  amountZar: number
  paidAtMs: number
}

/** One time a slot was moved to the next release time. Original time is kept on the slot. */
export type SlotMove = {
  fromMs: number
  toMs: number
  atMs: number
  /** The one reroute event written to the user's stream for this move. */
  eventId: string
}

export type JourneySlot = {
  /** Stable for the life of the journey: `${journeyId}-imm` / `${journeyId}-s${n}`. */
  id: string
  kind: SlotKind
  index: number
  cycleKey: string
  plannedAtMs: number
  /** Never changes. A moved slot keeps this while `plannedAtMs` shifts. */
  originalPlannedAtMs: number
  plannedAmountZar: number
  status: SlotStatus
  /** Cumulative real money applied to this slot (can be partial). */
  paidAmountZar: number
  /** When the slot became fully paid; null until then. */
  paidAtMs: number | null
  payments: SlotPayment[]
  movedAtMs: number | null
  moves: SlotMove[]
  /** When ops was told to release this slot at its current planned time. */
  instructedAtMs: number | null
  /** Bank key the rand was sent from (see routeBanks.ts), set when ops confirms "sent". */
  sourceBank?: string | null
}

export type CycleCommitment = {
  cycleKey: string
  startMs: number
  endMs: number
  committedZar: number
  /** Budget that was still free in this cycle when this journey was accepted. */
  budgetRemainingBeforeZar: number
}

export type JourneyPlan = {
  totalZar: number
  /** Amount of the immediate slot (0 when the current cycle had no budget left). */
  immediateZar: number
  slots: JourneySlot[]
  cycleCommitments: CycleCommitment[]
  /** Part of the total that could not be placed inside the planning horizon. */
  unplacedZar: number
  /** True when the planner needs budget for more cycles than were supplied. */
  needsMoreCycles: boolean
}

export function toCents(zar: number): number {
  return Math.round((Number(zar) || 0) * 100)
}

export function fromCents(cents: number): number {
  return Math.round(cents) / 100
}

// ── release times & cycles ───────────────────────────────────────────────────

/** Minutes after midnight SAST for each configured release time. */
export function releaseMinutes(times: readonly string[] = PAYOUT_RELEASE_TIMES_SAST): number[] {
  const mins = times.map((t) => {
    const m = /^(\d{1,2}):(\d{2})$/.exec(t.trim())
    if (!m) throw new Error(`Bad payout release time "${t}" (want HH:MM)`)
    const h = Number(m[1])
    const mm = Number(m[2])
    if (h > 23 || mm > 59) throw new Error(`Bad payout release time "${t}"`)
    return h * 60 + mm
  })
  if (!mins.length) throw new Error('At least one payout release time is required')
  for (let i = 1; i < mins.length; i++) {
    if (mins[i]! <= mins[i - 1]!) throw new Error('Payout release times must be ascending and unique')
  }
  return mins
}

/** Start of the SAST cycle containing `ms` (the last cycle-open release time at or before it). */
export function cycleStartMs(ms: number): number {
  const open = releaseMinutes()[0]!
  const p = sastParts(ms)
  const todayOpen = sastToUtcMs(p.year, p.month, p.day, Math.floor(open / 60), open % 60, 0)
  return ms >= todayOpen ? todayOpen : todayOpen - CYCLE_MS
}

/** SAST date of the cycle start (same key as liquidCycleKeyAt). */
export function cycleKeyAt(ms: number): string {
  const p = sastParts(cycleStartMs(ms))
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`
}

/** Release instants of the cycle starting at `startMs`, ascending (first = cycle open). */
export function cycleReleaseTimes(startMs: number): number[] {
  const mins = releaseMinutes()
  return mins.map((m) => startMs + (m - mins[0]!) * MINUTE_MS)
}

// ── randomness ───────────────────────────────────────────────────────────────

/** Deterministic 0–1 RNG (mulberry32) seeded from a string. */
export function seededRng(seed: string): () => number {
  let h = 1779033703 ^ seed.length
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353)
    h = (h << 13) | (h >>> 19)
  }
  let t = (Math.imul(h ^ (h >>> 16), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0
  return () => {
    t = (t + 0x6d2b79f5) >>> 0
    let r = Math.imul(t ^ (t >>> 15), 1 | t)
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r)
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}

/** Random split of `cents` into `n` parts, each ≥ MIN_SLOT_CENTS, summing exactly. */
export function splitCents(cents: number, n: number, rng: () => number): number[] {
  if (n <= 1) return [cents]
  const extra = cents - n * MIN_SLOT_CENTS
  if (extra < 0) throw new Error('splitCents: not enough to give every part the minimum')
  const weights = Array.from({ length: n }, () => -Math.log(1 - rng() * 0.999999))
  const total = weights.reduce((s, w) => s + w, 0)
  const parts: number[] = []
  let used = 0
  for (let i = 0; i < n - 1; i++) {
    const part = MIN_SLOT_CENTS + Math.floor((extra * weights[i]!) / total)
    parts.push(part)
    used += part
  }
  parts.push(cents - used)
  return parts
}

/** `n` distinct picks from `pool`, returned ascending. Optionally the first is forced. */
function pickTimes(pool: number[], n: number, pinFirst: boolean, rng: () => number): number[] {
  const rest = pinFirst ? pool.slice(1) : pool.slice()
  const need = pinFirst ? n - 1 : n
  // Fisher–Yates with the seeded rng.
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[rest[i], rest[j]] = [rest[j]!, rest[i]!]
  }
  const picked = rest.slice(0, need)
  if (pinFirst) picked.push(pool[0]!)
  return picked.sort((a, b) => a - b)
}

function newSlot(
  journeyId: string,
  kind: SlotKind,
  index: number,
  cycleKey: string,
  plannedAtMs: number,
  amountCents: number,
  status: SlotStatus
): JourneySlot {
  return {
    id: kind === 'immediate' ? `${journeyId}-imm` : `${journeyId}-s${index}`,
    kind,
    index,
    cycleKey,
    plannedAtMs,
    originalPlannedAtMs: plannedAtMs,
    plannedAmountZar: fromCents(amountCents),
    status,
    paidAmountZar: 0,
    paidAtMs: null,
    payments: [],
    movedAtMs: null,
    moves: [],
    instructedAtMs: null,
  }
}

/**
 * Build the plan. `remainingBudgetZar[k]` is the budget still free in cycle k
 * (k = 0 is the cycle containing `nowMs`) BEFORE this journey commits anything.
 * If the planner runs past the supplied cycles it returns `needsMoreCycles`
 * so the caller can read more budget and call again (same seed → same plan).
 */
export function planPayoutJourney(input: {
  journeyId: string
  totalZar: number
  nowMs: number
  remainingBudgetZar: number[]
  seed?: string
}): JourneyPlan {
  const totalCents = toCents(input.totalZar)
  const rng = seededRng(input.seed ?? `${input.journeyId}|${input.nowMs}|${totalCents}`)
  const start0 = cycleStartMs(input.nowMs)
  const remaining = input.remainingBudgetZar.map((z) => Math.max(0, toCents(z)))
  const cycleCount = Math.min(remaining.length, MAX_PLAN_CYCLES)

  const commitCents: number[] = new Array(cycleCount).fill(0)
  const slots: JourneySlot[] = []
  const cycleKeyFor = (k: number) => cycleKeyAt(start0 + k * CYCLE_MS)

  // Immediate part — sits on the cycle open, counted against the current cycle,
  // limited by what is left. The cycle open is already behind us, so it is due.
  const immediateIntended = Math.min(totalCents, IMMEDIATE_PAYOUT_CAP_ZAR * 100)
  const immediateCents = cycleCount > 0 ? Math.min(immediateIntended, remaining[0]!) : 0
  if (immediateCents > 0) {
    commitCents[0] = immediateCents
    slots.push(newSlot(input.journeyId, 'immediate', 0, cycleKeyFor(0), start0, immediateCents, 'due'))
  }

  let left = totalCents - immediateCents
  let slotIndex = 1
  for (let k = 0; k < cycleCount && left > 0; k++) {
    const avail = remaining[k]! - commitCents[k]!
    const cycleStart = start0 + k * CYCLE_MS
    const times = cycleReleaseTimes(cycleStart)
    // Today only the release times still ahead of us; later cycles offer all of them.
    const pool = k === 0 ? times.filter((t) => t > input.nowMs) : times
    if (pool.length < 1 || avail <= 0) continue

    const x = Math.min(left, avail)
    // Budget scraps below the minimum can't form a slot — unless they ARE the
    // whole final leftover.
    if (x < MIN_SLOT_CENTS && x < left) continue

    const maxN = x < MIN_SLOT_CENTS ? 1 : Math.min(pool.length, Math.floor(x / MIN_SLOT_CENTS))
    const n = maxN <= 1 ? 1 : 1 + Math.floor(rng() * maxN)
    const amounts = splitCents(x, n, rng)
    // Rolled money starts when the new cycle opens.
    const when = pickTimes(pool, n, k > 0, rng)
    for (let i = 0; i < n; i++) {
      slots.push(
        newSlot(input.journeyId, 'slot', slotIndex, cycleKeyFor(k), when[i]!, amounts[i]!, 'planned')
      )
      slotIndex += 1
    }
    commitCents[k] = commitCents[k]! + x
    left -= x
  }

  const cycleCommitments: CycleCommitment[] = []
  for (let k = 0; k < cycleCount; k++) {
    if (commitCents[k]! <= 0) continue
    cycleCommitments.push({
      cycleKey: cycleKeyFor(k),
      startMs: start0 + k * CYCLE_MS,
      endMs: start0 + (k + 1) * CYCLE_MS,
      committedZar: fromCents(commitCents[k]!),
      budgetRemainingBeforeZar: fromCents(remaining[k]!),
    })
  }

  return {
    totalZar: fromCents(totalCents),
    immediateZar: fromCents(immediateCents),
    slots,
    cycleCommitments,
    unplacedZar: fromCents(left),
    needsMoreCycles: left > 0 && cycleCount < MAX_PLAN_CYCLES,
  }
}

// ── slot state ───────────────────────────────────────────────────────────────

export const OPEN_SLOT_STATUSES: readonly SlotStatus[] = ['planned', 'due', 'moved']

export function isOpenSlot(s: JourneySlot): boolean {
  return OPEN_SLOT_STATUSES.includes(s.status)
}

/** Slots in the order real money fills them: earliest planned time first. */
export function fillOrder(slots: JourneySlot[]): JourneySlot[] {
  return slots
    .filter(isOpenSlot)
    .sort((a, b) => a.plannedAtMs - b.plannedAtMs || a.index - b.index)
}

export type PayoutAllocation = {
  slots: JourneySlot[]
  applied: Array<{ slotId: string; amountZar: number; ahead: boolean }>
  /** Part of the payout the journey has no room for (over-payment). */
  excessZar: number
}

/**
 * Apply one real payout to a journey's slots, in order. A slot can be partly
 * paid; it turns `paid` once it has received its planned amount. Money that
 * lands on a slot whose time hasn't come yet is reported as `ahead`.
 */
export function allocatePayout(
  slots: JourneySlot[],
  payout: { eventId: string; amountZar: number; paidAtMs: number },
  opts?: { kinds?: SlotKind[] }
): PayoutAllocation {
  let leftCents = toCents(payout.amountZar)
  const byId = new Map(slots.map((s) => [s.id, s] as const))
  const applied: PayoutAllocation['applied'] = []
  for (const slot of fillOrder(slots)) {
    if (opts?.kinds && !opts.kinds.includes(slot.kind)) continue
    if (leftCents <= 0) break
    const roomCents = toCents(slot.plannedAmountZar) - toCents(slot.paidAmountZar)
    if (roomCents <= 0) continue
    const take = Math.min(roomCents, leftCents)
    const paidCents = toCents(slot.paidAmountZar) + take
    const full = paidCents >= toCents(slot.plannedAmountZar)
    byId.set(slot.id, {
      ...slot,
      paidAmountZar: fromCents(paidCents),
      payments: [
        ...slot.payments,
        { eventId: payout.eventId, amountZar: fromCents(take), paidAtMs: payout.paidAtMs },
      ],
      status: full ? 'paid' : slot.status,
      paidAtMs: full ? payout.paidAtMs : slot.paidAtMs,
    })
    applied.push({
      slotId: slot.id,
      amountZar: fromCents(take),
      ahead: slot.plannedAtMs > payout.paidAtMs,
    })
    leftCents -= take
  }
  return {
    slots: slots.map((s) => byId.get(s.id)!),
    applied,
    excessZar: fromCents(leftCents),
  }
}

export type JourneySummary = {
  /** Sum of real money applied to slots. */
  paidZar: number
  /** Complete only when every slot is fully paid (and nothing was left unplaced). */
  complete: boolean
  /** Earliest planned time among open slots (null when none / complete). */
  nextSlotAtMs: number | null
  /** Earliest planned time among slots still `planned` — what the due sweep watches. */
  nextPlannedAtMs: number | null
  openSlotCount: number
}

/** Derived totals — always recomputed from the slots, never edited by hand. */
export function summarizeJourney(
  slots: JourneySlot[],
  totalZar: number,
  unplacedZar = 0
): JourneySummary {
  let paidCents = 0
  for (const s of slots) paidCents += toCents(s.paidAmountZar)
  const complete =
    toCents(totalZar) > 0 &&
    toCents(unplacedZar) === 0 &&
    slots.length > 0 &&
    slots.every((s) => s.status === 'paid')
  const open = slots.filter(isOpenSlot)
  const planned = open.filter((s) => s.status === 'planned')
  const min = (rows: JourneySlot[]) =>
    rows.length ? Math.min(...rows.map((r) => r.plannedAtMs)) : null
  return {
    paidZar: fromCents(paidCents),
    complete,
    nextSlotAtMs: complete ? null : min(open),
    nextPlannedAtMs: complete ? null : min(planned),
    openSlotCount: open.length,
  }
}

/**
 * Live journeys: when ops next has to release money. Earliest planned time among
 * open `slot`s (the immediate part is paid by the first-payout flow, not by ops).
 */
export function releaseNextAtFor(slots: JourneySlot[]): number | null {
  const open = slots.filter((s) => isOpenSlot(s) && s.kind === 'slot')
  return open.length ? Math.min(...open.map((s) => s.plannedAtMs)) : null
}

/** planned → due for every slot whose time has passed. Statuses never go backwards. */
export function flipDueSlots(slots: JourneySlot[], nowMs: number): JourneySlot[] {
  return slots.map((s) =>
    s.status === 'planned' && s.plannedAtMs <= nowMs ? { ...s, status: 'due' as const } : s
  )
}

/**
 * A slot that moves keeps its original time. Nothing in Stage 1 moves slots —
 * this exists so the record format and the later stage agree on how it's done.
 */
export function moveSlot(
  slot: JourneySlot,
  toMs: number,
  atMs: number,
  eventId = ''
): JourneySlot {
  if (slot.status === 'paid') return slot
  return {
    ...slot,
    status: 'moved',
    plannedAtMs: toMs,
    originalPlannedAtMs: slot.originalPlannedAtMs,
    movedAtMs: atMs,
    moves: [...slot.moves, { fromMs: slot.plannedAtMs, toMs, atMs, eventId }],
    // A new time needs a fresh instruction to ops.
    instructedAtMs: null,
  }
}

/** First release time strictly after `ms` (rolls into the next cycle when today's are done). */
export function nextReleaseAfter(ms: number): number {
  let start = cycleStartMs(ms)
  for (let i = 0; i < 3; i++) {
    const hit = cycleReleaseTimes(start).find((t) => t > ms)
    if (hit) return hit
    start += CYCLE_MS
  }
  throw new Error('no release time found')
}
