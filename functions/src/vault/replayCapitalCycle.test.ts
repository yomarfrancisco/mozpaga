import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  REPLAY_DEPOSIT_USDC,
  formatReplayOutput,
  replayCapitalCycle,
} from './replayCapitalCycle'

describe('replayCapitalCycle', () => {
  it('replays the same eight steps and numbers every time', () => {
    const first = replayCapitalCycle()
    const second = replayCapitalCycle()
    assert.equal(formatReplayOutput(first), formatReplayOutput(second))
    const text = formatReplayOutput(first)
    for (const step of [
      'Step 1. A provider deposits USDC through Phantom.',
      'Step 2. The deposit is recognised and reconciled.',
      "Step 3. An agent receives its owner's mandate.",
      'Step 4. A settlement request arrives that is larger than the desk float.',
      'Step 5. Residual vault USDC is committed to it.',
      'Step 6. The banks settle and the evidence is matched.',
      'Step 7. Realised margin is attributed to the vault-funded legs.',
      "Step 8. The provider's reward and principal are reconciled.",
    ]) {
      assert.match(text, new RegExp(step.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
    }
    assert.match(text, /Simulated: the Solana Pay transfer/)
    assert.match(text, /Simulated: bank settlement/)
    assert.equal(first.recognisedUsdc, REPLAY_DEPOSIT_USDC)
    assert.equal(first.filledUsdc, 2000)
    assert.equal(first.deskFundedZar, 100_000)
    assert.equal(first.vaultFundedZar, 36_200)
    assert.equal(first.marginDeskUsdc, 625)
    assert.equal(first.marginVaultUsdc, 226.25)
    assert.equal(first.rewardUsdc, 90.5)
    assert.equal(first.principalReturnedUsdc, 2000)
    assert.equal(first.idleAfterUsdc, 2090.5)
    assert.match(text, /Reward 90\.50 USDC/)
  })
})
