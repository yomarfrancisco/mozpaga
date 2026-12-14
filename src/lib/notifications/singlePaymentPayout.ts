/**
 * Board 87.14 / 87.15 — single-payment payout UI (≤ R100k, no residual parts).
 */

import type { ActivityItem } from '@/store/activity'
import { formatDeskBoardZar, parseDeskMoneyToken } from '@/lib/desk/deskMoneyFormat'
import { DAILY_LIQUID_ZAR_CAP } from '@/lib/fx/transitDayClock'
import { bankTileForBankName } from '@/lib/activity/bankTiles'
import { shortBankLabel } from '@/lib/notifications/mznReceivedRowStates'
import { paidOutHasResidualQueued } from '@/lib/notifications/payoutCelebration'

const NBSP = '\u00a0'

/** Order-wide ZAR (plan total / liquid) — Got it copy for large orders. */
export function resolvePayoutZarAmount(item: ActivityItem): number {
  const planTotal = item.routingPlan?.zarTotal
  if (typeof planTotal === 'number' && planTotal > 0) return planTotal
  if (typeof item.amount?.value === 'number' && item.amount.value > 0) {
    return Math.abs(item.amount.value)
  }
  const rows = item.deskLedgerRows || []
  const paid = parseDeskMoneyToken(rows.find((row) => /^paid$/i.test(row.label))?.value)
  if (paid && paid > 0) return paid
  const liquid = parseDeskMoneyToken(rows.find((row) => /liquid\s*zar/i.test(row.label))?.value)
  if (liquid && liquid > 0) return liquid
  return 0
}

/** This payout slice's ZAR (part amount on multi-part paid posts). */
export function resolvePartPaidZar(item: ActivityItem): number {
  if (typeof item.amount?.value === 'number' && item.amount.value > 0) {
    return Math.abs(item.amount.value)
  }
  const rows = item.deskLedgerRows || []
  const paid = parseDeskMoneyToken(rows.find((row) => /^paid$/i.test(row.label))?.value)
  if (paid && paid > 0) return paid
  return resolvePayoutZarAmount(item)
}

/** True when this order pays out in one payment (87.14 scope). */
export function isSinglePaymentPayout(item: ActivityItem): boolean {
  if (paidOutHasResidualQueued(item)) return false
  if (item.liquidNowMode === 'partial' || item.liquidNowMode === 'none') return false
  const zar = resolvePayoutZarAmount(item)
  if (!(zar > 0)) {
    // liquid_now before amount settles — treat as single (partial/none already excluded).
    return true
  }
  return zar <= DAILY_LIQUID_ZAR_CAP + 0.005
}

/** Parse desk reply: "Absa · Econometrica (Pty) Ltd · ··2139" */
export function parsePayoutReply(item: ActivityItem): {
  bankLabel: string
  holderName: string
  mask: string
} {
  const tag = String(item.payoutBankTag || '').trim()
  const reply = String(item.userReply || '').trim()
  const maskFromTag = tag.match(/··\d{2,4}|\*{2,}\d{2,4}/)?.[0]?.replace(/\*/g, '·') || ''
  const bankFromTag = tag.replace(/\s*(··|\*{2,})\d{2,4}\s*$/, '').trim()

  const parts = reply.split(/\s·\s/).map((p) => p.trim()).filter(Boolean)
  if (parts.length >= 3) {
    const bank = parts[0] || bankFromTag || 'Bank'
    const holder = parts.slice(1, -1).join(' · ') || parts[1] || ''
    const mask = parts[parts.length - 1]?.match(/··\d{2,4}/)?.[0] || maskFromTag
    return {
      bankLabel: mask ? `${bank.split(/\s+/)[0] || bank} ${mask}` : bank,
      holderName: holder,
      mask,
    }
  }
  if (parts.length === 2) {
    const bank = parts[0] || bankFromTag || 'Bank'
    const maybeMask = parts[1]?.match(/··\d{2,4}/)
    if (maybeMask) {
      return {
        bankLabel: `${bank.split(/\s+/)[0] || bank} ${maybeMask[0]}`,
        holderName: '',
        mask: maybeMask[0],
      }
    }
    return {
      bankLabel: maskFromTag
        ? `${(bankFromTag || bank).split(/\s+/)[0]} ${maskFromTag}`
        : bank,
      holderName: parts[1] || '',
      mask: maskFromTag,
    }
  }

  const bankShort = (bankFromTag || 'Bank').split(/\s+/)[0] || 'Bank'
  return {
    bankLabel: maskFromTag ? `${bankShort} ${maskFromTag}` : bankShort,
    holderName: '',
    mask: maskFromTag,
  }
}

export function formatClockHm(ms?: number): string {
  const d = ms && ms > 0 ? new Date(ms) : new Date()
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return `${hh}:${mm}`
}

export function formatAfterArrivedLabel(ms: number): string {
  const totalMin = Math.round(Math.max(0, ms) / 60_000)
  if (totalMin < 60) return `${Math.max(1, totalMin)} min after it arrived`
  const hours = Math.max(1, Math.round(totalMin / 60))
  return `${hours}${NBSP}h after it arrived`
}

function resolveArrivedAtMs(item: ActivityItem): number {
  if (typeof item.payoutArrivedAtMs === 'number' && item.payoutArrivedAtMs > 0) {
    return item.payoutArrivedAtMs
  }
  const landed = (item as { firstPayoutMznLandedAtMs?: number }).firstPayoutMznLandedAtMs
  if (typeof landed === 'number' && landed > 0) return landed
  return 0
}

function resolvePaidAtMs(item: ActivityItem): number {
  if (typeof item.payoutPaidAtMs === 'number' && item.payoutPaidAtMs > 0) {
    return item.payoutPaidAtMs
  }
  if (typeof item.createdAt === 'number' && item.createdAt > 0) return item.createdAt
  return Date.now()
}

export function resolveSinglePaidElapsed(item: ActivityItem): string {
  const arrived = resolveArrivedAtMs(item)
  if (!(arrived > 0)) return ''
  return formatAfterArrivedLabel(Math.max(60_000, resolvePaidAtMs(item) - arrived))
}

export function resolveSinglePaidFigures(item: ActivityItem): {
  zarPaid: number
  zarLabel: string
  bankShort: string
  bankLabel: string
  accountMask: string
  bankLogoSrc: string
  elapsedLabel: string
  paidClock: string
} {
  const zarPaid = resolvePartPaidZar(item)
  const parsed = parsePayoutReply(item)
  const bankShort = shortBankLabel(
    (parsed.bankLabel.split(/\s+/)[0] || 'Bank').trim()
  )
  const mask =
    parsed.mask ||
    String(item.payoutBankTag || '').match(/··\d{2,4}/)?.[0] ||
    ''
  const bankLabel = mask ? `${bankShort} ${mask}` : bankShort
  const tile = bankTileForBankName(bankShort)
  return {
    zarPaid,
    zarLabel: zarPaid > 0 ? formatDeskBoardZar(zarPaid) : 'Paid',
    bankShort,
    bankLabel,
    accountMask: mask,
    bankLogoSrc: tile?.src || '',
    elapsedLabel: resolveSinglePaidElapsed(item),
    paidClock: formatClockHm(resolvePaidAtMs(item)),
  }
}
