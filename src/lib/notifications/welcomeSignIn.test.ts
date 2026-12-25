import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { applyPaymentCatalog } from '@/lib/paymentCatalogClient'
import { FUND_MZN_ACCOUNTS } from '@/lib/server/paymentCatalog'
import {
  fundMznAccountNumber,
  fundMznBank,
  fundMznRecipient,
  FUND_MZN_NOTE,
  FUND_MZN_NOTE_PT,
  welcomePagaDropdownBody,
  buildWelcomePagaDeskPayload,
  buildWolfMozaPaymentReference,
  isFirstSignupSession,
} from './welcomeSignIn'

applyPaymentCatalog({
  fundAccounts: FUND_MZN_ACCOUNTS,
  cards: [],
  machines: [],
  forbiddenPairs: [],
  merchantTokens: [],
  mozambiqueBanks: {},
  southAfricaBanks: {},
  depositBanks: {},
})

describe('welcomeSignIn', () => {
  it('builds payment references with date + sequence', () => {
    const ref = buildWolfMozaPaymentReference(new Date('2026-11-01T12:00:00'))
    assert.match(ref, /^WOLFMOZA20261101\d{3}$/)
  })

  it('structures the Day-1 fund card around one MZN action', () => {
    const payload = buildWelcomePagaDeskPayload({
      paymentReference: 'WOLFMOZA20261101123',
      userEmail: 'ops@example.com',
      displayName: 'Ygor Francisco',
    })
    assert.equal(payload.title, `Send MZN to ${fundMznBank()}.`)
    assert.match(payload.deskSentence, /instant/i)
    assert.match(payload.deskSentence, /R10\u00a0000 is instant/)
    assert.doesNotMatch(payload.deskSentence, /100\u00a0000/)
    assert.match(welcomePagaDropdownBody(), /First R10 000 instant/)
    assert.doesNotMatch(payload.deskSentence, /dollar|USD|18/i)
    assert.equal(payload.dropdownBody, welcomePagaDropdownBody())
    assert.ok(payload.dropdownBody.length < 90)
    assert.equal(payload.deskLedgerRows.length, 4)
    assert.equal(payload.deskLedgerRows[0]?.value, fundMznRecipient())
    assert.equal(payload.deskLedgerRows[1]?.value, fundMznBank())
    assert.equal(payload.deskLedgerRows[2]?.label, 'NIB')
    assert.equal(payload.deskLedgerRows[2]?.value, fundMznAccountNumber())
    assert.equal(fundMznAccountNumber().length, 21)
    assert.equal(payload.deskLedgerRows[2]?.copyable, true)
    assert.equal(payload.deskLedgerRows[3]?.value, 'WOLFMOZA20261101123')
    assert.equal(payload.deskLedgerRows[3]?.copyable, true)
    assert.equal(payload.deskNote, FUND_MZN_NOTE)
    assert.equal(payload.deskNoteAlt, FUND_MZN_NOTE_PT)
    assert.match(payload.deskNote, /We.ll SMS you when it lands/)
    assert.doesNotMatch(payload.deskNote, /Always use the reference/)
    assert.doesNotMatch(payload.deskNote, /First time/)
    assert.equal(payload.fundAccountNumber, fundMznAccountNumber())
    assert.equal(payload.paymentReference, 'WOLFMOZA20261101123')
  })

  it('treats only first signup as welcome-eligible', () => {
    const now = new Date()
    assert.equal(
      isFirstSignupSession(
        { metadata: { creationTime: now.toISOString(), lastSignInTime: now.toISOString() } },
        { isNewUser: true }
      ),
      true
    )
    assert.equal(
      isFirstSignupSession({
        metadata: {
          creationTime: '2020-01-01T00:00:00.000Z',
          lastSignInTime: now.toISOString(),
        },
      }),
      false
    )
  })
})
