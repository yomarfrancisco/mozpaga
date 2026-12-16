import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  SHORT_ROUTING_AMOUNTS,
  amountPair,
  formatFullZar,
  formatShortZar,
  formatShortZarHeadline,
  routingHeadlineAmount,
} from './shortAmount'

describe('short rand amounts (boards 95.7 / 95.9, lowercase k m b)', () => {
  it('under R1 000 stays in full', () => {
    assert.equal(formatShortZar(750), 'R 750')
    assert.equal(formatShortZar(999), 'R 999')
  })
  it('thousands', () => {
    assert.equal(formatShortZar(1000), 'R 1.0k')
    assert.equal(formatShortZar(2500), 'R 2.5k')
    assert.equal(formatShortZar(10_000), 'R 10k')
    assert.equal(formatShortZar(12_400), 'R 12k')
    assert.equal(formatShortZar(999_000), 'R 999k')
  })
  it('millions, round half up', () => {
    assert.equal(formatShortZar(2_100_000), 'R 2.1m')
    assert.equal(formatShortZar(3_050_000), 'R 3.1m')
    assert.equal(formatShortZar(3_000_000), 'R 3.0m')
    assert.equal(formatShortZar(1_949_999), 'R 1.9m')
    assert.equal(formatShortZar(10_000_000), 'R 10m')
    assert.equal(formatShortZar(23_400_000), 'R 23m')
  })
  it('rounding up into the next unit moves to it', () => {
    assert.equal(formatShortZar(9_960), 'R 10k')
    assert.equal(formatShortZar(999_960), 'R 1.0m')
    assert.equal(formatShortZar(9_960_000), 'R 10m')
  })
  it('headline keeps its decimal', () => {
    assert.equal(formatShortZarHeadline(23_500_000), 'All'.slice(0, 0) + 'R\u00a023.5m')
    assert.equal(formatShortZarHeadline(10_000_000), 'R\u00a010m')
    assert.equal(formatShortZarHeadline(2_100_000), 'R\u00a02.1m')
    assert.equal(formatShortZarHeadline(5000), 'R\u00a05.0k')
  })
  it('the full amount is kept for the tap', () => {
    const p = amountPair(3_050_000, true)
    assert.equal(p.amountLabel, 'R 3.1m')
    assert.match(p.amountFull.replace(/\s/g, ''), /^R3050000$/)
  })

  it('full amounts are the default (boards 95.13 / 95.19)', () => {
    assert.equal(SHORT_ROUTING_AMOUNTS, false)
    assert.deepEqual(amountPair(3_050_000), {
      amountLabel: 'R 3 050 000',
      amountFull: 'R 3 050 000',
      amountOpen: 'R 3.1m',
    })
    assert.equal(amountPair(10_000_000).amountLabel, 'R 10 000 000')
    assert.equal(routingHeadlineAmount(23_522_000), 'R\u00a023\u00a0522\u00a0000')
  })

  it('the setting on gives the short form with the full amount for the tap', () => {
    const p = amountPair(3_050_000, true)
    assert.equal(p.amountLabel, 'R 3.1m')
    assert.equal(p.amountFull, 'R 3 050 000')
    assert.equal(amountPair(10_000_000, true).amountLabel, 'R 10m')
    assert.equal(amountPair(750, true).amountLabel, 'R 750')
    assert.equal(routingHeadlineAmount(23_500_000, true), 'R\u00a023.5m')
  })

  it('an open row rolls the full amount up into the short form (board 95.21)', () => {
    const open = (n: number) => amountPair(n, false).amountOpen
    assert.equal(open(2_140_000), 'R 2.1m')
    assert.equal(open(3_050_000), 'R 3.1m')
    assert.equal(open(10_000), 'R 10k')
    assert.equal(open(2_500), 'R 2.5k')
    assert.equal(open(10_000_000), 'R 10m')
    assert.equal(open(23_000_000), 'R 23m')
    assert.equal(open(750), 'R 750')
  })

  it('full amounts have no cents', () => {
    const p = amountPair(3_050_000, false)
    assert.equal(p.amountLabel, 'R 3 050 000')
    assert.equal(p.amountFull, 'R 3 050 000')
    assert.equal(amountPair(10_000_000, false).amountLabel, 'R 10 000 000')
    assert.equal(amountPair(738.68, false).amountLabel, 'R 739')
    assert.equal(routingHeadlineAmount(23_522_000, false), 'R\u00a023\u00a0522\u00a0000')
    assert.equal(formatFullZar(117_485.4), 'R 117 485')
  })
})
