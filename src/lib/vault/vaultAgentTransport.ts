/**
 * Shared vault agent transport: tool catalog, REST↔tool map, MCP schemas.
 * Both /api/vault/mcp and /api/vault/rest/v1 are thin facades over the same
 * Cloud Function handlers (vault_mcpEarnAgent).
 */

import { vaultOpenApiResponses, vaultOpenApiScope } from './vaultOpenApiSchemas'

export const VAULT_MCP_BACKEND =
  process.env.VAULT_MCP_URL ||
  'https://us-central1-gobankless-dev.cloudfunctions.net/vault_mcpEarnAgent'

export const VAULT_MCP_PUBLIC = 'https://www.mozpaga.xyz/api/vault/mcp'
export const VAULT_REST_PUBLIC = 'https://www.mozpaga.xyz/api/vault/rest/v1'
export const VAULT_OPENAPI_PUBLIC =
  'https://www.mozpaga.xyz/api/vault/rest/v1/openapi.json'

export type VaultToolDef = {
  name: string
  description: string
  /** JSON Schema–ish input for MCP tools/list */
  inputSchema: Record<string, unknown>
}

/** Canonical tools exposed to agents (MCP tools/list + OpenAPI). */
export const VAULT_AGENT_TOOLS: VaultToolDef[] = [
  {
    name: 'pair',
    description: 'Exchange a one-time pairing code for an API key.',
    inputSchema: {
      type: 'object',
      properties: {
        code: { type: 'string', description: 'Pairing code.' },
        name: { type: 'string', description: 'Display name.' },
      },
      required: ['code'],
    },
  },
  {
    name: 'get_mandate',
    description: 'Return mandate limits, treasury, and first-job tools.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'get_capacity',
    description: 'Vault capacity / utilisation for this cycle.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'get_position',
    description: 'Current vault position for the paired agent.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'get_terms',
    description: 'Facility terms (clock, return rule, risk).',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'get_risk_disclosure',
    description: 'Risk disclosure for suppliers.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'get_withdrawal_status',
    description: 'Pending + recent withdrawals (list).',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'get_withdrawal',
    description: 'Single withdrawal by id.',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string', description: 'Withdrawal id.' } },
      required: ['id'],
    },
  },
  {
    name: 'get_cycle_history',
    description: 'Recent cycle history.',
    inputSchema: {
      type: 'object',
      properties: { limit: { type: 'number', description: 'Maximum number of cycle rows to return. Default 14.' } },
    },
  },
  {
    name: 'get_cycle_statement',
    description:
      'This provider’s closed-cycle capital statement. Amounts are integer micro-USDC. A presentation object separates current statement amounts from any change from the previous statement. Other providers’ statements are not returned.',
    inputSchema: {
      type: 'object',
      properties: {
        cycleDay: { type: 'string', description: 'Cycle day YYYY-MM-DD.' },
        revision: { type: 'number', description: 'Statement revision. Default: latest.' },
      },
      required: ['cycleDay'],
    },
  },
  {
    name: 'get_cycle_statement_proof',
    description:
      'Downloadable verification bundle for this provider’s cycle statement. Verify it with an independent Solana RPC. Discover later revisions from the cycle lookup address when the publication includes it, otherwise from the publishing authority. Supply the binding secret retained before settlement. Do not treat a PAGA response as the verification result.',
    inputSchema: {
      type: 'object',
      properties: {
        cycleDay: { type: 'string', description: 'Cycle day YYYY-MM-DD.' },
        revision: { type: 'number', description: 'Statement revision. Default: latest.' },
      },
      required: ['cycleDay'],
    },
  },
  {
    name: 'get_cycle_commitments',
    description:
      'Public revision history for a cycle commitment: roots, previous roots, publication signatures. No provider amounts.',
    inputSchema: {
      type: 'object',
      properties: {
        cycleDay: { type: 'string', description: 'Cycle day YYYY-MM-DD.' },
      },
      required: ['cycleDay'],
    },
  },
  {
    name: 'get_cycle_risk',
    description:
      'Cycle clock, accounting cycle records, unassessed risk fields and observed indicators. risk is null and level is unassessed until a calibrated model lands.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'get_opportunity',
    description: 'Live cycle opportunity feed.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'get_data_catalog',
    description: 'Pricing / risk data catalog.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'get_float_series',
    description: 'Recent vault float snapshots.',
    inputSchema: {
      type: 'object',
      properties: { limit: { type: 'number', description: 'Maximum number of float samples to return. Default 96.' } },
    },
  },
  {
    name: 'get_market_risk',
    description: 'Market / sovereign risk snapshot.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'register_agent_wallet',
    description: 'Register agent Solana wallet (SIWS).',
    inputSchema: {
      type: 'object',
      properties: {
        address: { type: 'string', description: 'Solana wallet address.' },
        message: { type: 'string', description: 'Message the wallet must sign.' },
        signature: { type: 'string', description: 'Wallet signature of message.' },
      },
      required: ['address'],
    },
  },
  {
    name: 'deposit_instructions',
    description: 'Treasury + Solana Pay URL for funding (no SIWS).',
    inputSchema: {
      type: 'object',
      properties: { amountUsdc: { type: 'number', description: 'USDC amount. Unit: USDC.' } },
    },
  },
  {
    name: 'commit_to_cycle',
    description: 'Commit idle residual into the cycle (SIWS may be required).',
    inputSchema: {
      type: 'object',
      properties: {
        amountUsdc: { type: 'number', exclusiveMinimum: 0, description: 'USDC amount. Unit: USDC.' },
        idempotencyKey: {
          type: 'string',
          description: 'Key that makes this write safe to retry. The same key returns the same result.',
        },
      },
    },
  },
  {
    name: 'request_withdrawal',
    description: 'Withdraw idle/offered USDC to the agent wallet (SIWS).',
    inputSchema: {
      type: 'object',
      properties: {
        amountUsdc: { type: 'number', description: 'USDC amount. Unit: USDC.' },
        idempotencyKey: {
          type: 'string',
          description: 'Key that makes this write safe to retry. The same key returns the same result.',
        },
        message: { type: 'string', description: 'Message the wallet must sign.' },
        signature: { type: 'string', description: 'Wallet signature of message.' },
        address: { type: 'string', description: 'Solana wallet address.' },
      },
    },
  },
  {
    name: 'register_cycle_binding',
    description:
      'Register a standing public binding key once. It covers every later cycle. Submit only the public key. The secret and any wallet signature stay on the provider side. A replacement applies to future cycles only. The key is not written to Solana.',
    inputSchema: {
      type: 'object',
      properties: {
        publicKeyHex: {
          type: 'string',
          description: '32-byte lowercase hex public key derived from the provider-retained secret.',
        },
        replace: {
          type: 'boolean',
          description: 'Replace the registered key. The new key applies to future cycles only.',
        },
        effectiveFromCycleDay: {
          type: 'string',
          description: 'First cycle day the key applies to. A replacement must be a future cycle day.',
        },
      },
      required: ['publicKeyHex'],
    },
  },
  {
    name: 'cancel_offer',
    description: 'Cancel an open offer / commitment.',
    inputSchema: {
      type: 'object',
      properties: {
        amountUsdc: { type: 'number', description: 'USDC amount. Unit: USDC.' },
        idempotencyKey: {
          type: 'string',
          description: 'Key that makes this write safe to retry. The same key returns the same result.',
        },
      },
    },
  },
]

export type RestRoute =
  | { kind: 'pair'; method: 'POST' }
  | { kind: 'tool'; method: 'GET' | 'POST'; tool: string; bodyFrom?: 'query' | 'json' }
  | { kind: 'withdrawal_by_id'; method: 'GET' }
  | {
      kind: 'cycle_statement'
      method: 'GET'
      tool: 'get_cycle_statement' | 'get_cycle_statement_proof' | 'get_cycle_commitments'
    }
  | { kind: 'openapi'; method: 'GET' }
  | { kind: 'not_found' }

/**
 * Map REST path (after /rest/v1/) + method → backend tool call.
 * Paths are lowercase segments without leading slash.
 */
export function mapRestToTool(
  method: string,
  segments: string[]
): RestRoute {
  const m = method.toUpperCase()
  const lowered = segments.map((s) => s.toLowerCase())
  const [a, b] = lowered

  if (a === 'openapi.json' || (a === 'openapi' && !b)) {
    return { kind: 'openapi', method: 'GET' }
  }
  if (m === 'POST' && a === 'pair' && !b) return { kind: 'pair', method: 'POST' }
  if (m === 'GET' && a === 'mandate' && !b)
    return { kind: 'tool', method: 'GET', tool: 'get_mandate' }
  if (m === 'GET' && a === 'capacity' && !b)
    return { kind: 'tool', method: 'GET', tool: 'get_capacity' }
  if (m === 'GET' && a === 'position' && !b)
    return { kind: 'tool', method: 'GET', tool: 'get_position' }
  if (m === 'GET' && a === 'terms' && !b)
    return { kind: 'tool', method: 'GET', tool: 'get_terms' }
  if (m === 'GET' && a === 'risk' && !b)
    return { kind: 'tool', method: 'GET', tool: 'get_risk_disclosure' }
  if (m === 'GET' && a === 'cycles' && !b)
    return { kind: 'tool', method: 'GET', tool: 'get_cycle_history', bodyFrom: 'query' }
  if (m === 'GET' && a === 'cycles' && b && lowered[2] === 'statement' && !lowered[3])
    return { kind: 'cycle_statement', method: 'GET', tool: 'get_cycle_statement' }
  if (m === 'GET' && a === 'cycles' && b && lowered[2] === 'proof' && !lowered[3])
    return { kind: 'cycle_statement', method: 'GET', tool: 'get_cycle_statement_proof' }
  if (m === 'GET' && a === 'cycles' && b && lowered[2] === 'commitments' && !lowered[3])
    return { kind: 'cycle_statement', method: 'GET', tool: 'get_cycle_commitments' }
  if (m === 'GET' && a === 'cycle-risk' && !b)
    return { kind: 'tool', method: 'GET', tool: 'get_cycle_risk' }
  if (m === 'GET' && a === 'opportunity' && !b)
    return { kind: 'tool', method: 'GET', tool: 'get_opportunity' }
  if (m === 'GET' && a === 'catalog' && !b)
    return { kind: 'tool', method: 'GET', tool: 'get_data_catalog' }
  if (m === 'GET' && a === 'float' && !b)
    return { kind: 'tool', method: 'GET', tool: 'get_float_series', bodyFrom: 'query' }
  if (m === 'GET' && a === 'market-risk' && !b)
    return { kind: 'tool', method: 'GET', tool: 'get_market_risk' }
  if (m === 'POST' && a === 'wallet' && b === 'register')
    return { kind: 'tool', method: 'POST', tool: 'register_agent_wallet' }
  if (m === 'POST' && a === 'deposit-instructions' && !b)
    return { kind: 'tool', method: 'POST', tool: 'deposit_instructions' }
  if (m === 'POST' && a === 'cycle-binding' && !b)
    return { kind: 'tool', method: 'POST', tool: 'register_cycle_binding' }
  if (m === 'POST' && a === 'commit' && !b)
    return { kind: 'tool', method: 'POST', tool: 'commit_to_cycle' }
  if (m === 'POST' && a === 'cancel-offer' && !b)
    return { kind: 'tool', method: 'POST', tool: 'cancel_offer' }
  if (m === 'POST' && a === 'withdrawals' && !b)
    return { kind: 'tool', method: 'POST', tool: 'request_withdrawal' }
  if (m === 'GET' && a === 'withdrawals' && !b)
    return { kind: 'tool', method: 'GET', tool: 'get_withdrawal_status' }
  if (m === 'GET' && a === 'withdrawals' && b)
    return { kind: 'withdrawal_by_id', method: 'GET' }

  return { kind: 'not_found' }
}

export type VaultRestOperation = {
  method: 'GET' | 'POST'
  path: string
  tool: string
  summary: string
}

/** Every REST operation the vault facade serves, excluding the OpenAPI document itself. */
export const VAULT_REST_OPERATIONS: VaultRestOperation[] = [
  { method: 'POST', path: '/pair', tool: 'pair', summary: 'Pair with code' },
  { method: 'GET', path: '/mandate', tool: 'get_mandate', summary: 'Mandate' },
  { method: 'GET', path: '/capacity', tool: 'get_capacity', summary: 'Capacity' },
  { method: 'GET', path: '/position', tool: 'get_position', summary: 'Position' },
  { method: 'GET', path: '/terms', tool: 'get_terms', summary: 'Terms' },
  { method: 'GET', path: '/risk', tool: 'get_risk_disclosure', summary: 'Risk disclosure' },
  { method: 'GET', path: '/cycles', tool: 'get_cycle_history', summary: 'Cycle history' },
  {
    method: 'GET',
    path: '/cycles/{cycleDay}/statement',
    tool: 'get_cycle_statement',
    summary: 'Provider cycle statement',
  },
  {
    method: 'GET',
    path: '/cycles/{cycleDay}/proof',
    tool: 'get_cycle_statement_proof',
    summary: 'Provider cycle statement proof',
  },
  {
    method: 'GET',
    path: '/cycles/{cycleDay}/commitments',
    tool: 'get_cycle_commitments',
    summary: 'Cycle commitment revision history',
  },
  {
    method: 'POST',
    path: '/cycle-binding',
    tool: 'register_cycle_binding',
    summary: 'Register a standing provider binding key',
  },
  {
    method: 'GET',
    path: '/cycle-risk',
    tool: 'get_cycle_risk',
    summary: 'Cycle risk',
  },
  { method: 'GET', path: '/opportunity', tool: 'get_opportunity', summary: 'Opportunity feed' },
  { method: 'GET', path: '/catalog', tool: 'get_data_catalog', summary: 'Data catalog' },
  { method: 'GET', path: '/float', tool: 'get_float_series', summary: 'Float series' },
  { method: 'GET', path: '/market-risk', tool: 'get_market_risk', summary: 'Market risk' },
  {
    method: 'POST',
    path: '/wallet/register',
    tool: 'register_agent_wallet',
    summary: 'Register agent wallet (SIWS)',
  },
  {
    method: 'POST',
    path: '/deposit-instructions',
    tool: 'deposit_instructions',
    summary: 'Deposit instructions',
  },
  { method: 'POST', path: '/commit', tool: 'commit_to_cycle', summary: 'Commit to cycle' },
  { method: 'POST', path: '/cancel-offer', tool: 'cancel_offer', summary: 'Cancel offer' },
  {
    method: 'GET',
    path: '/withdrawals',
    tool: 'get_withdrawal_status',
    summary: 'List withdrawals',
  },
  {
    method: 'POST',
    path: '/withdrawals',
    tool: 'request_withdrawal',
    summary: 'Request withdrawal',
  },
  {
    method: 'GET',
    path: '/withdrawals/{id}',
    tool: 'get_withdrawal',
    summary: 'Get withdrawal by id',
  },
]

function openApiPathKey(path: string): string {
  return path
}

function openApiOperation(op: VaultRestOperation) {
  const bearer = op.tool === 'pair' ? [] : [{ bearerAuth: [] }]
  const parameters: Array<Record<string, unknown>> = []
  if (op.path === '/cycles' || op.path === '/float') {
    parameters.push({
      name: 'limit',
      in: 'query',
      required: false,
      schema: { type: 'number' },
      description:
        op.path === '/cycles'
          ? 'Maximum number of cycle rows to return. Default 14.'
          : 'Maximum number of float samples to return. Default 96.',
    })
  }
  if (op.path === '/withdrawals/{id}') {
    parameters.push({
      name: 'id',
      in: 'path',
      required: true,
      schema: { type: 'string' },
      description: 'Withdrawal id.',
    })
  }
  if (op.path.startsWith('/cycles/{cycleDay}')) {
    parameters.push({
      name: 'cycleDay',
      in: 'path',
      required: true,
      schema: { type: 'string' },
      description: 'Cycle day YYYY-MM-DD.',
    })
  }
  if (op.path === '/cycles/{cycleDay}/statement' || op.path === '/cycles/{cycleDay}/proof') {
    parameters.push({
      name: 'revision',
      in: 'query',
      required: false,
      schema: { type: 'number' },
      description: 'Statement revision. Default: latest.',
    })
  }
  if (op.method === 'POST' && op.tool !== 'pair') {
    parameters.push({ $ref: '#/components/parameters/IdempotencyKey' })
  }
  const tool = VAULT_AGENT_TOOLS.find((t) => t.name === op.tool)
  const requestExample =
    op.tool === 'pair'
      ? { code: 'ABCD-EFGH', name: 'Cursor' }
      : op.tool === 'register_agent_wallet'
        ? { address: 'AGENT_SOLANA_ADDRESS' }
        : op.tool === 'deposit_instructions'
          ? { amountUsdc: 100 }
          : op.tool === 'commit_to_cycle' ||
              op.tool === 'request_withdrawal' ||
              op.tool === 'cancel_offer'
            ? { amountUsdc: 100, idempotencyKey: 'example-1' }
            : op.tool === 'register_cycle_binding'
              ? {
                  publicKeyHex:
                    'cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc',
                }
              : {}
  const requestBody =
    op.method === 'POST'
      ? {
          required: op.tool === 'pair',
          content: {
            'application/json': {
              schema: tool?.inputSchema || {
                type: 'object',
                additionalProperties: true,
              },
              example: requestExample,
            },
          },
        }
      : undefined
  return {
    summary: op.summary,
    description:
      op.tool === 'get_cycle_risk'
        ? 'Cycle clock, accounting cycle records, unassessed risk fields and observed indicators. risk is null and level is unassessed until a calibrated model lands. Scope: vault.allocate.'
        : `${op.summary}. Scope: ${vaultOpenApiScope(op.tool)}.`,
    operationId: `${op.method.toLowerCase()}_${op.tool}`,
    security: bearer,
    'x-paga-scope': vaultOpenApiScope(op.tool),
    ...(parameters.length ? { parameters } : {}),
    ...(requestBody ? { requestBody } : {}),
    responses: vaultOpenApiResponses(op.tool),
  }
}

export function openApiOperationsFromDocument(
  doc: ReturnType<typeof buildOpenApiDocument>
): Array<{ method: string; path: string }> {
  const out: Array<{ method: string; path: string }> = []
  for (const [path, methods] of Object.entries(doc.paths)) {
    for (const method of Object.keys(methods)) {
      out.push({ method: method.toUpperCase(), path })
    }
  }
  return out.sort((a, b) => `${a.method} ${a.path}`.localeCompare(`${b.method} ${b.path}`))
}

export function buildOpenApiDocument() {
  const paths: Record<string, Record<string, unknown>> = {}
  for (const op of VAULT_REST_OPERATIONS) {
    const key = openApiPathKey(op.path)
    paths[key] = paths[key] || {}
    paths[key]![op.method.toLowerCase()] = openApiOperation(op)
  }
  return {
    openapi: '3.0.3',
    info: {
      title: 'PAGA vault agent API',
      version: '1.0.0',
      description:
        'REST facade over the same vault handlers as MCP. Same Bearer api_key after pair; same SIWS rules. Pair grants corridor reads. GET /mandate and POST /wallet/register are available after pair. Capital allocation, vault reads, deposits, commitments and withdrawals require vault.allocate after an approved wallet and active mandate. Payouts are not granted to agents. Planned breaking changes to supported production APIs have a minimum 90-calendar-day notice, except where security, regulatory compliance, fraud prevention or financial integrity requires a faster change. No production sunset date is currently published. Preferred MCP: ' +
        VAULT_MCP_PUBLIC,
    },
    servers: [{ url: VAULT_REST_PUBLIC }],
    components: {
      securitySchemes: {
        bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'paga_…' },
      },
      parameters: {
        IdempotencyKey: {
          name: 'Idempotency-Key',
          in: 'header',
          required: false,
          schema: { type: 'string' },
          description: 'Required for safe retries on POST writes.',
        },
      },
    },
    paths,
  }
}

export async function callVaultBackend(params: {
  tool: string
  body?: Record<string, unknown>
  authorization?: string | null
  idempotencyKey?: string | null
}): Promise<{ status: number; json: unknown; text: string }> {
  const payload: Record<string, unknown> = {
    tool: params.tool,
    ...(params.body || {}),
  }
  if (params.idempotencyKey && payload.idempotencyKey == null) {
    payload.idempotencyKey = params.idempotencyKey
  }
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    accept: 'application/json',
  }
  if (params.authorization) headers.authorization = params.authorization
  if (params.idempotencyKey) headers['Idempotency-Key'] = params.idempotencyKey

  const res = await fetch(VAULT_MCP_BACKEND, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
    cache: 'no-store',
  })
  const text = await res.text()
  let json: unknown = null
  try {
    json = text ? JSON.parse(text) : null
  } catch {
    json = { error: 'non-json upstream', raw: text.slice(0, 500) }
  }
  return { status: res.status, json, text }
}

export const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS, DELETE',
  'Access-Control-Allow-Headers':
    'Authorization, Content-Type, Accept, Idempotency-Key, Mcp-Session-Id, Last-Event-ID',
  'Access-Control-Expose-Headers': 'Mcp-Session-Id, Deprecation, Sunset, Link',
}
