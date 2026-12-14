import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { formatShortFundReference, formatShortNib } from './fundIntroDisplay'

describe('fundIntroDisplay', () => {
  it('shortens a 21-digit NIB to first/last 4', () => {
    assert.equal(formatShortNib('000800006256068410128'), '0008 ···· 0128')
  })

  it('formats WOLF + last 4 digits for the bubble', () => {
    assert.equal(formatShortFundReference('WOLFMOZA202612118188'), 'WOLF 8188')
    assert.equal(formatShortFundReference('WOLFMOZA20261211346'), 'WOLF 1346')
  })
})
