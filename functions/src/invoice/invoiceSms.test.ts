import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { parseInvoiceText, refuseSystemWrittenInvoice, oneClearAccount } from './invoiceRead'
import {
  formatInvoiceSpaces,
  invoiceSmsBody,
  linkIsLive,
  newInvoiceToken,
  rateLimitHit,
  INVOICE_LINK_TTL_MS,
} from './invoiceLink'
import { duplicateInvoiceNumber } from './invoicePayout'

const invoiceText = `
Kestrel Tiles
Kestrel Tiles (Pty) Ltd
Bill to Obras do Indico, Lda.
No. KT-20418
Total R 11 800 000
Pay to: Kestrel Tiles (Pty) Ltd
FNB 62817004418
`

describe('supplier invoice SMS', () => {
  it('matches the right deposit on a live link', () => {
    const token = newInvoiceToken()
    assert.ok(token.length >= 16)
    const live = linkIsLive(
      { token, userId: 'client-a', creditKey: 'dep-1', expiresAtMs: Date.now() + 10000 },
      Date.now()
    )
    assert.equal(live.ok, true)
    assert.equal(
      invoiceSmsBody({ amountMzn: 50000000, paymentReference: 'WOLF 8188', token }).includes('WOLF 8188'),
      true
    )
  })

  it('writes SMS amounts with spaces and keeps the link for 90 days', () => {
    const token = newInvoiceToken()
    const body = invoiceSmsBody({ amountMzn: 50000000, paymentReference: 'WOLF 8188', token })
    assert.match(body, /Mt 50 000 000/)
    assert.equal(body.includes('50,000,000'), false)
    assert.equal(formatInvoiceSpaces(10080), '10 080')
    assert.equal(INVOICE_LINK_TTL_MS, 90 * 24 * 60 * 60 * 1000)
    assert.match(body, /when you can/)
  })

  it('refuses an expired link', () => {
    const live = linkIsLive(
      { token: 'x', userId: 'client-a', creditKey: 'dep-1', expiresAtMs: Date.now() - 1 },
      Date.now()
    )
    assert.equal(live.ok, false)
    assert.equal(live.reason, 'expired')
  })

  it('reads two invoices without filling a payout form', () => {
    const a = parseInvoiceText(invoiceText)
    const b = parseInvoiceText(invoiceText.replace('KT-20418', 'KT-20419').replace('11 800 000', '4 200 000'))
    assert.equal(a.invoiceNumber, 'KT-20418')
    assert.equal(b.totalZar, 4200000)
    assert.equal(oneClearAccount([a, b])?.accountNumber, '62817004418')
  })

  it('flags an unclear photo', () => {
    const read = parseInvoiceText('blurry photo of a table')
    assert.equal(read.unclear, true)
    assert.match(String(read.unclearReason), /total/i)
  })

  it('flags an invoice number used twice', () => {
    assert.equal(duplicateInvoiceNumber('KT-20418', ['KT-20418']), true)
    assert.equal(duplicateInvoiceNumber('KT-20418', ['BS-7731']), false)
  })

  it('refuses a system-written invoice', () => {
    assert.equal(refuseSystemWrittenInvoice({ invoiceNumber: 'MOZ-EFT-123', generatedBySystem: false }), true)
    assert.equal(refuseSystemWrittenInvoice({ text: 'PAGA settlement invoice', invoiceNumber: 'KT-20418' }), true)
    assert.equal(refuseSystemWrittenInvoice({ invoiceNumber: 'KT-20418', text: invoiceText }), false)
  })

  it('limits how often a link can be opened', () => {
    const first = rateLimitHit(40, Date.now(), Date.now(), 40)
    assert.equal(first.allowed, false)
  })
})
