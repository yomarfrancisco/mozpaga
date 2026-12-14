import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  formatDeskBoardMzn,
  formatDeskBoardZar,
  formatDeskMajorZar,
  parseDeskMoneyToken,
} from './deskMoneyFormat'

describe('parseDeskMoneyToken', () => {
  it('parses en-ZA Paid ledger without inflating to millions', () => {
    assert.equal(parseDeskMoneyToken('R100\u00a0000,00'), 100000)
    assert.equal(parseDeskMoneyToken('R100 000,00'), 100000)
    assert.equal(formatDeskMajorZar(parseDeskMoneyToken('R100 000,00')!), 'R 100 000')
  })

  it('parses en-US and MZN tokens', () => {
    assert.equal(parseDeskMoneyToken('R100,000.00'), 100000)
    assert.equal(parseDeskMoneyToken('436,660.13 MZN'), 436660.13)
    assert.equal(parseDeskMoneyToken('Mt 3 054 000'), 3054000)
  })
})

describe('formatDeskBoard amounts (87.13)', () => {
  it('keeps full figures under one million', () => {
    assert.equal(formatDeskBoardZar(100_000), 'R 100 000')
    assert.equal(formatDeskBoardMzn(423_000), 'Mt 423 000')
  })

  it('writes millions for large orders', () => {
    assert.equal(formatDeskBoardMzn(50_000_000), 'Mt 50 million')
    assert.equal(formatDeskBoardZar(11_800_000), 'R 11.8 million')
  })
})
