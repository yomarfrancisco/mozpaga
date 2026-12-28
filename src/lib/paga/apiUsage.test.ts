import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { credentialFromRequest, hashCredential } from './apiUsage'

describe('API usage hashing', () => {
  it('hashes credentials and never returns the raw key', () => {
    const hashed = hashCredential('paga_live_secret')
    assert.equal(hashed?.length, 16)
    assert.equal(hashed?.includes('paga_'), false)
    assert.equal(hashCredential('paga_live_secret'), hashed)
    assert.notEqual(hashCredential('other'), hashed)
    assert.equal(credentialFromRequest('Bearer paga_live_secret'), hashed)
    assert.equal(credentialFromRequest(null, 'paga_live_secret'), hashed)
    assert.equal(credentialFromRequest(null, null), null)
  })
})
