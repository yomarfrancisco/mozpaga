import assert from 'node:assert/strict'
import { describe, it, beforeEach } from 'node:test'
import {
  handleSandboxDeskTool,
  handleSandboxPair,
  handleSandboxPublicProof,
  handleSandboxVault,
} from './handler'
import { SANDBOX_API_KEY, SANDBOX_PAYMENT_REFERENCE, SANDBOX_PROOF_ID } from './fixtures'
import { resetSandboxRateLimitForTests, SANDBOX_RATE_LIMIT_PER_MINUTE } from './rateLimit'

describe('sandbox handler', () => {
  beforeEach(() => {
    resetSandboxRateLimitForTests()
  })

  it('pairs with the public sandbox code and rejects a live-looking code', () => {
    const paired = handleSandboxPair({ code: 'SANDBOX', name: 'Cursor' }, 'test-ip')
    assert.equal(paired.status, 200)
    assert.equal(paired.json.api_key, SANDBOX_API_KEY)
    const rejected = handleSandboxPair({ code: 'ABCD-EFGH' }, 'test-ip')
    assert.equal(rejected.status, 400)
  })

  it('returns a partial sandbox journey and a published first-part proof', () => {
    const payments = handleSandboxDeskTool({
      tool: 'get_payments',
      body: {},
      authorization: `Bearer ${SANDBOX_API_KEY}`,
      ip: 'test-ip',
    })
    assert.equal(payments.status, 200)
    const journeys = payments.json.journeys as Array<{ paymentReference: string; slots: Array<{ status: string }> }>
    const partial = journeys.find((journey) => journey.paymentReference === SANDBOX_PAYMENT_REFERENCE)
    assert.ok(partial)
    assert.deepEqual(
      partial?.slots.map((slot) => slot.status),
      ['paid', 'moved', 'planned'],
    )

    const proof = handleSandboxDeskTool({
      tool: 'get_proof',
      body: { paymentReference: SANDBOX_PAYMENT_REFERENCE },
      authorization: `Bearer ${SANDBOX_API_KEY}`,
      ip: 'test-ip',
    })
    assert.equal(proof.status, 200)
    assert.equal(proof.json.status, 'partial')
    const publicProof = handleSandboxPublicProof(SANDBOX_PROOF_ID, 'test-ip')
    assert.equal(publicProof.status, 200)
    assert.equal(publicProof.json.id, SANDBOX_PROOF_ID)
  })

  it('returns unassessed sandbox cycle-risk and enforces the sandbox key', () => {
    const denied = handleSandboxVault({
      method: 'GET',
      segments: ['cycle-risk'],
      body: {},
      authorization: null,
      ip: 'test-ip',
    })
    assert.equal(denied.status, 401)
    const risk = handleSandboxVault({
      method: 'GET',
      segments: ['cycle-risk'],
      body: {},
      authorization: `Bearer ${SANDBOX_API_KEY}`,
      ip: 'test-ip',
    })
    assert.equal(risk.status, 200)
    assert.equal(risk.json.risk, null)
    assert.equal(risk.json.level, 'unassessed')
    assert.ok(risk.json.indicators)
  })

  it('returns 429 after the sandbox per-key cap', () => {
    for (let i = 0; i < SANDBOX_RATE_LIMIT_PER_MINUTE; i += 1) {
      const ok = handleSandboxDeskTool({
        tool: 'get_rates',
        body: {},
        authorization: `Bearer ${SANDBOX_API_KEY}`,
        ip: 'test-ip',
      })
      assert.equal(ok.status, 200)
    }
    const limited = handleSandboxDeskTool({
      tool: 'get_rates',
      body: {},
      authorization: `Bearer ${SANDBOX_API_KEY}`,
      ip: 'test-ip',
    })
    assert.equal(limited.status, 429)
  })
})
