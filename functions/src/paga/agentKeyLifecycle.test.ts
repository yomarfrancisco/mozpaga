import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { looksLikeAgentApiKey } from './unifiedAgentCore'

describe('looksLikeAgentApiKey', () => {
  it('detects pairing keys and ignores owner session tokens', () => {
    assert.equal(looksLikeAgentApiKey('paga_example'), true)
    assert.equal(looksLikeAgentApiKey('  paga_example'), true)
    assert.equal(looksLikeAgentApiKey('eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.owner'), false)
    assert.equal(looksLikeAgentApiKey(''), false)
  })
})
