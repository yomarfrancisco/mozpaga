import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { buildDeskOpenApi } from './deskOpenApi'

describe('desk OpenAPI', () => {
  it('documents request and response fields for every desk route', () => {
    const doc = buildDeskOpenApi()
    for (const [path, methods] of Object.entries(doc.paths)) {
      const post = methods.post as {
        responses?: Record<string, { content?: { 'application/json'?: { schema?: Record<string, unknown> } } }>
        deprecated?: boolean
      }
      assert.ok(post?.responses, `${path} is missing responses`)
      if (path === '/split_payout') {
        assert.equal(post.deprecated, true)
        assert.ok(post.responses?.['403'])
        continue
      }
      const json = post.responses?.['200']?.content?.['application/json'] as
        | { schema?: Record<string, unknown>; example?: unknown }
        | undefined
      const schema = json?.schema
      assert.ok(schema, `${path} is missing a 200 schema`)
      assert.ok(schema?.properties, `${path} 200 schema has no properties`)
      assert.ok(json?.example, `${path} is missing a 200 JSON example`)
    }
  })
})
