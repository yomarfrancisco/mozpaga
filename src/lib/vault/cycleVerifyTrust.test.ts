import assert from 'node:assert/strict'
import fs from 'node:fs'
import { describe, it } from 'node:test'
import { verifyCycleBundleInBrowser } from './cycleVerifyBrowser'
import {
  explorerUrlForCheckedTx,
  PAGA_PUBLISHED_PUBLISHER,
  resolveExpectedPublisher,
} from './cycleVerifyTrust'

const R2 = JSON.parse(
  fs.readFileSync('public/cycle-commitment/provider-partial-proof-r2.json', 'utf8'),
) as Record<string, unknown>
const BINDING = JSON.parse(
  fs.readFileSync('public/cycle-commitment/provider-partial-binding.json', 'utf8'),
) as { bindingSecretHex: string }

const ATTACKER = 'Attacker111111111111111111111111111111111'
const FORGED_EXPLORER = 'https://evil.example/phish'

function forgedProof() {
  return {
    ...R2,
    publisher: ATTACKER,
    explorerUrl: FORGED_EXPLORER,
  }
}

describe('cycle statement publishing key and explorer link', () => {
  it('does not take a blank publishing key from the pasted proof', () => {
    const forged = forgedProof()
    assert.equal(resolveExpectedPublisher('', PAGA_PUBLISHED_PUBLISHER), PAGA_PUBLISHED_PUBLISHER)
    assert.notEqual(resolveExpectedPublisher('', PAGA_PUBLISHED_PUBLISHER), forged.publisher)
    assert.equal(resolveExpectedPublisher('  UserEnteredKey111  ', PAGA_PUBLISHED_PUBLISHER), 'UserEnteredKey111')
    assert.equal(resolveExpectedPublisher('', ''), null)
  })

  it('builds the explorer link from the checked signature and network', () => {
    const forged = forgedProof()
    const url = explorerUrlForCheckedTx(forged.signature, 'mainnet-beta')
    assert.equal(
      url,
      `https://explorer.solana.com/tx/${String(R2.signature)}`,
    )
    assert.notEqual(url, forged.explorerUrl)
    assert.equal(explorerUrlForCheckedTx('javascript:alert(1)', 'mainnet-beta'), null)
    assert.equal(explorerUrlForCheckedTx(R2.signature, 'evil'), null)
  })

  it('rejects a forged proof when the publishing key box is blank', async () => {
    const forged = forgedProof()
    const expectedPublisher = resolveExpectedPublisher('', PAGA_PUBLISHED_PUBLISHER)
    assert.ok(expectedPublisher)
    const result = await verifyCycleBundleInBrowser({
      bundle: forged,
      rpcUrl: 'https://solana-rpc.publicnode.com',
      expectedPublisher,
      expectedNetwork: 'mainnet-beta',
      bindingSecretHex: BINDING.bindingSecretHex,
    })
    assert.equal(result.status, 'invalid')
    assert.match(result.reasons.join(' '), /publishing authority/)
    assert.equal(result.explorerUrl, explorerUrlForCheckedTx(forged.signature, 'mainnet-beta'))
    assert.notEqual(result.explorerUrl, FORGED_EXPLORER)
  })

  it('does not report a forged proof as current even if its own key is supplied as expected', async () => {
    const forged = forgedProof()
    const result = await verifyCycleBundleInBrowser({
      bundle: forged,
      rpcUrl: 'https://solana-rpc.publicnode.com',
      expectedPublisher: ATTACKER,
      expectedNetwork: 'mainnet-beta',
      bindingSecretHex: BINDING.bindingSecretHex,
    })
    assert.notEqual(result.status, 'current')
    assert.notEqual(result.explorerUrl, FORGED_EXPLORER)
  })
})
