import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { draftBankInstruction } from './bankLiaison'

const instruction = {
  amountZar: 1200,
  amountUsd: 70,
  beneficiary: 'Lemon Economics',
  invoiceNumber: 'INV-1',
  body: 'Please pay R 1,200.00 to Lemon Economics',
  complianceApproved: false,
}

describe('bank liaison', () => {
  it('keeps the ledger body when the model drops a locked field', () => {
    const draft = draftBankInstruction(instruction, 'Please pay someone else')
    assert.equal(draft.send, true)
    assert.equal(draft.body, instruction.body)
  })

  it('holds an instruction above US$5,000 until compliance approves', () => {
    const draft = draftBankInstruction({ ...instruction, amountUsd: 5000.01 })
    assert.equal(draft.send, false)
  })
})
