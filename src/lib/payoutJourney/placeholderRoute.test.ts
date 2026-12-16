import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { placeholderRouteFor } from './placeholderRoute'
import { partRoute } from './partRoute'
import { ROUTE_BANK_KEYS } from './routeBanks'

describe('placeholder route', () => {
  it('is a pure function of the seed, within range, and varied', () => {
    const seen = new Set<string>()
    const plus = new Set<number>()
    for (let i = 0; i < 400; i++) {
      const a = placeholderRouteFor(`WOLFMOZA2026121${i}-s${i % 7}`)
      const b = placeholderRouteFor(`WOLFMOZA2026121${i}-s${i % 7}`)
      assert.deepEqual(a, b)
      assert.ok(ROUTE_BANK_KEYS.includes(a.sourceBank))
      assert.ok(a.between >= 0 && a.between <= 9)
      seen.add(a.sourceBank)
      plus.add(a.between)
    }
    assert.equal(seen.size, ROUTE_BANK_KEYS.length)
    assert.equal(plus.size, 10)
  })

  it('paid: full colour; open: whole expected route faint; both end at the payout bank, none shows Moza', () => {
    assert.deepEqual(partRoute({ paid: true, seed: 'x', destSrc: undefined }), {
      bankLogos: [],
      routePlus: 0,
      routeFaint: false,
    })
    let differ = 0
    for (let i = 0; i < 200; i++) {
      const paid = partRoute({ paid: true, seed: `s${i}`, destSrc: '/d.png' })
      const open = partRoute({ paid: false, seed: `s${i}`, destSrc: '/d.png' })
      for (const r of [paid, open]) {
        assert.equal(r.bankLogos.length, 2)
        assert.equal(r.bankLogos[1], '/d.png')
        assert.ok(!r.bankLogos[0]!.includes('moza'))
        assert.ok(r.routePlus >= 0 && r.routePlus <= 9)
      }
      assert.equal(paid.routeFaint, false)
      assert.equal(open.routeFaint, true)
      assert.deepEqual(paid, partRoute({ paid: true, seed: `s${i}`, destSrc: '/d.png' }))
      if (paid.bankLogos[0] !== open.bankLogos[0] || paid.routePlus !== open.routePlus) differ++
    }
    assert.ok(differ > 0, 'expected and paid routes are seeded separately, so they can differ')
  })
})
