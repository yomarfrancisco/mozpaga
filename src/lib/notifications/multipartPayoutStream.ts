/**
 * Board 87.16+ — multi-part payout stream under the part-1 paid post.
 */

import type { ActivityItem } from '@/store/activity'
import { formatDeskMajorZar } from '@/lib/desk/deskMoneyFormat'
import { resolvePayInShortId } from '@/lib/desk/payInRef'
import { bankTileForBankName } from '@/lib/activity/bankTiles'
import { shortBankLabel } from '@/lib/notifications/mznReceivedRowStates'
import { sastParts } from '@/lib/routing/routingTime'
import { isSinglePaymentPayout, resolvePartPaidZar } from '@/lib/notifications/singlePaymentPayout'
import { paidOutHasResidualQueued } from '@/lib/notifications/payoutCelebration'

const NBSP = '\u00a0'
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const
const DAY_MS = 24 * 60 * 60 * 1000
export const MOZA_SRC = '/assets/banks/bank-moza.png'

export type MultipartRowStatus = 'paid' | 'active' | 'pending' | 'moved'

export type MultipartStreamRow = {
  status: MultipartRowStatus
  timeLabel: string
  struckTimeLabel?: string
  bankLogos: string[]
  amountLabel: string
}

export type MultipartStreamGroup = {
  label: string
  rows: MultipartStreamRow[]
}

export type MultipartStreamCard = {
  id: string
  kind: 'plan' | 'progress' | 'reroute' | 'all_paid'
  title: string
  subtitle: string
  timerLabel: string
  timerValue: string
  progressPct: number
  groups: MultipartStreamGroup[]
  proofsTotal?: number
}

function isPaidOutRow(item: ActivityItem): boolean {
  if (item.routingAction === 'payout_confirmed') return true
  if (item.routingAction !== 'daily_liquid_zar_payout') return false
  if (item.payoutScheduled === true) return false
  return !/^scheduled$/i.test(String(item.deskPendingChip || ''))
}

export function siblingPaidPartsForPayIn(
  item: ActivityItem,
  feed: ActivityItem[] | null | undefined
): ActivityItem[] {
  if (!feed?.length) return isPaidOutRow(item) ? [item] : []
  const payIn = resolvePayInShortId(item, feed)
  return feed
    .filter(isPaidOutRow)
    .filter((row) => {
      if (!payIn) return row.id === item.id
      return resolvePayInShortId(row, feed) === payIn
    })
    .sort(
      (a, b) =>
        (typeof a.payoutPaidAtMs === 'number' ? a.payoutPaidAtMs : a.createdAt || 0) -
        (typeof b.payoutPaidAtMs === 'number' ? b.payoutPaidAtMs : b.createdAt || 0)
    )
}

export function isMultiPartPayoutOrder(item: ActivityItem): boolean {
  if (isSinglePaymentPayout(item)) return false
  if (paidOutHasResidualQueued(item)) return true
  if (item.liquidNowMode === 'partial') return true
  const legs = item.routingPlan?.legs?.length || 0
  if (legs > 1) return true
  const zar = Number(item.routingPlan?.zarTotal) || 0
  return zar > 100_000.005
}

export function isMultiPartPart1PaidOut(
  item: ActivityItem,
  feed?: ActivityItem[] | null
): boolean {
  if (!isPaidOutRow(item)) return false
  const siblings = siblingPaidPartsForPayIn(item, feed)
  const plan = resolvePlan(item, feed || [])
  const legs = plan?.legs?.length || item.routingPlan?.legs?.length || 0
  const multi =
    isMultiPartPayoutOrder(item) ||
    paidOutHasResidualQueued(item) ||
    legs > 1 ||
    siblings.length > 1
  if (!multi) return false
  if (!siblings.length) return true
  return siblings[0]!.id === item.id
}

function samePayIn(a: ActivityItem, b: ActivityItem, feed: ActivityItem[]): boolean {
  const idA = resolvePayInShortId(a, feed)
  const idB = resolvePayInShortId(b, feed)
  if (idA && idB) return idA === idB
  return a.id === b.id
}

/** Hide later part posts / plan / reroute / complete — they live in the stream. */
export function isAbsorbedIntoMultipartStream(
  item: ActivityItem,
  feed: ActivityItem[]
): boolean {
  const part1 = feed.find((row) => isMultiPartPart1PaidOut(row, feed))
  if (!part1) return false
  if (item.id === part1.id) return false

  if (isPaidOutRow(item) && samePayIn(item, part1, feed)) {
    return item.id !== part1.id
  }

  if (
    item.routingAction === 'part_rerouted' ||
    item.routingAction === 'part_estimate_updated' ||
    item.routingAction === 'payout_complete'
  ) {
    return samePayIn(item, part1, feed) || !resolvePayInShortId(item, feed)
  }

  // Once the multipart stream exists, the routing plan tile must leave the feed
  // for this order — stream is the only progress surface (87.16–87.22).
  if (item.routingAction === 'liquid_now') return false
  if (item.routingAction === 'routing_plan' || Boolean(item.routingPlan)) {
    if (samePayIn(item, part1, feed)) return true
    if (item.id === 'routing-plan-live') return true
    const part1Ms = typeof part1.createdAt === 'number' ? part1.createdAt : 0
    const itemMs = typeof item.createdAt === 'number' ? item.createdAt : 0
    if (itemMs >= part1Ms - 60_000 && (item.mznResidual || 0) > 0.005) return true
    const part1Plan = resolvePlan(part1, feed)
    const itemTotal = Number(item.routingPlan?.zarTotal || 0)
    const part1Total = Number(part1Plan?.zarTotal || part1.routingPlan?.zarTotal || 0)
    if (
      itemTotal > 100_000 &&
      part1Total > 100_000 &&
      Math.abs(itemTotal - part1Total) < 1 &&
      (item.routingPlan?.legs?.length || 0) > 1
    ) {
      return true
    }
    if (
      itemMs >= part1Ms - 60_000 &&
      itemTotal > 100_000 &&
      (item.routingPlan?.legs?.length || 0) > 1
    ) {
      return true
    }
  }

  return false
}

/** Next bank-window slot after `fromMs` (mirrors packWithin24hBankWindows). */
export function nextBankWindowAfter(fromMs: number): number {
  const base = sastParts(fromMs)
  const todayOpen =
    Date.UTC(base.year, base.month - 1, base.day, 0, 0, 0) - 2 * 60 * 60 * 1000
  const candidates: number[] = []
  const add = (dayOffset: number, hour: number, minute: number) => {
    candidates.push(todayOpen + dayOffset * DAY_MS + (hour * 60 + minute) * 60_000)
  }
  for (const [h, min] of [
    [12, 0],
    [15, 0],
    [18, 0],
    [21, 0],
  ] as const) {
    add(0, h, min)
  }
  add(1, 7, 30)
  add(1, 9, 0)
  add(1, 12, 0)
  add(1, 15, 0)
  const next = candidates.find((ms) => ms > fromMs + 2 * 60_000)
  return next || fromMs + 3 * 60 * 60_000
}

function paidAtMs(item: ActivityItem): number {
  if (typeof item.payoutPaidAtMs === 'number' && item.payoutPaidAtMs > 0) return item.payoutPaidAtMs
  return typeof item.createdAt === 'number' ? item.createdAt : Date.now()
}

export function clockHm(ms: number): string {
  const p = sastParts(ms)
  return `${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}`
}

export function dayBucketLabel(ms: number, nowMs: number): string {
  const target = sastParts(ms)
  const now = sastParts(nowMs)
  const yesterday = sastParts(nowMs - DAY_MS)
  const tomorrow = sastParts(nowMs + DAY_MS)
  if (
    target.year === now.year &&
    target.month === now.month &&
    target.day === now.day
  ) {
    return 'Today'
  }
  if (
    target.year === yesterday.year &&
    target.month === yesterday.month &&
    target.day === yesterday.day
  ) {
    return 'Yesterday'
  }
  if (
    target.year === tomorrow.year &&
    target.month === tomorrow.month &&
    target.day === tomorrow.day
  ) {
    return 'Tomorrow'
  }
  return WD[target.weekday]
}

export function formatWholeHoursLeft(ms: number): string {
  const totalMin = Math.round(Math.max(0, ms) / 60_000)
  if (totalMin < 60) return `${Math.max(1, totalMin)} min`
  return `${Math.max(1, Math.round(totalMin / 60))}${NBSP}h`
}

export function formatAboutHours(ms: number): string {
  const totalMin = Math.round(Math.max(0, ms) / 60_000)
  if (totalMin < 60) return `about ${Math.max(1, totalMin)} min`
  const hours = Math.max(1, Math.round(totalMin / 60))
  return `about ${hours}${NBSP}h`
}

export function formatEarlyOrLate(promiseMs: number, actualMs: number): string {
  const delta = promiseMs - actualMs
  const mins = Math.round(Math.abs(delta) / 60_000)
  if (mins < 1) return 'on time'
  if (delta >= 0) {
    if (mins < 60) return `${mins} min early`
    return `${Math.round(mins / 60)}${NBSP}h early`
  }
  if (mins < 60) return `${mins} min late`
  return `${Math.round(mins / 60)}${NBSP}h late`
}

export function formatDurationShort(ms: number): string {
  const totalMin = Math.round(Math.max(0, ms) / 60_000)
  if (totalMin < 60) return `${Math.max(1, totalMin)} min`
  return `${Math.max(1, Math.round(totalMin / 60))}${NBSP}h`
}

export function weekdayClock(ms: number): string {
  const p = sastParts(ms)
  return `${WD[p.weekday]} ${clockHm(ms)}`
}

function resolvePlan(
  item: ActivityItem,
  feed: ActivityItem[]
): NonNullable<ActivityItem['routingPlan']> | null {
  if (item.routingPlan?.legs?.length) return item.routingPlan

  const payIn = resolvePayInShortId(item, feed)
  const itemMs = typeof item.createdAt === 'number' ? item.createdAt : 0
  const withLegs = feed
    .filter((row) => Boolean(row.routingPlan?.legs?.length))
    .sort(
      (a, b) =>
        Math.abs((a.createdAt || 0) - itemMs) - Math.abs((b.createdAt || 0) - itemMs)
    )

  // Prefer same pay-in, then any nearby residual / live plan with legs.
  if (payIn) {
    const matched = withLegs.find((row) => resolvePayInShortId(row, feed) === payIn)
    if (matched?.routingPlan?.legs?.length) return matched.routingPlan
  }

  const nearby = withLegs.find((row) => {
    const ms = typeof row.createdAt === 'number' ? row.createdAt : 0
    // Plans often land just before/after part 1.
    return Math.abs(ms - itemMs) < 6 * 60 * 60_000
  })
  if (nearby?.routingPlan?.legs?.length) return nearby.routingPlan

  // Last resort: newest multi-leg plan in the feed.
  const newest = [...withLegs].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))[0]
  return newest?.routingPlan?.legs?.length ? newest.routingPlan : null
}

/** Minimal plan so the stream still shows "Routing the rest." when legs aren't on the paid row. */
function synthesizePlanFromPart1(
  part1: ActivityItem,
  siblings: ActivityItem[]
): NonNullable<ActivityItem['routingPlan']> {
  const zarPaid = resolvePartPaidZar(part1)
  const zarTotal =
    Number(part1.routingPlan?.zarTotal) ||
    Number(part1.payoutCumulativeZar) ||
    zarPaid * 2 ||
    zarPaid
  const start = paidAtMs(part1)
  const fullLiquidAtMs =
    (typeof part1.routingPlan?.fullLiquidAtMs === 'number' && part1.routingPlan.fullLiquidAtMs > 0
      ? part1.routingPlan.fullLiquidAtMs
      : null) || start + 23 * 60 * 60_000
  const remaining = Math.max(0, zarTotal - zarPaid)
  const nextZar = remaining > 0.005 ? Math.min(remaining, Math.max(zarPaid, remaining / 3)) : 0
  const thirdZar = Math.max(0, remaining - nextZar)
  const legs: NonNullable<ActivityItem['routingPlan']>['legs'] = [
    {
      whenLabel: clockHm(start),
      subLabel: 'Paid',
      amountZar: zarPaid,
      confidence: 'now',
      chip: 'Paid',
      landsAtMs: start,
      channel: 'instant',
    },
  ]
  if (nextZar > 0.005) {
    legs.push({
      whenLabel: clockHm(start + 2 * 60 * 60_000),
      subLabel: 'Next',
      amountZar: nextZar,
      confidence: 'estimated',
      chip: 'Next',
      landsAtMs: start + 2 * 60 * 60_000,
      channel: 'card',
    })
  }
  if (thirdZar > 0.005) {
    legs.push({
      whenLabel: clockHm(start + 5 * 60 * 60_000),
      subLabel: 'Later',
      amountZar: thirdZar,
      confidence: 'estimated',
      chip: 'Later',
      landsAtMs: start + 5 * 60 * 60_000,
      channel: 'card',
    })
  }
  // Ensure at least two legs for multi-part chrome.
  if (legs.length < 2) {
    legs.push({
      whenLabel: clockHm(start + 2 * 60 * 60_000),
      subLabel: 'Next',
      amountZar: Math.max(zarPaid, 1),
      confidence: 'estimated',
      chip: 'Next',
      landsAtMs: start + 2 * 60 * 60_000,
      channel: 'card',
    })
  }
  void siblings
  return {
    sentence: '',
    fundedMzn: Number(part1.routingPlan?.fundedMzn) || 0,
    zarTotal,
    zarLiquid: zarPaid,
    mznResidual: Number(part1.mznResidual) || 0,
    rate: Number(part1.routingPlan?.rate) || 0,
    liquidPct: zarTotal > 0 ? zarPaid / zarTotal : 0,
    legs,
    fullLiquidAtMs,
    fullLiquidLabel: '',
    payoutBankTag: part1.payoutBankTag || part1.routingPlan?.payoutBankTag || null,
    note: '',
  }
}

function payoutBankSrc(item: ActivityItem): string {
  const tag = String(item.payoutBankTag || item.routingPlan?.payoutBankTag || '').trim()
  const name = shortBankLabel(tag.split(/\s+/)[0] || 'Absa')
  return bankTileForBankName(name)?.src || '/assets/banks/bank-absa.png'
}

function logosForLeg(
  item: ActivityItem,
  legIndex: number,
  channel?: string
): string[] {
  const payout = payoutBankSrc(item)
  if (channel === 'instant' || legIndex === 0) return [MOZA_SRC, payout]
  // Alternate intermediate look without inventing banks.
  const mid =
    bankTileForBankName(['FNB', 'Nedbank', 'BIM', 'Absa'][legIndex % 4]!)?.src || payout
  return [MOZA_SRC, mid === payout ? '/assets/banks/bank-fnb.png' : mid]
}

function legAmount(leg: { amountZar: number }): string {
  return formatDeskMajorZar(leg.amountZar)
}

function resolvePartTotal(item: ActivityItem, feed: ActivityItem[], plan: NonNullable<ActivityItem['routingPlan']> | null): number {
  const siblings = siblingPaidPartsForPayIn(item, feed)
  const fromItem =
    typeof (item as { partTotal?: number }).partTotal === 'number'
      ? (item as { partTotal?: number }).partTotal!
      : 0
  return Math.max(siblings.length, plan?.legs?.length || 0, fromItem, 2)
}

export function timerForJourney(
  startMs: number,
  fullLiquidAtMs: number | null | undefined,
  nowMs: number,
  done: boolean,
  finishedMs?: number
): { label: string; value: string; pct: number } {
  const end =
    typeof fullLiquidAtMs === 'number' && fullLiquidAtMs > 0
      ? fullLiquidAtMs
      : startMs + 23 * 60 * 60_000
  const span = Math.max(1, end - startMs)
  if (done) {
    const actual = finishedMs && finishedMs > 0 ? finishedMs : nowMs
    return {
      label: 'All of it landed',
      value: formatEarlyOrLate(end, actual),
      pct: 100,
    }
  }
  const left = end - nowMs
  const elapsed = Math.max(0, nowMs - startMs)
  const pct = Math.max(1, Math.min(99, Math.round((elapsed / span) * 100)))
  return {
    label: 'All of it lands in',
    value: formatWholeHoursLeft(left),
    pct,
  }
}

function buildRowsFromLegs(
  item: ActivityItem,
  plan: NonNullable<ActivityItem['routingPlan']>,
  paidCount: number,
  nowMs: number,
  opts?: { activeIndex?: number; maxRows?: number; includeTomorrowOnlyWhenPoint?: boolean }
): MultipartStreamGroup[] {
  const maxRows = opts?.maxRows ?? 3
  const legs = plan.legs || []
  if (!legs.length) return []

  type Flat = {
    legIndex: number
    ms: number
    status: MultipartRowStatus
    amountLabel: string
    logos: string[]
    struck?: string
  }

  const flats: Flat[] = []
  for (let i = 0; i < legs.length; i++) {
    const leg = legs[i]!
    const ms =
      typeof leg.landsAtMs === 'number' && leg.landsAtMs > 0
        ? leg.landsAtMs
        : nowMs + i * 2 * 60 * 60_000
    let status: MultipartRowStatus = 'pending'
    if (i < paidCount) status = 'paid'
    else if (opts?.activeIndex === i) status = 'active'
    flats.push({
      legIndex: i,
      ms,
      status,
      amountLabel: legAmount(leg),
      logos: logosForLeg(item, i, leg.channel),
    })
  }

  // Prefer: last paid + next pending (and one more), never more than maxRows.
  const lastPaid = [...flats].reverse().find((f) => f.status === 'paid')
  const upcoming = flats.filter((f) => f.status !== 'paid')
  const picked: Flat[] = []
  if (lastPaid) picked.push(lastPaid)
  for (const u of upcoming) {
    if (picked.length >= maxRows) break
    if (!picked.includes(u)) picked.push(u)
  }
  if (!picked.length) picked.push(...flats.slice(0, maxRows))

  const byDay = new Map<string, MultipartStreamRow[]>()
  for (const row of picked.slice(0, maxRows)) {
    const label = dayBucketLabel(row.ms, nowMs)
    if (opts?.includeTomorrowOnlyWhenPoint && label === 'Tomorrow' && row.status === 'pending') {
      // always allow when we explicitly want tomorrow for reroute
    }
    const list = byDay.get(label) || []
    list.push({
      status: row.status,
      timeLabel: clockHm(row.ms),
      struckTimeLabel: row.struck,
      bankLogos: row.logos,
      amountLabel: row.amountLabel,
    })
    byDay.set(label, list)
  }

  // Order groups: Yesterday, Today, Tomorrow, then weekdays.
  const order = ['Yesterday', 'Today', 'Tomorrow', ...WD]
  return order
    .filter((k) => byDay.has(k))
    .map((label) => ({ label, rows: byDay.get(label)! }))
}

export function resolveMultipartPartMeta(
  item: ActivityItem,
  feed?: ActivityItem[] | null
): {
  index: number
  total: number
  nextInLabel: string
  celebrationLine: string
  paidMetaLine: string
} {
  const siblings = siblingPaidPartsForPayIn(item, feed || [])
  const plan = resolvePlan(item, feed || [])
  const total = resolvePartTotal(item, feed || [], plan)
  const index = Math.max(1, siblings.findIndex((s) => s.id === item.id) + 1 || 1)
  const nowMs = Date.now()
  const nextLeg = plan?.legs?.[index] // next after current (0-based: current is index-1)
  const nextMs =
    typeof nextLeg?.landsAtMs === 'number' && nextLeg.landsAtMs > 0
      ? nextLeg.landsAtMs
      : paidAtMs(item) + 2 * 60 * 60_000
  const nextIn = formatAboutHours(Math.max(60_000, nextMs - nowMs))
  const celebrationLine = `Part ${index} of ${total} · next in ${nextIn}`
  const paidMetaLine = `${celebrationLine} · ${clockHm(paidAtMs(item))}`
  return { index, total, nextInLabel: nextIn, celebrationLine, paidMetaLine }
}

export function buildMultipartStreamCards(
  part1: ActivityItem,
  feed: ActivityItem[],
  nowMs: number = Date.now()
): MultipartStreamCard[] {
  const siblings = siblingPaidPartsForPayIn(part1, feed)
  // Always have a plan for the stream — board 87.16 adds the plan card with part 1.
  const plan = resolvePlan(part1, feed) || synthesizePlanFromPart1(part1, siblings)
  const total = resolvePartTotal(part1, feed, plan)
  const startMs = paidAtMs(part1)
  const fullAt = plan.fullLiquidAtMs ?? null
  const cards: MultipartStreamCard[] = []

  const paidCountAt = (n: number) => Math.min(n, siblings.length)

  // 1) Plan card — always, full width when it's the only card.
  {
    const t = timerForJourney(startMs, fullAt, nowMs, false)
    const more = Math.max(0, total - 1)
    cards.push({
      id: `plan-${part1.id}`,
      kind: 'plan',
      title: 'Routing the rest.',
      subtitle: `${more} more part${more === 1 ? '' : 's'}, as we find the rand.`,
      timerLabel: t.label,
      timerValue: t.value,
      progressPct: t.pct,
      groups: buildRowsFromLegs(part1, plan, paidCountAt(1), nowMs),
    })
  }

  // 2) Progress cards for each landed count >= 2 (snapshot when that part landed)
  for (let landed = 2; landed <= siblings.length; landed++) {
    if (landed >= total && !feed.some((r) => r.routingAction === 'payout_complete')) {
      // last part without complete event still gets a progress snapshot before all-paid
    }
    const snapshotMs = paidAtMs(siblings[landed - 1]!)
    const onWay = Math.min(total, landed + 1)
    const t = timerForJourney(startMs, fullAt, snapshotMs, false)
    cards.push({
      id: `progress-${siblings[landed - 1]!.id}`,
      kind: 'progress',
      title: `Part ${onWay} is on its way.`,
      subtitle: `${landed} of ${total} landed.`,
      timerLabel: t.label,
      timerValue: t.value,
      progressPct: t.pct,
      groups: buildRowsFromLegs(part1, plan, landed, snapshotMs, {
        activeIndex: landed < total ? landed : undefined,
      }),
    })
  }

  // 3) Reroute cards — feed events plus synthetic when a scheduled slot passes unpaid.
  const reroutes = feed
    .filter((row) => row.routingAction === 'part_rerouted')
    .filter((row) => samePayIn(row, part1, feed) || !resolvePayInShortId(row, feed))
    .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))

  for (const row of reroutes) {
    const partIndex =
      typeof (row as { partIndex?: number }).partIndex === 'number'
        ? (row as { partIndex?: number }).partIndex!
        : Math.min(total, siblings.length + 1)
    const oldMs =
      typeof (row as { previousPartLandsAtMs?: number }).previousPartLandsAtMs === 'number'
        ? (row as { previousPartLandsAtMs?: number }).previousPartLandsAtMs!
        : nowMs
    const newMs =
      typeof row.routingPlan?.legs?.[Math.max(0, partIndex - 1)]?.landsAtMs === 'number'
        ? row.routingPlan!.legs![Math.max(0, partIndex - 1)]!.landsAtMs!
        : nowMs + DAY_MS
    const snapshotMs = paidAtMs(row)
    const t = timerForJourney(startMs, fullAt, snapshotMs, false)
    const pastDeadline =
      typeof fullAt === 'number' && fullAt > 0 && newMs > fullAt + 5 * 60_000
    const zar =
      typeof row.amount?.value === 'number'
        ? formatDeskMajorZar(Math.abs(row.amount.value))
        : formatDeskMajorZar(0)
    cards.push({
      id: `reroute-${row.id}`,
      kind: 'reroute',
      title: `Part ${partIndex} moves to ${clockHm(newMs)}.`,
      subtitle: pastDeadline ? 'Past the promised deadline.' : 'Still on time.',
      timerLabel: t.label,
      timerValue: t.value,
      progressPct: t.pct,
      groups: [
        {
          label: dayBucketLabel(oldMs, snapshotMs),
          rows: [
            {
              status: 'moved',
              timeLabel: clockHm(oldMs),
              struckTimeLabel: clockHm(oldMs),
              bankLogos: logosForLeg(part1, partIndex - 1),
              amountLabel: zar,
            },
          ],
        },
        {
          label: dayBucketLabel(newMs, snapshotMs),
          rows: [
            {
              status: 'pending',
              timeLabel: clockHm(newMs),
              bankLogos: logosForLeg(part1, partIndex - 1),
              amountLabel: zar,
            },
          ],
        },
      ],
    })
  }

  // Synthetic reroute snapshots: scheduled leg time passed with no matching payout.
  {
    const paidCount = siblings.length
    const legs = plan.legs || []
    for (let i = paidCount; i < legs.length; i++) {
      const leg = legs[i]!
      const oldMs =
        typeof leg.landsAtMs === 'number' && leg.landsAtMs > 0 ? leg.landsAtMs : 0
      if (!(oldMs > 0) || oldMs > nowMs) continue
      const newMs = nextBankWindowAfter(Math.max(oldMs, nowMs - 60_000))
      const partIndex = i + 1
      const snapshotMs = oldMs
      const t = timerForJourney(startMs, fullAt, snapshotMs, false)
      const pastDeadline =
        typeof fullAt === 'number' && fullAt > 0 && newMs > fullAt + 5 * 60_000
      cards.push({
        id: `reroute-slot-${part1.id}-${i}-${oldMs}`,
        kind: 'reroute',
        title: `Part ${partIndex} moves to ${clockHm(newMs)}.`,
        subtitle: pastDeadline ? 'Past the promised deadline.' : 'Still on time.',
        timerLabel: t.label,
        timerValue: t.value,
        progressPct: t.pct,
        groups: [
          {
            label: dayBucketLabel(oldMs, snapshotMs),
            rows: [
              {
                status: 'moved',
                timeLabel: clockHm(oldMs),
                struckTimeLabel: clockHm(oldMs),
                bankLogos: logosForLeg(part1, i, leg.channel),
                amountLabel: legAmount(leg),
              },
            ],
          },
          {
            label: dayBucketLabel(newMs, snapshotMs),
            rows: [
              {
                status: 'pending',
                timeLabel: clockHm(newMs),
                bankLogos: logosForLeg(part1, i, leg.channel),
                amountLabel: legAmount(leg),
              },
            ],
          },
        ],
      })
      // One synthetic miss at a time — later legs wait their turn.
      break
    }
  }

  // 4) All paid
  const complete = feed.find(
    (row) =>
      row.routingAction === 'payout_complete' &&
      (samePayIn(row, part1, feed) || !resolvePayInShortId(row, feed))
  )
  const allLanded = siblings.length >= total && total > 1
  if (complete || allLanded) {
    const finishedMs = complete
      ? paidAtMs(complete)
      : paidAtMs(siblings[siblings.length - 1]!)
    const t = timerForJourney(startMs, fullAt, finishedMs, true, finishedMs)
    const zarTotal =
      Number(plan?.zarTotal) ||
      siblings.reduce((sum, s) => sum + resolvePartPaidZar(s), 0) ||
      0
    const door = formatDurationShort(Math.max(60_000, finishedMs - startMs))
    cards.push({
      id: `allpaid-${complete?.id || part1.id}`,
      kind: 'all_paid',
      title: zarTotal > 0 ? `All ${formatDeskMajorZar(zarTotal)} paid.` : 'All paid.',
      subtitle: `${total} parts in ${door} · ${weekdayClock(finishedMs)}`,
      timerLabel: t.label,
      timerValue: t.value,
      progressPct: 100,
      groups: [],
      proofsTotal: total,
    })
  }

  return cards
}

export function multipartCelebrationFigures(
  item: ActivityItem,
  feed?: ActivityItem[] | null
): {
  amountLabel: string
  bankShort: string
  accountMask: string
  bankLogoSrc: string
  elapsedLabel: string
  headline: string
  metaLine: string
} {
  const zar = resolvePartPaidZar(item)
  const tag = String(item.payoutBankTag || '').trim()
  const bankShort = shortBankLabel(tag.split(/\s+/)[0] || 'Absa')
  const mask = tag.match(/··\d{2,4}/)?.[0] || ''
  const meta = resolveMultipartPartMeta(item, feed)
  // Part amounts are usually under a million — major spacing (board 87.16).
  const partLabel = zar > 0 ? formatDeskMajorZar(zar) : 'Paid'
  return {
    amountLabel: partLabel,
    bankShort,
    accountMask: mask,
    bankLogoSrc: bankTileForBankName(bankShort)?.src || '',
    elapsedLabel: meta.celebrationLine,
    headline: `Paid. ${partLabel.replace(/ /g, NBSP)} is in your ${bankShort} account.`,
    metaLine: meta.paidMetaLine,
  }
}
