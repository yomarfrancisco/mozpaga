import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  mergedEarnStatus,
  pairingUiFromStatuses,
  preferredAgentDoc,
} from './pairingStatus'

describe('pairingUiFromStatuses', () => {
  it('any active pairing is connected, even if another doc is none/waiting', () => {
    assert.equal(pairingUiFromStatuses('none', 'active'), 'connected')
    assert.equal(pairingUiFromStatuses('waiting', 'paused'), 'connected')
    assert.equal(pairingUiFromStatuses('active'), 'connected')
  })

  it('waiting only when nothing is active', () => {
    assert.equal(pairingUiFromStatuses('waiting', 'none'), 'waiting')
    assert.equal(pairingUiFromStatuses(undefined, 'waiting'), 'waiting')
  })

  it('offered when every doc is empty/revoked', () => {
    assert.equal(pairingUiFromStatuses('none', 'revoked'), 'offered')
    assert.equal(pairingUiFromStatuses(), 'offered')
  })
})

describe('preferredAgentDoc', () => {
  it('picks the live pairing over a stale waiting/none doc', () => {
    const paga = { status: 'active', name: 'Cursor' }
    const desk = { status: 'none', name: null }
    assert.equal(preferredAgentDoc(paga, desk), paga)
  })
})

describe('mergedEarnStatus', () => {
  it('active wins over paused/waiting', () => {
    assert.equal(mergedEarnStatus('paused', 'active'), 'active')
    assert.equal(mergedEarnStatus('waiting', 'paused'), 'paused')
  })
})
