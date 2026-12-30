import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { parseInvoiceText, refuseSystemWrittenInvoice, oneClearAccount } from './invoiceRead'
import {
  invoiceSmsBody,
  linkIsLive,
  newInvoiceToken,
  payoutFormUnlocked,
  rateLimitHit,
  reminderDue,
} from './invoiceLink'
import {
  duplicateInvoiceNumber,
  formPrefillFromInvoices,
  payoutHoldReason,
  savedAccountMatches,
} from './invoicePayout'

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
    assert.ok(token.length >= 24)
    const live = linkIsLive(
      { token, userId: 'client-a', creditKey: 'dep-1', expiresAtMs: Date.now() + 10000 },
      Date.now()
    )
    assert.equal(live.ok, true)
    const other = linkIsLive(
      { token, userId: 'client-a', creditKey: 'dep-1', expiresAtMs: Date.now() + 10000 },
      Date.now()
    )
    assert.equal(other.ok, true)
    assert.equal(
      invoiceSmsBody({ amountMzn: 50000000, paymentReference: 'WOLF 8188', token }).includes('WOLF 8188'),
      true
    )
  })

  it('refuses an expired link', () => {
    const live = linkIsLive(
      { token: 'x', userId: 'client-a', creditKey: 'dep-1', expiresAtMs: Date.now() - 1 },
      Date.now()
    )
    assert.equal(live.ok, false)
    assert.equal(live.reason, 'expired')
  })

  it('accepts two invoices and fills the form only when they show one account', () => {
    const a = parseInvoiceText(invoiceText)
    const b = parseInvoiceText(invoiceText.replace('KT-20418', 'KT-20419').replace('11 800 000', '4 200 000'))
    assert.equal(a.invoiceNumber, 'KT-20418')
    assert.equal(b.totalZar, 4200000)
    const prefill = formPrefillFromInvoices([a, b])
    assert.equal(prefill?.accountNumber, '62817004418')
    const other = parseInvoiceText(invoiceText.replace('62817004418', '4098112239').replace('FNB', 'Absa'))
    assert.equal(formPrefillFromInvoices([a, other]), null)
    assert.equal(oneClearAccount([a, other]), null)
  })

  it('flags an unclear photo', () => {
    const read = parseInvoiceText('blurry photo of a table')
    assert.equal(read.unclear, true)
    assert.match(String(read.unclearReason), /total/i)
  })

  it('holds a different account and lets a previously paid account through', () => {
    const read = parseInvoiceText(invoiceText)
    assert.equal(
      payoutHoldReason({
        chosen: { bankName: 'Absa', accountNumber: '4098112239', accountHolderName: 'Sena Trading (Pty) Ltd' },
        invoiceReads: [read],
        previouslyPaidAccounts: [],
      }),
      'not_on_invoice'
    )
    assert.equal(
      payoutHoldReason({
        chosen: { bankName: 'FNB', accountNumber: '62817004418', accountHolderName: 'Kestrel Tiles (Pty) Ltd' },
        invoiceReads: [read],
        previouslyPaidAccounts: [],
      }),
      'first_time'
    )
    assert.equal(
      payoutHoldReason({
        chosen: { bankName: 'FNB', accountNumber: '62817004418', accountHolderName: 'Kestrel Tiles (Pty) Ltd' },
        invoiceReads: [read],
        previouslyPaidAccounts: ['62817004418'],
      }),
      null
    )
    assert.equal(
      savedAccountMatches(
        { bankName: 'FNB', accountNumber: '62817004418', accountHolderName: 'Kestrel Tiles (Pty) Ltd' },
        formPrefillFromInvoices([read])
      ),
      true
    )
  })

  it('flags an invoice number used twice', () => {
    assert.equal(duplicateInvoiceNumber('KT-20418', ['KT-20418']), true)
    assert.equal(duplicateInvoiceNumber('KT-20418', ['BS-7731']), false)
  })

  it('hands a missing reply to ops after the reminders, and unlocks the empty form after an hour', () => {
    const created = Date.parse('2026-12-30T08:00:00+02:00')
    assert.equal(
      reminderDue({
        createdAtMs: created,
        nowMs: created + 60 * 60 * 1000,
        invoiceArrived: false,
      }),
      'reminder1'
    )
    assert.equal(
      reminderDue({
        createdAtMs: created,
        nowMs: created + 3 * 60 * 60 * 1000,
        invoiceArrived: false,
        reminder1Sent: true,
      }),
      'reminder3'
    )
    assert.equal(
      reminderDue({
        createdAtMs: created,
        nowMs: created + 3 * 60 * 60 * 1000,
        invoiceArrived: false,
        reminder1Sent: true,
        reminder3Sent: true,
      }),
      'ops'
    )
    assert.equal(
      reminderDue({
        createdAtMs: created,
        nowMs: created + 3 * 60 * 60 * 1000,
        invoiceArrived: true,
      }),
      null
    )
    assert.equal(payoutFormUnlocked({ invoiceArrived: false, createdAtMs: created, nowMs: created + 30 * 60 * 1000 }), false)
    assert.equal(payoutFormUnlocked({ invoiceArrived: false, createdAtMs: created, nowMs: created + 60 * 60 * 1000 }), true)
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
