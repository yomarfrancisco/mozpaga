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

  it('open parts and parts without a payout bank', () => {
    assert.deepEqual(partRoute({ paid: false, seed: 'x', destSrc: '/d.png' }), { bankLogos: ['/d.png'], routePlus: 0 })
    assert.deepEqual(partRoute({ paid: true, seed: 'x', destSrc: undefined }), { bankLogos: [], routePlus: 0 })
    const paid = partRoute({ paid: true, seed: 'x', destSrc: '/d.png' })
    assert.equal(paid.bankLogos.length, 2)
    assert.equal(paid.bankLogos[1], '/d.png')
  })
})
