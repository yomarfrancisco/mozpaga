/**
 * Board 87.16+ — multi-part payout stream under the part-1 paid post.
 */

import type { ActivityItem } from '@/store/activity'
import { formatDeskMajorZar } from '@/lib/desk/deskMoneyFormat'
import { amountPair } from '@/lib/payoutJourney/shortAmount'
import { resolvePayInShortId } from '@/lib/desk/payInRef'
import { bankTileForBankName } from '@/lib/activity/bankTiles'
import { shortBankLabel } from '@/lib/notifications/mznReceivedRowStates'
import { sastParts } from '@/lib/routing/routingTime'
import { isSinglePaymentPayout, resolvePartPaidZar } from '@/lib/notifications/singlePaymentPayout'
import { paidOutHasResidualQueued } from '@/lib/notifications/payoutCelebration'
import { journeyRoleFor, type PayoutJourney } from '@/lib/payoutJourney/journeyTypes'
import { partRoute } from '@/lib/payoutJourney/partRoute'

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
  /** Banks between source and payout bank (1–9): a dark "+N" tile after the first logo. */
  routePlus?: number
  /** Every bank between the pay-in bank and the payout bank: what an opened row unfolds (95.21). */
  routeBanks?: string[]
  /** Expected route (part not yet paid): all tiles but the last are faint. */
  routeFaint?: boolean
  /** Folded day row (multi-day pay-ins): "5 parts". `timeLabel` is then the day name. */
  foldParts?: string
  /** Short form shown on the row (R 2.1m). */
  amountLabel: string
  /** Full figure (R 3 050 000). */
  amountFull?: string
  /** What the amount shows while the row is open: the short form ("R 2.1m"), or the full figure when short is on. */
  amountOpen?: string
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
  feed: ActivityItem[] | null | undefined,
  journeys: PayoutJourney[] = []
): ActivityItem[] {
  if (!feed?.length) return isPaidOutRow(item) ? [item] : []
  const payIn = resolvePayInShortId(item, feed)
  return feed
    .filter(isPaidOutRow)
    // Posts owned by a live journey never pair up by payment reference: one user
    // reuses one reference for every pay-in.
    .filter((row) => !journeyRoleFor(journeys, row))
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
  feed?: ActivityItem[] | null,
  journeys: PayoutJourney[] = []
): boolean {
  if (!isPaidOutRow(item)) return false
  // A live journey decides for its own posts: the immediate paid post of a pay-in with
  // more than one part hosts the stream; later parts live inside it.
  const owned = journeyRoleFor(journeys, item)
  if (owned) return owned.role === 'host' && owned.journey.slots.length > 1
  const siblings = siblingPaidPartsForPayIn(item, feed, journeys)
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
  feed: ActivityItem[],
  journeys: PayoutJourney[] = []
): boolean {
  // Live journey: each pay-in has its own stream. Later parts and reroutes are absorbed
  // into it; the immediate paid post is the host and always stays in the feed.
  const owned = journeyRoleFor(journeys, item)
  if (owned) return owned.role === 'member' && owned.journey.slots.length > 1
  // A journey that opened with nothing to pay now has its own post as the stream
  // host: its slot payouts / reroutes live in that post, not as separate posts.
  if (
    item.journeyId &&
    (item.routingAction === 'daily_liquid_zar_payout' || item.routingAction === 'part_rerouted') &&
    feed.some((row) => row.routingAction === 'journey_waiting' && row.journeyId === item.journeyId)
  ) {
    return true
  }
  const part1 = feed.find(
    (row) => !journeyRoleFor(journeys, row) && isMultiPartPart1PaidOut(row, feed, journeys)
  )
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

export function resolveMultipartPartMeta(
  item: ActivityItem,
  feed?: ActivityItem[] | null
): {
  index: number
  total: number
  celebrationLine: string
  paidMetaLine: string
} {
  // Only what really happened: which part this is, and when it was paid. No
  // estimate of the next part — the journey record is the only source of times.
  const siblings = siblingPaidPartsForPayIn(item, feed || [])
  const index = Math.max(1, siblings.findIndex((s) => s.id === item.id) + 1 || 1)
  const celebrationLine = `Part ${index}`
  const paidMetaLine = `${celebrationLine} · ${clockHm(paidAtMs(item))}`
  return { index, total: Math.max(siblings.length, index), celebrationLine, paidMetaLine }
}

/** Real bank tile for the payout account, or undefined (never a guessed bank). */
export function payoutBankSrc(tagRaw: string | undefined | null): string | undefined {
  const tag = String(tagRaw || '').trim()
  if (!tag) return undefined
  const name = shortBankLabel(tag.split(/\s+/)[0] || '')
  return name ? bankTileForBankName(name)?.src : undefined
}

/** Route on a paid part's row (older payments: seeded by the paid post's id). */
function paidRowRoute(item: ActivityItem) {
  return partRoute({
    paid: true,
    seed: item.id,
    destSrc: payoutBankSrc(item.payoutBankTag || item.routingPlan?.payoutBankTag),
  })
}

function paidGroups(siblings: ActivityItem[], nowMs: number): MultipartStreamGroup[] {
  const byDay = new Map<string, MultipartStreamRow[]>()
  for (const s of siblings.slice(-3)) {
    const ms = paidAtMs(s)
    const label = dayBucketLabel(ms, nowMs)
    const list = byDay.get(label) || []
    const route = paidRowRoute(s)
    list.push({
      status: 'paid',
      timeLabel: clockHm(ms),
      bankLogos: route.bankLogos,
      routePlus: route.routePlus,
      routeBanks: route.routeBanks,
      routeFaint: route.routeFaint,
      ...amountPair(resolvePartPaidZar(s)),
    })
    byDay.set(label, list)
  }
  const order = ['Yesterday', 'Today', 'Tomorrow', ...WD]
  return order.filter((k) => byDay.has(k)).map((label) => ({ label, rows: byDay.get(label)! }))
}

/**
 * Stream for a pay-in that is NOT on a payout journey (it was already in progress on
 * the earlier flow). It shows only what really happened — parts that were paid, at
 * the time they were paid. No planned times, no countdown, no moved/rerouted
 * cards: nothing is shown that the record can't back.
 */
export function buildMultipartStreamCards(
  part1: ActivityItem,
  feed: ActivityItem[],
  nowMs: number = Date.now()
): MultipartStreamCard[] {
  const siblings = siblingPaidPartsForPayIn(part1, feed)
  const paid = siblings.length ? siblings : [part1]
  const cards: MultipartStreamCard[] = [
    {
      id: `plan-${part1.id}`,
      kind: 'plan',
      title: 'Routing the rest.',
      subtitle: 'Each part shows here as it is paid.',
      timerLabel: '',
      timerValue: '',
      progressPct: 0,
      groups: paidGroups(paid.slice(0, 1), nowMs),
    },
  ]
  for (let landed = 2; landed <= paid.length; landed++) {
    cards.push({
      id: `progress-${paid[landed - 1]!.id}`,
      kind: 'progress',
      title: `Part ${landed} is paid.`,
      subtitle: `${landed} parts paid so far.`,
      timerLabel: '',
      timerValue: '',
      progressPct: 0,
      groups: paidGroups(paid.slice(0, landed), nowMs),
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
