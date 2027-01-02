import {
  CORS_HEADERS,
  SCOPE_CORRIDOR_READ,
  SCOPE_VAULT_ALLOCATE,
  VAULT_ALLOCATE_TOOLS,
  toolsForScopes,
  type PagaScope,
} from '../paga/unifiedMcpCatalog'
import {
  SANDBOX_API_KEY,
  SANDBOX_CODE,
  sandboxDesk,
  sandboxEventJourneys,
  sandboxProofLookup,
  sandboxProofs,
  sandboxVault,
} from './fixtures'
import { assembleSettlementEvents } from '../desk/settlementEvents'
import { assembleOperatingCalendar } from '../desk/operatingCalendar'
import { sandboxRoutingScenario } from './scenario'
import { sandboxWideScenario } from './wideScenario'
import { takeSandboxToken } from './rateLimit'

export type SandboxResult = {
  status: number
  json: Record<string, unknown>
  headers?: Record<string, string>
}

function bearerToken(authorization: string | null, body: Record<string, unknown>): string {
  const header = String(authorization || '')
  const match = header.match(/^Bearer\s+(.+)$/i)
  return (match?.[1] || String(body.api_key || '')).trim()
}

function clientKey(ip: string): string {
  return ip || 'anonymous'
}

function sandboxScopes(authorization: string | null, body: Record<string, unknown> = {}): PagaScope[] | null {
  const key = bearerToken(authorization, body)
  if (key === SANDBOX_API_KEY) return [SCOPE_CORRIDOR_READ, SCOPE_VAULT_ALLOCATE]
  return null
}

function rateLimited(): SandboxResult {
  return {
    status: 429,
    json: { error: 'Sandbox rate limit exceeded' },
    headers: { 'Retry-After': '60' },
  }
}

function unauthorized(): SandboxResult {
  return { status: 401, json: { error: 'Missing Bearer token' } }
}

function requireSandboxKey(authorization: string | null, body: Record<string, unknown>): SandboxResult | null {
  const key = bearerToken(authorization, body)
  if (!key) return unauthorized()
  if (key !== SANDBOX_API_KEY) return { status: 401, json: { error: 'Invalid agent key' } }
  return null
}

export function handleSandboxPair(body: Record<string, unknown>, ip: string): SandboxResult {
  if (!takeSandboxToken(`pair:${ip || 'anonymous'}`)) return rateLimited()
  const code = String(body.code || '').trim().toUpperCase()
  if (!code) return { status: 400, json: { error: 'pairing code required' } }
  if (code !== SANDBOX_CODE) return { status: 400, json: { error: 'Invalid or used pairing code' } }
  return {
    status: 200,
    json: {
      ...sandboxDesk.pair,
      agent_name: String(body.name || 'Sandbox').slice(0, 64),
    },
  }
}

export function handleSandboxDeskTool(params: {
  tool: string
  body: Record<string, unknown>
  authorization: string | null
  ip: string
}): SandboxResult {
  if (!takeSandboxToken(clientKey(params.ip))) return rateLimited()
  if (params.tool === 'pair') return handleSandboxPair(params.body, params.ip)
  const authError = requireSandboxKey(params.authorization, params.body)
  if (authError) return authError

  if (params.tool === 'get_rates') return { status: 200, json: sandboxDesk.get_rates as Record<string, unknown> }
  if (params.tool === 'get_calendar') return assembleOperatingCalendar(params.body)
  if (params.tool === 'get_payments') return { status: 200, json: sandboxDesk.get_payments as Record<string, unknown> }
  if (params.tool === 'get_events') return assembleSettlementEvents(sandboxEventJourneys, params.body)
  if (params.tool === 'get_linked_banks') {
    return { status: 200, json: sandboxDesk.get_linked_banks as Record<string, unknown> }
  }
  if (params.tool === 'get_mandate') return { status: 200, json: sandboxDesk.get_mandate as Record<string, unknown> }
  if (params.tool === 'split_payout') {
    return { status: 403, json: { error: 'Mandate does not allow split payouts' } }
  }
  if (params.tool === 'get_proof') {
    const paymentReference = String(params.body.paymentReference || params.body.payment_reference || '').trim()
    if (!paymentReference) return { status: 400, json: { error: 'paymentReference required' } }
    const rawPart = params.body.partNo ?? params.body.part_no
    const partNo = rawPart == null || rawPart === '' ? null : Number(rawPart)
    if (partNo != null && (!Number.isInteger(partNo) || partNo < 1)) {
      return { status: 400, json: { error: 'partNo must be a positive integer' } }
    }
    return { status: 200, json: sandboxProofLookup(paymentReference, partNo) }
  }
  return { status: 404, json: { error: 'Unknown tool' } }
}

export function handleSandboxVault(params: {
  method: string
  segments: string[]
  body: Record<string, unknown>
  authorization: string | null
  ip: string
}): SandboxResult {
  if (!takeSandboxToken(clientKey(params.ip))) return rateLimited()
  const [head, next] = params.segments
  if (params.method === 'POST' && head === 'pair') return handleSandboxPair(params.body, params.ip)
  const authError = requireSandboxKey(params.authorization, params.body)
  if (authError) return authError

  if ((params.method === 'GET' || params.method === 'POST') && head === 'cycle-risk') {
    return { status: 200, json: sandboxVault['cycle-risk'] as Record<string, unknown> }
  }
  if (
    (params.method === 'GET' || params.method === 'POST') &&
    head === 'cycles' &&
    params.segments[2] === 'statement'
  ) {
    return { status: 200, json: sandboxVault.statement as Record<string, unknown> }
  }
  if (
    (params.method === 'GET' || params.method === 'POST') &&
    head === 'cycles' &&
    params.segments[2] === 'proof'
  ) {
    return { status: 200, json: sandboxVault.proof as Record<string, unknown> }
  }
  if (
    (params.method === 'GET' || params.method === 'POST') &&
    head === 'cycles' &&
    params.segments[2] === 'commitments'
  ) {
    return { status: 200, json: sandboxVault.commitments as Record<string, unknown> }
  }
  if ((params.method === 'GET' || params.method === 'POST') && head && sandboxVault[head]) {
    return { status: 200, json: sandboxVault[head] as Record<string, unknown> }
  }
  if (params.method === 'POST' && head === 'wallet' && next === 'register') {
    return {
      status: 200,
      json: {
        ok: true,
        sandbox: true,
        agentWallet: 'AGENT_SOLANA_ADDRESS',
        scopes: ['corridor.read', 'vault.allocate'],
        note: 'Sandbox wallet registration. No SIWS and no live wallet.',
      },
    }
  }
  if (params.method === 'POST' && head === 'cycle-binding') {
    return {
      status: 200,
      json: {
        ok: true,
        sandbox: true,
        cycleDay: String(params.body.cycleDay || '2026-12-21'),
        commitmentHex: String(params.body.commitmentHex || ''),
        note: 'Sandbox binding registration. No live cycle.',
      },
    }
  }
  if (params.method === 'POST' && ['deposit-instructions', 'commit', 'cancel-offer', 'withdrawals'].includes(head || '')) {
    return {
      status: 200,
      json: {
        ok: true,
        sandbox: true,
        note: 'Sandbox write. No live USDC moved.',
      },
    }
  }
  return { status: 404, json: { error: 'Not found' } }
}

export function handleSandboxPublicProof(id: string, ip: string): SandboxResult {
  if (!takeSandboxToken(`proof:${ip || 'anonymous'}`)) return rateLimited()
  const proof = sandboxProofs[id]
  if (!proof) return { status: 404, json: { ok: false, error: 'not found' } }
  return { status: 200, json: { ...proof, ok: true } }
}

export function handleSandboxScenario(ip: string, payment?: string | null): SandboxResult {
  if (!takeSandboxToken(clientKey(ip))) return rateLimited()
  if (!payment || payment === 'SANDBOX-REF') {
    return { status: 200, json: sandboxRoutingScenario as unknown as Record<string, unknown> }
  }
  if (payment === 'SANDBOX-WIDE') {
    return { status: 200, json: sandboxWideScenario as unknown as Record<string, unknown> }
  }
  return {
    status: 400,
    json: {
      ok: false,
      error: 'unknown payment',
      payment,
      allowed: ['SANDBOX-REF', 'SANDBOX-WIDE'],
    },
  }
}

export function handleSandboxMcp(params: {
  body: Record<string, unknown>
  authorization: string | null
  ip: string
}): SandboxResult {
  const id = (params.body.id as string | number | null | undefined) ?? null
  const method = String(params.body.method || '')
  if (method === 'initialize') {
    return {
      status: 200,
      json: {
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: '2024-11-05',
          capabilities: { tools: { listChanged: true } },
          serverInfo: { name: 'paga-sandbox-agent', version: '1.0.0' },
          instructions: 'PAGA sandbox MCP. Pair with code SANDBOX. All data is synthetic.',
        },
      },
    }
  }
  if (method === 'notifications/initialized' || method === 'initialized' || method === 'ping') {
    return { status: 200, json: { jsonrpc: '2.0', id, result: {} } }
  }
  if (method === 'tools/list') {
    const tools = toolsForScopes(sandboxScopes(params.authorization, params.body)).map((tool) => ({
      name: tool.name,
      description: tool.description,
      inputSchema: tool.inputSchema,
    }))
    return { status: 200, json: { jsonrpc: '2.0', id, result: { tools } } }
  }
  if (method === 'tools/call') {
    const rpcParams = (params.body.params || {}) as Record<string, unknown>
    const name = String(rpcParams.name || '')
    const args = ((rpcParams.arguments || {}) as Record<string, unknown>) || {}
    if (name === 'pair') {
      const paired = handleSandboxPair(args, params.ip)
      return {
        status: 200,
        json: {
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: JSON.stringify(paired.json) }],
            isError: paired.status >= 400,
            structuredContent: paired.json,
            _meta: { httpStatus: paired.status, scopes: paired.status < 400 ? ['corridor.read', 'vault.allocate'] : [] },
          },
        },
      }
    }
    const scopes = sandboxScopes(params.authorization, args)
    const allowed = new Set(toolsForScopes(scopes).map((tool) => tool.name))
    if (!allowed.has(name) && name !== 'pair') {
      return {
        status: 200,
        json: {
          jsonrpc: '2.0',
          id,
          result: {
            content: [
              {
                type: 'text',
                text: JSON.stringify({
                  error: `Tool not available for this pairing scopes: ${name}`,
                  scopes: scopes || [],
                  hint: VAULT_ALLOCATE_TOOLS.some((tool) => tool.name === name)
                    ? 'Requires vault.allocate (approved wallet + active capital mandate).'
                    : 'Re-pair or re-fetch tools/list.',
                }),
              },
            ],
            isError: true,
            structuredContent: {
              error: `Tool not available for this pairing scopes: ${name}`,
              scopes: scopes || [],
            },
            _meta: { httpStatus: 403, scopes: scopes || [] },
          },
        },
      }
    }
    const vaultTools = new Set(VAULT_ALLOCATE_TOOLS.map((tool) => tool.name))
    const result = vaultTools.has(name)
      ? handleSandboxVault({
          method: name === 'get_cycle_risk' ? 'GET' : 'POST',
          segments:
            name === 'get_cycle_risk'
              ? ['cycle-risk']
              : name === 'get_capacity'
                ? ['capacity']
                : name === 'get_position'
                  ? ['position']
                  : name === 'get_terms'
                    ? ['terms']
                    : name === 'get_cycle_history'
                      ? ['cycles']
                      : name === 'get_cycle_statement'
                        ? ['cycles', String(args.cycleDay || '2026-12-21'), 'statement']
                        : name === 'get_cycle_statement_proof'
                          ? ['cycles', String(args.cycleDay || '2026-12-21'), 'proof']
                          : name === 'get_cycle_commitments'
                            ? ['cycles', String(args.cycleDay || '2026-12-21'), 'commitments']
                          : name === 'register_cycle_binding'
                            ? ['cycle-binding']
                      : name === 'get_opportunity'
                        ? ['opportunity']
                        : name === 'register_agent_wallet'
                          ? ['wallet', 'register']
                          : [name],
          body: args,
          authorization: params.authorization,
          ip: params.ip,
        })
      : handleSandboxDeskTool({
          tool: name,
          body: args,
          authorization: params.authorization,
          ip: params.ip,
        })
    return {
      status: 200,
      json: {
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text: JSON.stringify(result.json) }],
          isError: result.status >= 400,
          structuredContent: result.json,
          _meta: {
            httpStatus: result.status,
            scopes: scopes || [],
          },
        },
      },
    }
  }
  return {
    status: 200,
    json: { jsonrpc: '2.0', id, error: { code: -32601, message: 'Method not found' } },
  }
}

export function sandboxCorsHeaders(): Record<string, string> {
  return { ...CORS_HEADERS }
}

export function requestIp(headers: Headers): string {
  return (
    headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    headers.get('x-real-ip') ||
    'anonymous'
  )
}

export async function readJsonBody(req: Request): Promise<Record<string, unknown>> {
  const text = await req.text()
  if (!text.trim()) return {}
  try {
    const parsed = JSON.parse(text)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {}
  } catch {
    return {}
  }
}
