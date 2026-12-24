/**
 * Month-by-month payments and earnings for the profile Activity page.
 * Days follow the SAST desk calendar. Figures come from paid payout posts
 * and vault reward events — never from sample design numbers.
 */

import type { ActivityItem } from '@/store/activity'
import { resolvePartPaidZar } from '@/lib/notifications/singlePaymentPayout'
import { sastParts } from '@/lib/routing/routingTime'
import { formatDeskBoardMzn, formatDeskBoardZar, formatDeskMajorMzn, formatDeskMajorZar } from '@/lib/desk/deskMoneyFormat'

export type ActivityRole = 'payer' | 'earner' | 'both'

export type DayMoney = {
  day: number
  amount: number
  parts: number
}

export type MonthBucket = {
  year: number
  month: number
  daysInMonth: number
  payments: DayMoney[]
  earnings: DayMoney[]
  paymentTotal: number
  earningsTotal: number
  sentMzn: number
  investedLocal: number
}

export type VaultRewardEvent = {
  kind: string
  amountUsdc: number
  atMs: number
  cycleDay?: string
}

const MONTHS_EN = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

const MONTHS_PT = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
]

const WEEKDAYS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const WEEKDAYS_PT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
const MONTHS_SHORT_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const MONTHS_SHORT_PT = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']

export function monthName(month: number, language: 'en' | 'pt'): string {
  const names = language === 'pt' ? MONTHS_PT : MONTHS_EN
  return names[Math.max(1, Math.min(12, month)) - 1] || ''
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

/** Monday-first weekday index (0 = Monday) for a SAST calendar day. */
export function mondayFirstWeekday(year: number, month: number, day: number): number {
  const utc = Date.UTC(year, month - 1, day)
  const sundayFirst = new Date(utc).getUTCDay()
  return (sundayFirst + 6) % 7
}

export function isPaidPayoutItem(item: ActivityItem): boolean {
  if (item.routingAction === 'payout_confirmed') return true
  if (item.routingAction !== 'daily_liquid_zar_payout') return false
  if (item.payoutScheduled === true) return false
  return !/^scheduled$/i.test(String(item.deskPendingChip || ''))
}

export function payoutAtMs(item: ActivityItem): number {
  if (typeof item.payoutPaidAtMs === 'number' && item.payoutPaidAtMs > 0) return item.payoutPaidAtMs
  return item.createdAt || 0
}

function emptyDays(count: number): DayMoney[] {
  return Array.from({ length: count }, (_, i) => ({ day: i + 1, amount: 0, parts: 0 }))
}

function addDay(days: DayMoney[], day: number, amount: number, parts = 1) {
  const row = days[day - 1]
  if (!row || !(amount > 0)) return
  row.amount += amount
  row.parts += parts
}

function isMznSentItem(item: ActivityItem): boolean {
  if (item.amount?.currency === 'MZN' && (item.amount.value || 0) > 0) {
    if (
      item.kind === 'mzn_deposited' ||
      item.kind === 'EXTERNAL_DEPOSIT_CONFIRMED' ||
      item.kind === 'DEPOSIT_CREDITED' ||
      item.kind === 'payment_received' ||
      item.kind === 'payment_sent'
    ) {
      return true
    }
  }
  return false
}

export function cycleDayParts(cycleDay: string | undefined, atMs: number): { year: number; month: number; day: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(cycleDay || '').trim())
  if (m) {
    return { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) }
  }
  if (!(atMs > 0)) return null
  const p = sastParts(atMs)
  return { year: p.year, month: p.month, day: p.day }
}

export function buildMonthBucket(params: {
  year: number
  month: number
  items: ActivityItem[]
  rewards: VaultRewardEvent[]
  supplies: VaultRewardEvent[]
  earnToLocal: (usd: number) => number
  suppliedToLocal: (usd: number) => number
  currentSuppliedLocal: number
  isCurrentMonth: boolean
  todayDay?: number
  todayEarnLocal?: number
}): MonthBucket {
  const count = daysInMonth(params.year, params.month)
  const payments = emptyDays(count)
  const earnings = emptyDays(count)
  let sentMzn = 0
  let investedUsd = 0

  for (const item of params.items) {
    if (isPaidPayoutItem(item)) {
      const at = payoutAtMs(item)
      if (!(at > 0)) continue
      const p = sastParts(at)
      if (p.year !== params.year || p.month !== params.month) continue
      addDay(payments, p.day, resolvePartPaidZar(item), 1)
    }
    if (isMznSentItem(item)) {
      const at = item.createdAt || 0
      if (!(at > 0)) continue
      const p = sastParts(at)
      if (p.year !== params.year || p.month !== params.month) continue
      sentMzn += Math.abs(item.amount?.value || 0)
    }
  }

  // Prefer unique order fundedMzn when deposit posts are missing.
  if (!(sentMzn > 0)) {
    const seen = new Set<string>()
    for (const item of params.items) {
      const funded = item.routingPlan?.fundedMzn
      if (!(typeof funded === 'number' && funded > 0)) continue
      const key = String(item.txId || item.id)
      if (seen.has(key)) continue
      const at = item.createdAt || 0
      if (!(at > 0)) continue
      const p = sastParts(at)
      if (p.year !== params.year || p.month !== params.month) continue
      seen.add(key)
      sentMzn += funded
    }
  }

  for (const reward of params.rewards) {
    if (reward.kind !== 'reward') continue
    const parts = cycleDayParts(reward.cycleDay, reward.atMs)
    if (!parts || parts.year !== params.year || parts.month !== params.month) continue
    addDay(earnings, parts.day, params.earnToLocal(reward.amountUsdc), 1)
  }

  // Position keeps today's earn even before a reward event is listed.
  if (
    params.isCurrentMonth &&
    params.todayDay &&
    (params.todayEarnLocal || 0) > 0 &&
    !((earnings[params.todayDay - 1]?.amount || 0) > 0)
  ) {
    addDay(earnings, params.todayDay, params.todayEarnLocal || 0, 1)
  }

  for (const supply of params.supplies) {
    if (supply.kind !== 'deposit_confirmed') continue
    const parts = cycleDayParts(undefined, supply.atMs)
    if (!parts || parts.year !== params.year || parts.month !== params.month) continue
    investedUsd += Math.max(0, supply.amountUsdc)
  }

  let investedLocal = params.suppliedToLocal(investedUsd)
  if (!(investedLocal > 0) && params.isCurrentMonth) {
    investedLocal = Math.max(0, params.currentSuppliedLocal)
  }

  return {
    year: params.year,
    month: params.month,
    daysInMonth: count,
    payments,
    earnings,
    paymentTotal: payments.reduce((s, d) => s + d.amount, 0),
    earningsTotal: earnings.reduce((s, d) => s + d.amount, 0),
    sentMzn,
    investedLocal,
  }
}

export function monthHasActivity(bucket: MonthBucket, role: ActivityRole): boolean {
  if (role !== 'earner' && bucket.paymentTotal > 0) return true
  if (role !== 'payer' && bucket.earningsTotal > 0) return true
  return false
}

export function dayHasActivity(bucket: MonthBucket, day: number, role: ActivityRole): boolean {
  const pay = bucket.payments[day - 1]?.amount || 0
  const earn = bucket.earnings[day - 1]?.amount || 0
  if (role !== 'earner' && pay > 0) return true
  if (role !== 'payer' && earn > 0) return true
  return false
}

export function defaultSelectedDay(params: {
  bucket: MonthBucket
  role: ActivityRole
  todayYear: number
  todayMonth: number
  todayDay: number
}): number | null {
  if (!monthHasActivity(params.bucket, params.role)) return null
  const sameMonth =
    params.bucket.year === params.todayYear && params.bucket.month === params.todayMonth
  if (sameMonth && dayHasActivity(params.bucket, params.todayDay, params.role)) {
    return params.todayDay
  }
  for (let day = params.bucket.daysInMonth; day >= 1; day--) {
    if (sameMonth && day > params.todayDay) continue
    if (dayHasActivity(params.bucket, day, params.role)) return day
  }
  if (sameMonth) return params.todayDay
  return null
}

export function classifyActivityRole(params: {
  hasPayments: boolean
  hasEarnings: boolean
  southAfrican: boolean
}): ActivityRole {
  if (params.hasPayments && params.hasEarnings) return 'both'
  if (params.hasEarnings) return 'earner'
  if (params.hasPayments) return 'payer'
  return params.southAfrican ? 'earner' : 'payer'
}

function compactMillions(amount: number, prefix: string): string | null {
  const n = Math.abs(amount)
  if (!(n >= 1_000_000)) return null
  const millions = Math.round((n / 1_000_000) * 10) / 10
  const body = Math.abs(millions - Math.round(millions)) < 0.05 ? String(Math.round(millions)) : millions.toFixed(1)
  return `${prefix} ${body}m`
}

export function formatPaymentTotal(amount: number, currency: 'ZAR' | 'MZN'): string {
  if (!(amount > 0)) return currency === 'ZAR' ? 'R 0' : 'Mt 0'
  const compact = compactMillions(amount, currency === 'ZAR' ? 'R' : 'Mt')
  if (compact) return compact
  return currency === 'ZAR' ? formatDeskMajorZar(amount) : formatDeskMajorMzn(amount)
}

export function formatEarningsTotal(amount: number, currency: 'ZAR' | 'MZN'): string {
  if (!(amount > 0)) return currency === 'ZAR' ? '+R 0' : '+Mt 0'
  const compact = compactMillions(amount, currency === 'ZAR' ? '+R' : '+Mt')
  if (compact) return compact
  const major = currency === 'ZAR' ? formatDeskMajorZar(amount) : formatDeskMajorMzn(amount)
  return `+${major}`
}

function millionWords(amount: number): string | null {
  const n = Math.abs(amount)
  if (!(n >= 1_000_000)) return null
  const millions = Math.round((n / 1_000_000) * 10) / 10
  if (Math.abs(millions - Math.round(millions)) < 0.05) return `${Math.round(millions)} million`
  return `${millions.toFixed(1)} million`
}

export function formatPaymentDayLine(amount: number, parts: number, currency: 'ZAR' | 'MZN'): string {
  const words = millionWords(amount)
  const figure =
    words != null
      ? `${currency === 'ZAR' ? 'R' : 'Mt'} ${words}`
      : currency === 'ZAR'
        ? formatDeskBoardZar(amount)
        : formatDeskBoardMzn(amount)
  if (parts > 1) return `${figure} · ${parts} parts`
  return figure
}

export function formatEarningsDayLine(amount: number, currency: 'ZAR' | 'MZN'): string {
  return formatEarningsTotal(amount, currency)
}

export function formatSentNote(amountMzn: number): string {
  const compact = compactMillions(amountMzn, 'Mt')
  const figure = compact || (amountMzn > 0 ? formatDeskMajorMzn(amountMzn) : 'Mt 0')
  return `${figure} sent`
}

export function formatInvestedNote(amountLocal: number, currency: 'ZAR' | 'MZN'): string {
  if (currency === 'ZAR') {
    const compact = compactMillions(amountLocal, 'R')
    const figure = compact || (amountLocal > 0 ? formatDeskMajorZar(amountLocal) : 'R 0')
    return `${figure} invested`
  }
  const n = Math.abs(amountLocal)
  if (n >= 1_000_000) {
    const millions = Math.round((n / 1_000_000) * 100) / 100
    const body =
      Math.abs(millions - Math.round(millions)) < 0.005
        ? String(Math.round(millions))
        : millions.toFixed(2).replace(/0$/, '')
    return `Mt ${body}m invested`
  }
  const figure = amountLocal > 0 ? formatDeskMajorMzn(amountLocal) : 'Mt 0'
  return `${figure} invested`
}

export function formatDayTitle(
  year: number,
  month: number,
  day: number,
  language: 'en' | 'pt'
): string {
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay()
  const wd = (language === 'pt' ? WEEKDAYS_PT : WEEKDAYS_EN)[weekday]
  const mon = (language === 'pt' ? MONTHS_SHORT_PT : MONTHS_SHORT_EN)[month - 1]
  return `${wd} ${day} ${mon}`
}

export function paidItemsForDay(items: ActivityItem[], year: number, month: number, day: number): ActivityItem[] {
  return items
    .filter((item) => {
      if (!isPaidPayoutItem(item)) return false
      const at = payoutAtMs(item)
      if (!(at > 0)) return false
      const p = sastParts(at)
      return p.year === year && p.month === month && p.day === day
    })
    .sort((a, b) => payoutAtMs(a) - payoutAtMs(b))
}
