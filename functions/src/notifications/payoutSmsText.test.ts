import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  buildPayoutSmsText,
  estimateSmsSegments,
  formatSmsZar,
  parseBankTag,
  parseSmsLang,
} from './payoutSmsText'

// 12:33 SAST on 16 Dec 2026
const PAID = Date.UTC(2026, 11, 16, 10, 33)
const URL1 = 'https://www.mozpaga.xyz/p/AAAA'
const URL2 = 'https://www.mozpaga.xyz/p/BBBB'

describe('payout SMS text', () => {
  it('formats rand like the spec', () => {
    assert.equal(formatSmsZar(10000), 'R 10 000')
    assert.equal(formatSmsZar(117485), 'R 117 485')
    assert.equal(formatSmsZar(738.68), 'R 738,68')
    assert.equal(formatSmsZar(999), 'R 999')
  })

  it('parses the bank tag', () => {
    assert.deepEqual(parseBankTag('Absa ··4666'), { name: 'Absa', last4: '4666' })
    assert.deepEqual(parseBankTag('FNB ··0123'), { name: 'FNB', last4: '0123' })
    assert.deepEqual(parseBankTag(null), { name: null, last4: null })
  })

  it('part payout, exact wording', () => {
    const t = buildPayoutSmsText({
      lang: 'en',
      amountZar: 10000,
      bankTag: 'Absa ··4666',
      paidAtMs: PAID,
      proofUrl: URL1,
      part: { no: 1, total: 3 },
    })
    assert.equal(t, `PAGA: R 10 000 paid to your Absa ··4666 at 12:33 (part 1 of 3). Proof: ${URL1}`)
  })

  it('single payout has no part count and no second line', () => {
    const t = buildPayoutSmsText({
      lang: 'en',
      amountZar: 4500,
      bankTag: 'Absa ··4666',
      paidAtMs: PAID,
      proofUrl: URL1,
      part: { no: 1, total: 1 },
      final: { totalZar: 4500, allProofsUrl: URL2 },
    })
    assert.equal(t, `PAGA: R 4 500 paid to your Absa ··4666 at 12:33. Proof: ${URL1}`)
  })

  it('final part adds the all-paid line', () => {
    const t = buildPayoutSmsText({
      lang: 'en',
      amountZar: 7485,
      bankTag: 'Absa ··4666',
      paidAtMs: PAID,
      proofUrl: URL1,
      part: { no: 3, total: 3 },
      final: { totalZar: 117485, allProofsUrl: URL2 },
    })
    assert.equal(
      t,
      `PAGA: R 7 485 paid to your Absa ··4666 at 12:33 (part 3 of 3). Proof: ${URL1}\nAll R 117 485 paid. All proofs: ${URL2}`
    )
  })

  it('Portuguese', () => {
    const t = buildPayoutSmsText({
      lang: 'pt',
      amountZar: 7485,
      bankTag: 'Absa ··4666',
      paidAtMs: PAID,
      proofUrl: URL1,
      part: { no: 3, total: 3 },
      final: { totalZar: 117485, allProofsUrl: URL2 },
    })
    assert.equal(
      t,
      `PAGA: R 7 485 pagos na sua conta Absa ··4666 às 12:33 (parte 3 de 3). Comprovativo: ${URL1}\nTodos os R 117 485 pagos. Todos os comprovativos: ${URL2}`
    )
  })

  it('language parsing defaults to English', () => {
    assert.equal(parseSmsLang('pt'), 'pt')
    assert.equal(parseSmsLang('pt-MZ'), 'pt')
    assert.equal(parseSmsLang('en'), 'en')
    assert.equal(parseSmsLang(undefined), 'en')
    assert.equal(parseSmsLang('fr'), 'en')
  })

  it('segment estimate flags unicode', () => {
    assert.equal(estimateSmsSegments('hello').ucs2, false)
    assert.equal(estimateSmsSegments('Absa ··4666').ucs2, true)
  })
})
