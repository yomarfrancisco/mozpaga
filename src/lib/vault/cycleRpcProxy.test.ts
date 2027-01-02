import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  cycleRpcHostAllowed,
  cycleRpcOriginAllowed,
  cycleRpcRequestAllowed,
} from './cycleRpcProxy'

describe('public cycle Solana connection', () => {
  it('answers only on PAGA hosts', () => {
    assert.equal(cycleRpcHostAllowed('www.mozpaga.xyz'), true)
    assert.equal(cycleRpcHostAllowed('mozpaga.xyz'), true)
    assert.equal(cycleRpcHostAllowed('localhost:5173'), true)
    assert.equal(cycleRpcHostAllowed('gob-cash-git-cursor-proofs-mainnet-demo.vercel.app'), true)
    assert.equal(cycleRpcHostAllowed('evil.example'), false)
    assert.equal(cycleRpcHostAllowed('other-app.vercel.app'), false)
  })

  it('rejects a browser call from another site', () => {
    assert.equal(cycleRpcOriginAllowed('https://www.mozpaga.xyz', 'www.mozpaga.xyz'), true)
    assert.equal(cycleRpcOriginAllowed(null, 'www.mozpaga.xyz'), true)
    assert.equal(cycleRpcOriginAllowed('https://evil.example', 'www.mozpaga.xyz'), false)
  })

  it('forwards only the read methods the checker needs', () => {
    assert.equal(cycleRpcRequestAllowed({ method: 'getTransaction' }), true)
    assert.equal(cycleRpcRequestAllowed({ method: 'getSignaturesForAddress' }), true)
    assert.equal(cycleRpcRequestAllowed({ method: 'sendTransaction' }), false)
    assert.equal(cycleRpcRequestAllowed({ method: 'getBalance' }), false)
  })
})
