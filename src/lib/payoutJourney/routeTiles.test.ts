import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { routeTiles } from './routeTiles'

const banks = (n: number) => Array.from({ length: n }, (_, i) => `/b${i}.png`)
const show = (n: number, state: 'closed' | 'open') =>
  routeTiles({ payInSrc: '/moza.png', banks: banks(n), destSrc: '/absa.png' })
    .filter((t) => t[state])
    .map((t) => (t.kind === 'more' ? `+${t.n}` : t.src))

describe('route tiles', () => {
  it('closed: always two tiles, a single bank or a "+N", then the payout bank', () => {
    assert.deepEqual(show(1, 'closed'), ['/b0.png', '/absa.png'])
    for (let n = 2; n <= 9; n++) assert.deepEqual(show(n, 'closed'), [`+${n}`, '/absa.png'])
  })

  it('open: Moza, each bank in between, the payout bank (one bank: Moza → FNB → Absa)', () => {
    assert.deepEqual(show(1, 'open'), ['/moza.png', '/b0.png', '/absa.png'])
    assert.deepEqual(show(2, 'open'), ['/moza.png', '/b0.png', '/b1.png', '/absa.png'])
    assert.deepEqual(show(3, 'open'), ['/moza.png', '/b0.png', '/b1.png', '/b2.png', '/absa.png'])
  })

  it('open: never more than 5 tiles; beyond that Moza, first two banks, "+N" for the rest, payout bank', () => {
    for (let n = 1; n <= 9; n++) assert.ok(show(n, 'open').length <= 5)
    assert.deepEqual(show(4, 'open'), ['/moza.png', '/b0.png', '/b1.png', '+2', '/absa.png'])
    assert.deepEqual(show(9, 'open'), ['/moza.png', '/b0.png', '/b1.png', '+7', '/absa.png'])
  })

  it('the payout bank is in both states and Moza only in the open one', () => {
    for (let n = 1; n <= 9; n++) {
      const t = routeTiles({ payInSrc: '/moza.png', banks: banks(n), destSrc: '/absa.png' })
      assert.ok(t.find((x) => x.key === 'dest')!.closed && t.find((x) => x.key === 'dest')!.open)
      const moza = t.find((x) => x.key === 'payin')!
      assert.ok(moza.open && !moza.closed)
    }
  })
})
