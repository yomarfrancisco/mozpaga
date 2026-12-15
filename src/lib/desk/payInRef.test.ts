import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { ActivityItem } from '@/store/activity'
import { payInShortId, resolvePayInShortId } from '@/lib/desk/payInRef'

function item(partial: Record<string, unknown> & { id: string }): ActivityItem {
  return {
    kind: 'SYSTEM',
    title: '',
    createdAt: Date.now(),
    ...partial,
  } as ActivityItem
}

describe('payInShortId', () => {
  it('reads Moza paymentReference tail', () => {
    assert.equal(
      payInShortId(
        item({ id: 'f', paymentReference: 'WOLFMOZA20261214605', routingAction: 'fund_intro' })
      ),
      '4605'
    )
  })

  it('ignores synthetic liquid payout group ids', () => {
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
})

describe('resolvePayInShortId', () => {
  it('walks back to fund_intro when payout has no ref', () => {
    const fund = item({
      id: 'fund',
      routingAction: 'fund_intro',
      paymentReference: 'WOLFMOZA20261214605',
      createdAt: 100,
    })
    const payout = item({
      id: 'payout',
      routingAction: 'payout_confirmed',
      groupId: 'first-payout-confirmed-xyz-1',
      createdAt: 200,
    })
    assert.equal(resolvePayInShortId(payout, [fund, payout]), '4605')
  })
})
