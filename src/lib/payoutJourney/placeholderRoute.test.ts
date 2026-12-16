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
      assert.ok(ROUTE_BANK_KEYS.includes(a.middleBank))
      assert.ok(a.between >= 1 && a.between <= 9)
      seen.add(a.middleBank)
      plus.add(a.between)
    }
    assert.equal(seen.size, ROUTE_BANK_KEYS.length)
    assert.equal(plus.size, 9)
  })

  it('open parts are dotted; paid parts have a middle; no payout bank, no route', () => {
    const moza = '/assets/banks/bank-moza.png'
    assert.deepEqual(partRoute({ paid: false, seed: 'x', destSrc: '/d.png' }), {
      bankLogos: [moza, '/d.png'],
      routePlus: 0,
      routeDotted: true,
    })
    assert.deepEqual(partRoute({ paid: true, seed: 'x', destSrc: undefined }), {
      bankLogos: [],
      routePlus: 0,
      routeDotted: false,
    })
    let singles = 0
    let pluses = 0
    for (let i = 0; i < 200; i++) {
      const r = partRoute({ paid: true, seed: `s${i}`, destSrc: '/d.png' })
      assert.equal(r.routeDotted, false)
      assert.equal(r.bankLogos[0], moza)
      assert.equal(r.bankLogos[r.bankLogos.length - 1], '/d.png')
      if (r.routePlus > 0) {
        pluses++
        assert.equal(r.bankLogos.length, 2)
        assert.ok(r.routePlus >= 2 && r.routePlus <= 9)
      } else {
        singles++
        assert.equal(r.bankLogos.length, 3)
      }
    }
    assert.ok(singles > 0 && pluses > 0)
  })
})
