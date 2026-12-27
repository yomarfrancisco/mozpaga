import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  assembleProofLookup,
  proofBelongsToOwner,
  publicPayoutProofFields,
} from './payoutProofRead'

const published = {
  id: 'PROOF_ID',
  userId: 'owner',
  documentNo: 'POP-EXAMPLE',
  statusLabel: 'Paid',
  payoutAmountLabel: 'R 10 000.00',
  payoutAmountZar: 10000,
  beneficiaryName: 'EXAMPLE HOLDER',
  payoutBankName: 'Example Bank',
  payoutAccountLast4: '1234',
  paidAtLabel: 'Wed 16 Dec · 15:10',
  paymentReference: 'EXAMPLE-REF',
  payinId: 'PAYIN_ID',
  partNo: 1,
  partTotal: 2,
  issuedAtMs: 1797426600000,
}

describe('publicPayoutProofFields', () => {
  it('returns the public GET fields and drops owner data', () => {
    const fields = publicPayoutProofFields('PROOF_ID', {
      ...published,
      userId: 'owner',
    })
    assert.deepEqual(Object.keys(fields).sort(), [
      'beneficiaryName',
      'documentNo',
      'id',
      'issuedAtMs',
      'paidAtLabel',
      'partNo',
      'partTotal',
      'payinId',
      'paymentReference',
      'payoutAccountLast4',
      'payoutAmountLabel',
      'payoutAmountZar',
      'payoutBankName',
      'statusLabel',
    ])
    assert.equal('userId' in fields, false)
    assert.equal(JSON.stringify(fields).includes('accountNumber'), false)
  })
})

describe('proofBelongsToOwner', () => {
  it('accepts the owner and rejects another user', () => {
    assert.equal(proofBelongsToOwner(published, 'owner', new Set()), true)
    assert.equal(proofBelongsToOwner(published, 'other', new Set()), false)
  })

  it('accepts a proof with no userId only when the id is on this owner activity', () => {
    const orphan = { ...published, userId: null }
    assert.equal(proofBelongsToOwner(orphan, 'owner', new Set(['PROOF_ID'])), true)
    assert.equal(proofBelongsToOwner(orphan, 'owner', new Set()), false)
  })
})

describe('assembleProofLookup', () => {
  const journey = {
    paymentReference: 'EXAMPLE-REF',
    slots: [
      { status: 'paid', amountZar: 10000, paidZar: 10000 },
      { status: 'planned', amountZar: 12000, paidZar: 0 },
    ],
  }

  it('returns a published first part and an unpaid later part', () => {
    const out = assembleProofLookup({
      paymentReference: 'EXAMPLE-REF',
      journey,
      proofs: [published],
    })
    assert.equal(out.status, 'partial')
    assert.equal(out.parts[0]?.proofStatus, 'published')
    assert.equal(out.parts[0]?.proof?.id, 'PROOF_ID')
    assert.equal(out.parts[1]?.proofStatus, 'not_paid')
    assert.equal(out.parts[1]?.proof, null)
  })

  it('reports unpublished when a paid part has no public proof', () => {
    const out = assembleProofLookup({
      paymentReference: 'EXAMPLE-REF',
      partNo: 1,
      journey,
      proofs: [],
    })
    assert.equal(out.status, 'unpublished')
    assert.equal(out.parts[0]?.proofStatus, 'unpublished')
  })

  it('reports delayed when a due part has not been paid', () => {
    const out = assembleProofLookup({
      paymentReference: 'EXAMPLE-REF',
      partNo: 2,
      journey: {
        paymentReference: 'EXAMPLE-REF',
        slots: [
          { status: 'paid', amountZar: 10000, paidZar: 10000 },
          { status: 'due', amountZar: 12000, paidZar: 0 },
        ],
      },
      proofs: [published],
    })
    assert.equal(out.status, 'delayed')
    assert.equal(out.parts[0]?.proofStatus, 'delayed')
  })

  it('does not treat another payment reference as this payment', () => {
    const out = assembleProofLookup({
      paymentReference: 'EXAMPLE-REF',
      journey: null,
      proofs: [{ ...published, paymentReference: 'OTHER-REF' }],
    })
    assert.equal(out.status, 'not_found')
    assert.deepEqual(out.parts, [])
  })

  it('keeps a stored null paymentReference on the public proof fields', () => {
    const out = assembleProofLookup({
      paymentReference: 'EXAMPLE-REF',
      journey,
      proofs: [{ ...published, paymentReference: null }],
    })
    assert.equal(out.parts[0]?.proof?.paymentReference, null)
  })

  it('returns every journey that shares a paymentReference', () => {
    const out = assembleProofLookup({
      paymentReference: 'EXAMPLE-REF',
      journeys: [
        {
          journeyId: 'EXAMPLE-REF',
          paymentReference: 'EXAMPLE-REF',
          acceptedAtMs: 1,
          complete: true,
          slots: [{ status: 'paid', amountZar: 2349.7, paidZar: 2349.7 }],
        },
        {
          journeyId: 'EXAMPLE-REF__k2',
          paymentReference: 'EXAMPLE-REF',
          acceptedAtMs: 2,
          complete: true,
          slots: [
            { status: 'paid', amountZar: 10000, paidZar: 10000 },
            { status: 'paid', amountZar: 12000, paidZar: 12000 },
          ],
        },
      ],
      proofs: [
        {
          ...published,
          id: 'PROOF_PART_2',
          partNo: 2,
          partTotal: 2,
          payoutAmountZar: 12000,
        },
      ],
    })
    assert.equal(out.journeyCount, 2)
    assert.deepEqual(out.parts, [])
    assert.equal(out.journeys[0]?.journeyId, 'EXAMPLE-REF')
    assert.equal(out.journeys[1]?.journeyId, 'EXAMPLE-REF__k2')
    assert.equal(out.journeys[0]?.parts[0]?.proof, null)
    assert.equal(out.journeys[1]?.parts[1]?.proof?.id, 'PROOF_PART_2')
    assert.equal(out.status, 'partial')
  })
})
