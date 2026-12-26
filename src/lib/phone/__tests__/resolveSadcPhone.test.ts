/**
 * Unit tests for SADC phone resolver
 */

import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { resolveSadcPhone, toE164, normalizeDigits, type ResolverSignals } from '../resolveSadcPhone'

describe('normalizeDigits', () => {
  it('should strip non-digits and leading +', () => {
    assert.equal(normalizeDigits('+27 82 123 4567'), '27821234567')
    assert.equal(normalizeDigits('082-123-4567'), '0821234567')
    assert.equal(normalizeDigits('+258845123456'), '258845123456')
  })
})

describe('toE164', () => {
  it('should convert ZA number with trunk 0', () => {
    assert.equal(toE164('ZA', '0821234567'), '+27821234567')
    assert.equal(toE164('ZA', '27821234567'), '+27821234567')
  })

  it('should convert MZ number', () => {
    assert.equal(toE164('MZ', '845123456'), '+258845123456')
  })

  it('should convert BW number (8 digits)', () => {
    assert.equal(toE164('BW', '71234567'), '+26771234567')
  })
})

describe('resolveSadcPhone', () => {
  const baseSignals: ResolverSignals = {
    rawInput: '',
    digitsOnly: '',
    geo: null,
    timezone: null,
    locale: null,
    ipCountry: null,
  }

  it('should resolve ZA number with high confidence', () => {
    const result = resolveSadcPhone({
      ...baseSignals,
      rawInput: '0821234567',
      digitsOnly: '0821234567',
      timezone: 'Africa/Johannesburg',
      locale: 'en-ZA',
    })

    assert.ok(result.best)
    assert.equal(result.best?.iso2, 'ZA')
    assert.equal(result.best?.e164, '+27821234567')
    assert.ok(result.confidence >= 0.75)
    assert.equal(result.needsUserConfirm, false)
  })

  it('should resolve MZ number', () => {
    const result = resolveSadcPhone({
      ...baseSignals,
      rawInput: '845123456',
      digitsOnly: '845123456',
      timezone: 'Africa/Maputo',
      locale: 'pt-MZ',
    })

    assert.ok(result.best)
    assert.equal(result.best?.iso2, 'MZ')
    assert.equal(result.best?.e164, '+258845123456')
  })

  it('should resolve BW number (8 digits)', () => {
    const result = resolveSadcPhone({
      ...baseSignals,
      rawInput: '71234567',
      digitsOnly: '71234567',
      timezone: 'Africa/Gaborone',
    })

    assert.ok(result.best)
    assert.equal(result.best?.iso2, 'BW')
    assert.equal(result.best?.e164, '+26771234567')
  })

  it('should return needsUserConfirm=true for ambiguous numbers', () => {
    const result = resolveSadcPhone({
      ...baseSignals,
      rawInput: '12345678',
      digitsOnly: '12345678',
      // No signals to help disambiguate
    })

    assert.equal(result.needsUserConfirm, true)
    assert.ok(result.confidence < 0.75)
  })

  it('should use geo signal to boost confidence', () => {
    const result = resolveSadcPhone({
      ...baseSignals,
      rawInput: '0821234567',
      digitsOnly: '0821234567',
      geo: { lat: -26.2, lng: 28.0 }, // Johannesburg area
    })

    assert.equal(result.best?.iso2, 'ZA')
    assert.ok(result.best?.reasons.includes('geo in country'))
  })

  it('should return empty result for too-short numbers', () => {
    const result = resolveSadcPhone({
      ...baseSignals,
      rawInput: '123',
      digitsOnly: '123',
    })

    assert.equal(result.best, null)
    assert.equal(result.candidates.length, 0)
    assert.equal(result.needsUserConfirm, true)
  })
})
