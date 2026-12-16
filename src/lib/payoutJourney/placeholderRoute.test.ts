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
      assert.ok(a.banks >= 1 && a.banks <= 9)
      seen.add(a.sourceBank)
      plus.add(a.banks)
    }
    assert.equal(seen.size, ROUTE_BANK_KEYS.length)
    assert.equal(plus.size, 9)
  })

  it('lists every bank in order: 1–9 of them, none repeating its neighbour, never the payout bank', () => {
    for (let i = 0; i < 300; i++) {
      for (const avoid of [null, 'ABSA' as const]) {
        const r = placeholderRouteFor(`seed-${i}`, avoid)
        assert.equal(r.bankKeys.length, r.banks)
        assert.equal(r.bankKeys[0], r.sourceBank)
        r.bankKeys.forEach((k, j) => {
          if (avoid) assert.notEqual(k, avoid)
          if (j > 0) assert.notEqual(k, r.bankKeys[j - 1])
        })
      }
    }
  })

  it('paid: full colour; open: whole expected route faint; both end at the payout bank, none shows Moza', () => {
    assert.deepEqual(partRoute({ paid: true, seed: 'x', destSrc: undefined }), {
      bankLogos: [],
      routePlus: 0,
      routeBanks: [],
      routeFaint: false,
    })
    let differ = 0
    let single = 0
    let multi = 0
    for (let i = 0; i < 200; i++) {
      const paid = partRoute({ paid: true, seed: `s${i}`, destSrc: '/d.png' })
      const open = partRoute({ paid: false, seed: `s${i}`, destSrc: '/d.png' })
      for (const r of [paid, open]) {
        // Exactly two tiles: a bank or "+N" (N 2–9), then the payout bank.
        assert.equal(r.bankLogos.length + (r.routePlus > 0 ? 1 : 0), 2)
        assert.equal(r.bankLogos[r.bankLogos.length - 1], '/d.png')
        assert.ok(r.bankLogos.every((l) => !l.includes('moza')))
        assert.ok(r.routePlus === 0 || (r.routePlus >= 2 && r.routePlus <= 9))
      }
      assert.equal(paid.routeFaint, false)
      assert.equal(open.routeFaint, true)
      assert.equal(paid.routeBanks.length >= 1 && paid.routeBanks.length <= 9, true)
      assert.equal(paid.routePlus === 0 ? paid.routeBanks.length === 1 : paid.routeBanks.length === paid.routePlus, true)
      assert.deepEqual(paid, partRoute({ paid: true, seed: `s${i}`, destSrc: '/d.png' }))
      if (paid.bankLogos[0] !== open.bankLogos[0] || paid.routePlus !== open.routePlus) differ++
      if (paid.routePlus === 0) single++
      else multi++
    }
    assert.ok(single > 0 && multi > 0, 'both a single bank and "+N" occur')
    assert.ok(differ > 0, 'expected and paid routes are seeded separately, so they can differ')
  })
})
