import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { validateJsonSchema } from './validateJsonSchema'

describe('validateJsonSchema', () => {
  const proofSchema = {
    type: 'object',
    properties: {
      api_key: { type: 'string' },
      paymentReference: { type: 'string' },
      partNo: { type: 'number' },
    },
    required: ['paymentReference'],
  }

  it('rejects an empty object when paymentReference is required', () => {
    assert.deepEqual(validateJsonSchema({}, proofSchema), ['$.paymentReference is required'])
  })

  it('accepts a paymentReference and optional partNo', () => {
    assert.deepEqual(validateJsonSchema({ paymentReference: 'EXAMPLE-REF' }, proofSchema), [])
    assert.deepEqual(
      validateJsonSchema({ paymentReference: 'EXAMPLE-REF', partNo: 1 }, proofSchema),
      [],
    )
  })

  it('rejects a wrong type', () => {
    assert.deepEqual(validateJsonSchema({ paymentReference: 12 }, proofSchema), [
      '$.paymentReference expected string',
    ])
  })
})
