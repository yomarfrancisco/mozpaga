import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { ActivityItem } from '@/store/activity'
import {
  buildMonthBucket,
  classifyActivityRole,
  defaultSelectedDay,
  formatEarningsTotal,
  formatPaymentDayLine,
  formatPaymentTotal,
  mondayFirstWeekday,
} from './activityMonth'
import { sastToUtcMs } from '@/lib/routing/routingTime'

function paid(partial: Partial<ActivityItem> & { id: string; zar: number; atMs: number }): ActivityItem {
  return {
    actor: { type: 'ai' },
    title: 'Paid',
    createdAt: partial.atMs,
    routingAction: 'payout_confirmed',
    payoutPaidAtMs: partial.atMs,
    amount: { currency: 'ZAR', value: partial.zar, sign: 'credit' },
    ...partial,
  }
}

describe('activityMonth', () => {
  it('starts December 2026 on Tuesday', () => {
    assert.equal(mondayFirstWeekday(2026, 12, 1), 1)
  })

  it('sums paid parts on the SAST day and ignores scheduled posts', () => {
    const day = sastToUtcMs(2026, 12, 16, 11, 0)
    const bucket = buildMonthBucket({
      year: 2026,
      month: 12,
      items: [
        paid({ id: 'a', zar: 800_000, atMs: day }),
        paid({ id: 'b', zar: 600_000, atMs: day + 60_000 }),
        {
          ...paid({ id: 'c', zar: 100_000, atMs: day }),
          routingAction: 'daily_liquid_zar_payout',
          payoutScheduled: true,
        },
      ],
      rewards: [],
      supplies: [],
      earnToLocal: (usd) => usd,
      suppliedToLocal: (usd) => usd,
      currentSuppliedLocal: 0,
      isCurrentMonth: true,
    })
    assert.equal(bucket.payments[15]?.amount, 1_400_000)
    assert.equal(bucket.payments[15]?.parts, 2)
    assert.equal(bucket.paymentTotal, 1_400_000)
    assert.equal(formatPaymentTotal(11_800_000, 'ZAR'), 'R 11.8m')
    assert.equal(formatPaymentDayLine(1_800_000, 2, 'ZAR'), 'R 1.8 million · 2 parts')
    assert.equal(formatEarningsTotal(61_410, 'MZN'), '+Mt 61 410')
  })

  it('places vault rewards on the cycle day', () => {
    const bucket = buildMonthBucket({
      year: 2026,
      month: 12,
      items: [],
      rewards: [{ kind: 'reward', amountUsdc: 10, atMs: sastToUtcMs(2026, 12, 17, 9, 40), cycleDay: '2026-12-16' }],
      supplies: [],
      earnToLocal: (usd) => usd * 64,
      suppliedToLocal: (usd) => usd,
      currentSuppliedLocal: 0,
      isCurrentMonth: true,
    })
    assert.equal(bucket.earnings[15]?.amount, 640)
    assert.equal(bucket.earningsTotal, 640)
  })

  it('defaults to today when today has activity, otherwise the latest active day', () => {
    const bucket = buildMonthBucket({
      year: 2026,
      month: 12,
      items: [paid({ id: 'a', zar: 1000, atMs: sastToUtcMs(2026, 12, 16, 12, 0) })],
      rewards: [],
      supplies: [],
      earnToLocal: (usd) => usd,
      suppliedToLocal: (usd) => usd,
      currentSuppliedLocal: 0,
      isCurrentMonth: true,
    })
    assert.equal(
      defaultSelectedDay({ bucket, role: 'payer', todayYear: 2026, todayMonth: 12, todayDay: 24 }),
      16
    )
    assert.equal(classifyActivityRole({ hasPayments: true, hasEarnings: true, southAfrican: false }), 'both')
    assert.equal(classifyActivityRole({ hasPayments: false, hasEarnings: false, southAfrican: false }), 'payer')
  })

  it('returns no selected day for an empty month', () => {
    const bucket = buildMonthBucket({
      year: 2026,
      month: 11,
      items: [],
      rewards: [],
      supplies: [],
      earnToLocal: (usd) => usd,
      suppliedToLocal: (usd) => usd,
      currentSuppliedLocal: 0,
      isCurrentMonth: false,
    })
    assert.equal(
      defaultSelectedDay({ bucket, role: 'payer', todayYear: 2026, todayMonth: 12, todayDay: 24 }),
      null
    )
  })
})
