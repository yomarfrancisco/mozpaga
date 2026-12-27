import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { validateJsonSchema } from './validateJsonSchema'

describe('validateJsonSchema', () => {
  const proofSchema = {
    type: 'object',
    properties: {
      api_key: { type: 'string' },
      paymentReference: { type: 'string', minLength: 1 },
      partNo: { type: 'integer', minimum: 1 },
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

  it('rejects a non-integer or non-positive partNo', () => {
    assert.deepEqual(validateJsonSchema({ paymentReference: 'EXAMPLE-REF', partNo: 1.5 }, proofSchema), [
      '$.partNo expected integer',
    ])
    assert.deepEqual(validateJsonSchema({ paymentReference: 'EXAMPLE-REF', partNo: 0 }, proofSchema), [
      '$.partNo is below minimum 1',
    ])
  })

  it('rejects a non-positive amount when exclusiveMinimum is 0', () => {
    const schema = { type: 'number', exclusiveMinimum: 0 }
    assert.deepEqual(validateJsonSchema(0, schema), ['$ is not above exclusiveMinimum 0'])
    assert.deepEqual(validateJsonSchema(0.01, schema), [])
  })
})
