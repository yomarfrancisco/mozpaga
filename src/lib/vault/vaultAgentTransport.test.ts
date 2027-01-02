import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  mapRestToTool,
  VAULT_AGENT_TOOLS,
  VAULT_REST_OPERATIONS,
  buildOpenApiDocument,
  openApiOperationsFromDocument,
} from './vaultAgentTransport'

describe('vault agent transport parity map', () => {
  it('maps REST reads to the same tool names MCP exposes', () => {
    assert.deepEqual(mapRestToTool('GET', ['mandate']), {
      kind: 'tool',
      method: 'GET',
      tool: 'get_mandate',
    })
    assert.deepEqual(mapRestToTool('GET', ['capacity']), {
      kind: 'tool',
      method: 'GET',
      tool: 'get_capacity',
    })
    assert.deepEqual(mapRestToTool('GET', ['position']), {
      kind: 'tool',
      method: 'GET',
      tool: 'get_position',
    })
    assert.deepEqual(mapRestToTool('POST', ['deposit-instructions']), {
      kind: 'tool',
      method: 'POST',
      tool: 'deposit_instructions',
    })
    assert.deepEqual(mapRestToTool('POST', ['withdrawals']), {
      kind: 'tool',
      method: 'POST',
      tool: 'request_withdrawal',
    })
    assert.deepEqual(mapRestToTool('GET', ['withdrawals', 'abc123']), {
      kind: 'withdrawal_by_id',
      method: 'GET',
    })
    assert.equal(mapRestToTool('POST', ['pair']).kind, 'pair')
    assert.equal(mapRestToTool('GET', ['openapi.json']).kind, 'openapi')
  })

  it('MCP tool catalog includes pair, deposit, withdraw, get_withdrawal', () => {
    const names = new Set(VAULT_AGENT_TOOLS.map((t) => t.name))
    for (const n of [
      'pair',
      'get_mandate',
      'get_capacity',
      'get_position',
      'deposit_instructions',
      'request_withdrawal',
      'get_withdrawal',
      'get_withdrawal_status',
      'get_cycle_statement',
      'get_cycle_statement_proof',
      'get_cycle_commitments',
      'register_cycle_binding',
    ]) {
      assert.ok(names.has(n), `missing tool ${n}`)
    }
  })

  it('OpenAPI documents twin of MCP surface', () => {
    const doc = buildOpenApiDocument()
    assert.equal(doc.openapi, '3.0.3')
    assert.ok(doc.paths['/pair'])
    assert.ok(doc.paths['/withdrawals'])
    assert.ok(doc.paths['/withdrawals/{id}'])
    assert.ok(doc.info.description.includes('MCP'))
    const position = doc.paths['/position']?.get as {
      responses?: Record<string, { content?: { 'application/json'?: { example?: unknown } } }>
    }
    assert.ok(position?.responses?.['200'])
    assert.ok(position?.responses?.['401'])
    assert.ok(position?.responses?.['200']?.content?.['application/json']?.example)
  })

  it('OpenAPI describes every vault REST operation the facade serves', () => {
    assert.equal(VAULT_REST_OPERATIONS.length, 23)
    const served = VAULT_REST_OPERATIONS.map((op) => {
      const segments =
        op.path === '/withdrawals/{id}'
          ? ['withdrawals', 'example-id']
          : op.path === '/cycles/{cycleDay}/statement'
            ? ['cycles', '2026-12-21', 'statement']
            : op.path === '/cycles/{cycleDay}/proof'
              ? ['cycles', '2026-12-21', 'proof']
              : op.path === '/cycles/{cycleDay}/commitments'
                ? ['cycles', '2026-12-21', 'commitments']
                : op.path.replace(/^\//, '').split('/')
      const route = mapRestToTool(op.method, segments)
      if (op.tool === 'pair') {
        assert.equal(route.kind, 'pair')
      } else if (op.tool === 'get_withdrawal') {
        assert.equal(route.kind, 'withdrawal_by_id')
      } else if (
        op.tool === 'get_cycle_statement' ||
        op.tool === 'get_cycle_statement_proof' ||
        op.tool === 'get_cycle_commitments'
      ) {
        assert.equal(route.kind, 'cycle_statement')
        if (route.kind === 'cycle_statement') assert.equal(route.tool, op.tool)
      } else {
        assert.equal(route.kind, 'tool')
        if (route.kind === 'tool') assert.equal(route.tool, op.tool)
      }
      return `${op.method} ${op.path}`
    }).sort()

    const documented = openApiOperationsFromDocument(buildOpenApiDocument()).map(
      (op) => `${op.method} ${op.path}`
    )
    assert.deepEqual(documented, served)

    const probes: Array<{ method: string; segments: string[] }> = [
      { method: 'POST', segments: ['pair'] },
      { method: 'GET', segments: ['mandate'] },
      { method: 'GET', segments: ['capacity'] },
      { method: 'GET', segments: ['position'] },
      { method: 'GET', segments: ['terms'] },
      { method: 'GET', segments: ['risk'] },
      { method: 'GET', segments: ['cycles'] },
      { method: 'GET', segments: ['cycle-risk'] },
      { method: 'GET', segments: ['opportunity'] },
      { method: 'GET', segments: ['catalog'] },
      { method: 'GET', segments: ['float'] },
      { method: 'GET', segments: ['market-risk'] },
      { method: 'POST', segments: ['wallet', 'register'] },
      { method: 'POST', segments: ['deposit-instructions'] },
      { method: 'POST', segments: ['commit'] },
      { method: 'POST', segments: ['cancel-offer'] },
      { method: 'GET', segments: ['withdrawals'] },
      { method: 'POST', segments: ['withdrawals'] },
      { method: 'GET', segments: ['withdrawals', 'abc123'] },
      { method: 'GET', segments: ['cycles', '2026-12-21', 'statement'] },
      { method: 'GET', segments: ['cycles', '2026-12-21', 'proof'] },
      { method: 'GET', segments: ['cycles', '2026-12-21', 'commitments'] },
    ]
    for (const probe of probes) {
      assert.notEqual(mapRestToTool(probe.method, probe.segments).kind, 'not_found')
    }
    assert.equal(probes.length, 22)
  })
})
