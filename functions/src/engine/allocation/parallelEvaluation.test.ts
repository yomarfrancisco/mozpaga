import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { enumeratePotentialPaths } from './pathUniverse'
import { summariseGeneratedCandidates } from './parallelEvaluation'
import { DEFAULT_CARDS, DEFAULT_MACHINES } from '../../routing/inventory'
import { railByMachineId } from '../../settlement/register'

describe('parallel routing evaluation', () => {
  it('treats the 22,400 slice as structural identities, not verified accounts', () => {
    const universe = enumeratePotentialPaths()
    const mzMap: Record<string, string> = {
      fnb: 'fnb_mz',
      standard: 'standard_mz',
      bim: 'bim',
      bci: 'bci',
      moza: 'moza',
    }
    const zaMap: Record<string, string> = { fnb: 'fnb_za', capitec: 'capitec' }
    const pairs = new Set<string>()
    for (const card of DEFAULT_CARDS) {
      for (const machine of DEFAULT_MACHINES) {
        const mz = mzMap[card.mozBankId || '']
        const za = zaMap[railByMachineId(machine.id)?.acquirer || '']
        if (mz && za) pairs.add(`${mz}__${za}`)
      }
    }
    const summary = summariseGeneratedCandidates(universe, pairs, new Map())
    assert.equal(universe.length, 22_400)
    assert.equal(summary.structuralAccounts, true)
    assert.equal(summary.scorable, 0)
    assert.equal(summary.unknownRoom, 22_400)
    assert.equal(summary.operationalBankPair, 4_004)
    assert.equal(DEFAULT_CARDS.length * DEFAULT_MACHINES.length, 40)
  })
})
