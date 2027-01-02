import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { associatedUsdcAddress } from './solanaUsdcSend'
import { VAULT_TREASURY_USDC_ATA, VAULT_USDC_TREASURY } from './usdcSupplyMatch'
import { VALR_USDC_DEPOSIT_ADDRESS } from './valrTypes'

describe('treasury USDC accounts', () => {
  it('derives the known treasury USDC account', () => {
    assert.equal(associatedUsdcAddress(VAULT_USDC_TREASURY), VAULT_TREASURY_USDC_ATA)
  })

  it('derives the VALR USDC account created by the live deposit', () => {
    assert.equal(
      associatedUsdcAddress(VALR_USDC_DEPOSIT_ADDRESS),
      '7TXdYPXBDoyYrSdUxK6XYy4HBjrJFwgoNQxNW3qodP4U'
    )
  })
})
