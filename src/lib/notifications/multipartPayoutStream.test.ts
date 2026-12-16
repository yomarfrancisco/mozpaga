import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { ActivityItem } from '@/store/activity'
import { payInShortId, resolvePayInShortId } from '@/lib/desk/payInRef'
import {
  buildMultipartStreamCards,
  isAbsorbedIntoMultipartStream,
  isMultiPartPart1PaidOut,
  siblingPaidPartsForPayIn,
} from '@/lib/notifications/multipartPayoutStream'

function item(partial: Record<string, unknown> & { id: string }): ActivityItem {
  return {
    kind: 'SYSTEM',
    title: '',
    createdAt: Date.now(),
    ...partial,
  } as ActivityItem
}

describe('pay-in short id', () => {
  it('does not invent an id from liquid-zar-payout groupId digits', () => {
    assert.equal(
      payInShortId(
        item({
          id: 'liquid-zar-payout-2026-12-15',
          groupId: 'liquid-zar-payout-2026-12-15',
          routingAction: 'daily_liquid_zar_payout',
        })
      ),
      null
    )
  })

  it('resolves later payouts via earlier fund_intro reference', () => {
    const fund = item({
      id: 'fund-1',
      routingAction: 'fund_intro',
      paymentReference: 'WOLFMOZA20261214605',
      createdAt: 1_000,
    })
    const part1 = item({
      id: 'payout-1',
      routingAction: 'payout_confirmed',
      groupId: 'first-payout-confirmed-abc-1797282319206',
      amount: { value: 100_000, currency: 'ZAR', sign: 'debit' },
      mznResidual: 4_000_000,
      liquidNowMode: 'partial',
      payoutPaidAtMs: 2_000,
      createdAt: 2_000,
    })
    const part2 = item({
      id: 'liquid-zar-payout-2026-12-15',
      routingAction: 'daily_liquid_zar_payout',
      groupId: 'liquid-zar-payout-2026-12-15',
      amount: { value: 100_000, currency: 'ZAR', sign: 'debit' },
      payoutPaidAtMs: 3_000,
      createdAt: 3_000,
      payoutScheduled: false,
    })
    const feed = [fund, part1, part2]
    assert.equal(resolvePayInShortId(part1, feed), '4605')
    assert.equal(resolvePayInShortId(part2, feed), '4605')
    assert.equal(siblingPaidPartsForPayIn(part1, feed).length, 2)
  })
})

describe('multipart stream', () => {
  it('absorbs routing_plan once part 1 stream exists', () => {
    const fund = item({
      id: 'fund-1',
      routingAction: 'fund_intro',
      paymentReference: 'WOLFMOZA20261214605',
      createdAt: 1_000,
    })
    const routingPlan = {
      sentence: '',
      fundedMzn: 5_000_000,
      zarTotal: 1_069_134,
      zarLiquid: 100_000,
      mznResidual: 4_000_000,
      rate: 4.26,
      liquidPct: 0.09,
      legs: [
        {
          whenLabel: 'Now',
          subLabel: 'Paid',
          amountZar: 100_000,
          confidence: 'now',
          chip: 'Paid',
          landsAtMs: 2_000,
          channel: 'instant',
        },
        {
          whenLabel: '12:00',
          subLabel: 'Next',
          amountZar: 492_778,
          confidence: 'estimated',
          chip: 'Window',
          landsAtMs: 10_000,
          channel: 'card',
        },
      ],
      fullLiquidAtMs: 20_000,
      fullLiquidLabel: 'Today 21:00',
      payoutBankTag: 'Absa',
      note: '',
      cardZar: 0,
      eftZar: 0,
    }
    const part1 = item({
      id: 'payout-1',
      routingAction: 'payout_confirmed',
      amount: { value: 100_000, currency: 'ZAR', sign: 'debit' },
      mznResidual: 4_000_000,
      liquidNowMode: 'partial',
      payoutPaidAtMs: 2_000,
      createdAt: 2_000,
      routingPlan,
    })
    const plan = item({
      id: 'routing-plan-live',
      routingAction: 'routing_plan',
      mznResidual: 4_000_000,
      createdAt: 2_100,
      routingPlan,
    })
    const feed = [fund, part1, plan]
    assert.equal(isMultiPartPart1PaidOut(part1, feed), true)
    assert.equal(isAbsorbedIntoMultipartStream(plan, feed), true)
  })

  it('adds progress card when sibling part 2 is recorded, not when a slot time passes', () => {
    const fund = item({
      id: 'fund-1',
      routingAction: 'fund_intro',
      paymentReference: 'WOLFMOZA20261214605',
      createdAt: 1_000,
    })
    const planLegs = {
      sentence: '',
      fundedMzn: 5_000_000,
      zarTotal: 1_069_134,
      zarLiquid: 100_000,
      mznResidual: 4_000_000,
      rate: 4.26,
      liquidPct: 0.09,
      legs: [
        {
          whenLabel: 'Now',
          subLabel: 'Paid',
          amountZar: 100_000,
          confidence: 'now',
          chip: 'Paid',
          landsAtMs: 2_000,
          channel: 'instant',
        },
        {
          whenLabel: '12:00',
          subLabel: 'Next',
          amountZar: 492_778,
          confidence: 'estimated',
          chip: 'Window',
          landsAtMs: 5_000,
          channel: 'card',
        },
        {
          whenLabel: '15:00',
          subLabel: 'Later',
          amountZar: 105_762,
          confidence: 'estimated',
          chip: 'Window',
          landsAtMs: 8_000,
          channel: 'card',
        },
      ],
      fullLiquidAtMs: 12_000,
      fullLiquidLabel: 'Today 21:00',
      payoutBankTag: 'Absa',
      note: '',
      cardZar: 0,
      eftZar: 0,
    }
    const part1 = item({
      id: 'payout-1',
      routingAction: 'payout_confirmed',
      amount: { value: 100_000, currency: 'ZAR', sign: 'debit' },
      mznResidual: 4_000_000,
      liquidNowMode: 'partial',
      payoutPaidAtMs: 2_000,
      createdAt: 2_000,
      routingPlan: planLegs,
    })
    const feedOnlyPart1 = [fund, part1]
    // Earlier-flow pay-in: only what really happened. Nothing planned, no countdown,
    // no invented reroute — even though the stored plan has estimated times and part 1's
    // "next" leg time (5_000) is already in the past at now=6_000.
    const cardsClockOnly = buildMultipartStreamCards(part1, feedOnlyPart1, 6_000)
    assert.equal(cardsClockOnly.length, 1)
    assert.equal(cardsClockOnly[0]!.kind, 'plan')
    assert.equal(cardsClockOnly[0]!.timerValue, '')
    assert.equal(cardsClockOnly.filter((c) => c.kind === 'reroute').length, 0)
    const rows = cardsClockOnly[0]!.groups.flatMap((g) => g.rows)
    assert.deepEqual(
      rows.map((r) => r.status),
      ['paid']
    )

    const part2 = item({
      id: 'liquid-zar-payout-2026-12-15',
      routingAction: 'daily_liquid_zar_payout',
      amount: { value: 100_000, currency: 'ZAR', sign: 'debit' },
      payoutPaidAtMs: 4_000,
      createdAt: 4_000,
      payoutScheduled: false,
    })
    const cards = buildMultipartStreamCards(part1, [fund, part1, part2], 6_000)
    assert.equal(cards.filter((c) => c.kind === 'progress').length, 1)
    assert.equal(cards.find((c) => c.kind === 'progress')?.subtitle, '2 parts paid so far.')
    assert.equal(cards.filter((c) => c.kind === 'reroute' || c.kind === 'all_paid').length, 0)
    // Only real paid rows, no pending/active rows.
    for (const card of cards) {
      for (const row of card.groups.flatMap((g) => g.rows)) assert.equal(row.status, 'paid')
    }
  })

  it('hides a journey\'s slot payouts inside its own waiting post', () => {
    const waiting = item({
      id: 'journey-post-J1',
      routingAction: 'journey_waiting',
      journeyId: 'J1',
      paymentReference: 'REF1',
    })
    const paid = item({
      id: 'journey-payout-J1-s1-1',
      routingAction: 'daily_liquid_zar_payout',
      journeyId: 'J1',
      paymentReference: 'REF1',
      payoutPaidAtMs: 5_000,
    })
    const moved = item({ id: 'journey-move-J1-s1-1', routingAction: 'part_rerouted', journeyId: 'J1' })
    const other = item({
      id: 'journey-payout-J2-s1-1',
      routingAction: 'daily_liquid_zar_payout',
      journeyId: 'J2',
      payoutPaidAtMs: 6_000,
    })
    const feed = [waiting, paid, moved, other]
    assert.equal(isAbsorbedIntoMultipartStream(paid, feed), true)
    assert.equal(isAbsorbedIntoMultipartStream(moved, feed), true)
    assert.equal(isAbsorbedIntoMultipartStream(waiting, feed), false)
    assert.equal(isAbsorbedIntoMultipartStream(other, feed), false)
  })
})
