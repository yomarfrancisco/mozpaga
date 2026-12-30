import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { formatPagaTransferCode, looksLikePagaTransferCode, pagaCodeFromText } from './pagaTransferCode'

describe('pagaTransferCode', () => {
  it('makes a short unique-looking PAGA code', () => {
    const code = formatPagaTransferCode(Buffer.from([1, 2, 3, 4, 5, 6]))
    assert.equal(code.length, 10)
    assert.equal(looksLikePagaTransferCode(code), true)
    assert.equal(pagaCodeFromText(`Payment reference: ${code}`), code)
    assert.equal(pagaCodeFromText('INV-12000'), null)
  })
})
