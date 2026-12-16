import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { PROOF_LINK_ORIGIN, newProofToken } from './payoutPaidSms'
import {
  buildPayoutSmsText,
  firstNonGsm7,
  isGsm7,
  toGsm7,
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
    assert.deepEqual(parseBankTag('Absa ...4666'), { name: 'Absa', last4: '4666' })
    assert.deepEqual(parseBankTag('FNB ··0123'), { name: 'FNB', last4: '0123' })
    assert.deepEqual(parseBankTag(null), { name: null, last4: null })
  })

  it('part payout, exact wording', () => {
    const t = buildPayoutSmsText({
      lang: 'en',
      amountZar: 10000,
      bankTag: 'Absa ...4666',
      paidAtMs: PAID,
      proofUrl: URL1,
      part: { no: 1, total: 3 },
    })
    assert.equal(t, `PAGA: R 10 000 paid to your Absa ...4666 at 12:33 (part 1 of 3). Proof: ${URL1}`)
  })

  it('single payout has no part count and no second line', () => {
    const t = buildPayoutSmsText({
      lang: 'en',
      amountZar: 4500,
      bankTag: 'Absa ...4666',
      paidAtMs: PAID,
      proofUrl: URL1,
      part: { no: 1, total: 1 },
      final: { totalZar: 4500, allProofsUrl: URL2 },
    })
    assert.equal(t, `PAGA: R 4 500 paid to your Absa ...4666 at 12:33. Proof: ${URL1}`)
  })

  it('final part adds the all-paid line', () => {
    const t = buildPayoutSmsText({
      lang: 'en',
      amountZar: 7485,
      bankTag: 'Absa ...4666',
      paidAtMs: PAID,
      proofUrl: URL1,
      part: { no: 3, total: 3 },
      final: { totalZar: 117485, allProofsUrl: URL2 },
    })
    assert.equal(
      t,
      `PAGA: R 7 485 paid to your Absa ...4666 at 12:33 (part 3 of 3). Proof: ${URL1}\nAll R 117 485 paid. All proofs: ${URL2}`
    )
  })

  it('Portuguese', () => {
    const t = buildPayoutSmsText({
      lang: 'pt',
      amountZar: 7485,
      bankTag: 'Absa ...4666',
      paidAtMs: PAID,
      proofUrl: URL1,
      part: { no: 3, total: 3 },
      final: { totalZar: 117485, allProofsUrl: URL2 },
    })
    assert.equal(
      t,
      `PAGA: R 7 485 pagos na sua conta Absa ...4666 às 12:33 (parte 3 de 3). Comprovativo: ${URL1}\nTodos os R 117 485 pagos. Todos os comprovativos: ${URL2}`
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
    assert.equal(isGsm7('Absa ...4666'), true)
    assert.equal(isGsm7('R\u00a010'), false, 'nbsp is not GSM-7')
    assert.equal(isGsm7('parte'), true)
    assert.equal(isGsm7('ã'), false)
    assert.equal(isGsm7('à'), true)
  })

  it('toGsm7 repairs odd characters from data instead of switching to Unicode', () => {
    assert.equal(toGsm7('Absa\u00a0\u00b7\u00b74666'), 'Absa ..4666')
    assert.equal(toGsm7('São João, Conceição'), 'Sao Joao, Conceicao')
    assert.equal(toGsm7('Banco “Moza” — Mt'), 'Banco "Moza" - Mt')
    assert.equal(isGsm7(toGsm7('日本 bank')), true)
  })

  // Every template, filled with realistic values, must be plain GSM-7 so it bills as
  // 160-character segments. Links are the real ones: origin + /p/ + a real 32-character token.
  describe('GSM-7 and segments', () => {
    const LINK = PROOF_LINK_ORIGIN + '/p/' + newProofToken()
    const LINK2 = PROOF_LINK_ORIGIN + '/p/' + newProofToken()
    const BANKS = [
      'Absa',
      'FNB',
      'Nedbank',
      'Standard Bank',
      'Capitec',
      'TymeBank',
      'Discovery Bank',
      'Investec',
      'African Bank',
      'Bidvest Bank',
    ]
    const AMOUNTS = [50, 738.68, 4500, 10_000, 117_485, 2_100_000, 10_000_000]
    const TIMES = [Date.UTC(2026, 11, 16, 0, 5), PAID, Date.UTC(2026, 11, 16, 21, 59)]
    const LANGS = ['en', 'pt'] as const

    const cases: Array<{ name: string; text: string; kind: 'single' | 'part' | 'final'; lang: string }> = []
    for (const lang of LANGS)
      for (const bank of BANKS)
        for (const amountZar of AMOUNTS)
          for (const paidAtMs of TIMES) {
            const bankTag = `${bank} ··4666`
            const base = { lang, amountZar, bankTag, paidAtMs, proofUrl: LINK }
            cases.push({ name: `${lang} single ${bank} ${amountZar}`, kind: 'single', lang, text: buildPayoutSmsText(base) })
            cases.push({
              name: `${lang} part ${bank} ${amountZar}`,
              kind: 'part',
              lang,
              text: buildPayoutSmsText({ ...base, part: { no: 4, total: 12 } }),
            })
            cases.push({
              name: `${lang} final ${bank} ${amountZar}`,
              kind: 'final',
              lang,
              text: buildPayoutSmsText({
                ...base,
                part: { no: 12, total: 12 },
                final: { totalZar: 23_500_000, allProofsUrl: LINK2 },
              }),
            })
          }

    it('no payout SMS contains a character outside GSM-7', () => {
      assert.ok(cases.length > 500)
      for (const c of cases) {
        const bad = firstNonGsm7(c.text)
        assert.equal(bad, null, `${c.name}: non-GSM-7 character ${JSON.stringify(bad)} (U+${bad?.codePointAt(0)?.toString(16)}) in ${JSON.stringify(c.text)}`)
        assert.equal(estimateSmsSegments(c.text).ucs2, false, c.name)
      }
    })

    it('data with odd characters (bank name) still sends as GSM-7', () => {
      const t = buildPayoutSmsText({
        lang: 'pt',
        amountZar: 1000,
        bankTag: 'Banco Ação\u00a0S.A. ··4666',
        paidAtMs: PAID,
        proofUrl: LINK,
      })
      assert.equal(firstNonGsm7(t), null)
    })

    it('a single payout and a part are 1 segment, the final part 2, in both languages', () => {
      for (const c of cases) {
        const { segments } = estimateSmsSegments(c.text)
        const want = c.kind === 'final' ? 2 : 1
        assert.equal(segments, want, `${c.name}: ${segments} segment(s), ${c.text.length} chars: ${JSON.stringify(c.text)}`)
      }
    })
  })
})
