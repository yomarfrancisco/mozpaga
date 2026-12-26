import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  CORRIDOR_BANKS,
  PATH_UNIVERSE_SIZE,
  enumeratePotentialPaths,
  scorePotentialPaths,
} from './pathUniverse'

describe('path universe', () => {
  it('enumerates 22,400 potential paths across 15 banks', () => {
    const paths = enumeratePotentialPaths()
    assert.equal(CORRIDOR_BANKS.length, 15)
    assert.equal(PATH_UNIVERSE_SIZE, 22_400)
    assert.equal(paths.length, 22_400)
    assert.equal(new Set(paths.map((path) => path.id)).size, 22_400)
  })

  it('scores every potential path', () => {
    const scored = scorePotentialPaths(enumeratePotentialPaths(), (path) => path.amountZar)
    assert.equal(scored.length, 22_400)
    assert.ok(scored[0].delivery >= scored[scored.length - 1].delivery)
  })
})
