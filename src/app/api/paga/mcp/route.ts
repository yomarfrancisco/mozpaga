import { NextRequest, NextResponse } from 'next/server'
import {
  CORS_HEADERS,
  CORRIDOR_TOOLS,
  SCOPE_CORRIDOR_READ,
  SCOPE_VAULT_ALLOCATE,
  UNIFIED_MCP_URL,
  toolsForScopes,
  type PagaScope,
} from '@/lib/paga/unifiedMcpCatalog'
import { callVaultBackend } from '@/lib/vault/vaultAgentTransport'
import { deprecationHeaders } from '@/lib/paga/apiLifecycle'
import { recordApiUsageSoon } from '@/lib/paga/apiUsage'

const DESK_ACTIONS =
  process.env.DESK_CHATGPT_ACTIONS_URL ||
  'https://us-central1-gobankless-dev.cloudfunctions.net/desk_chatgptActions'

const CORRIDOR_NAMES = new Set(CORRIDOR_TOOLS.map((t) => t.name))

async function callDeskTool(params: {
  tool: string
  body: Record<string, unknown>
  authorization: string | null
}): Promise<{ status: number; json: unknown }> {
  const res = await fetch(`${DESK_ACTIONS}/${params.tool}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(params.authorization ? { authorization: params.authorization } : {}),
    },
    body: JSON.stringify(params.body),
    cache: 'no-store',
  })
  const text = await res.text()
  let json: unknown = {}
  try {
    json = JSON.parse(text)
  } catch {
    json = { raw: text }
  }
  return { status: res.status, json }
}

async function scopesFromAuth(
  authorization: string | null,
  bodyApiKey?: string
): Promise<PagaScope[] | null> {
  const bearer = authorization?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim()
  const apiKey = bearer || bodyApiKey || ''
  if (!apiKey) return null
  try {
    const out = await callDeskTool({
      tool: 'get_mandate',
      body: { api_key: apiKey },
      authorization: `Bearer ${apiKey}`,
    })
    const scopes = (out.json as { scopes?: string[] })?.scopes
    if (Array.isArray(scopes) && scopes.length) {
      return scopes.filter(Boolean) as PagaScope[]
    }
    if (out.status < 400) return [SCOPE_CORRIDOR_READ]
  } catch {
    // fall through
  }
  return [SCOPE_CORRIDOR_READ]
}

function rpcResult(id: string | number | null | undefined, result: unknown) {
  return { jsonrpc: '2.0', id: id ?? null, result }
}

function rpcError(
  id: string | number | null | undefined,
  code: number,
  message: string
) {
  return { jsonrpc: '2.0', id: id ?? null, error: { code, message } }
}

type JsonRpcReq = {
  jsonrpc?: string
  id?: string | number | null
  method?: string
  params?: Record<string, unknown>
}

async function handleJsonRpc(
  msg: JsonRpcReq,
  authorization: string | null,
  idempotencyKey: string | null
): Promise<Record<string, unknown>> {
  const method = String(msg.method || '')
  const id = msg.id ?? null
  const params = (msg.params || {}) as Record<string, unknown>

  if (method === 'initialize') {
    return rpcResult(id, {
      protocolVersion: '2024-11-05',
      capabilities: { tools: { listChanged: true } },
      serverInfo: { name: 'paga-unified-agent', version: '1.0.0' },
      instructions:
        'PAGA one MCP for routing + Phantom. Pair once. Corridor reads always. USDC allocation tools appear when the key has vault.allocate (approved wallet + active mandate). Payouts disabled. Prefer Cursor, OpenClaw, or Claude. Payouts: R10 000 immediately; the rest at 09:00/11:00/13:00/15:00/17:00 SAST. When money lands, quote get_payments.journeys — not a 15:00 cut-off.',
    })
  }
  if (method === 'notifications/initialized' || method === 'initialized') {
    return rpcResult(id, {})
  }
  if (method === 'ping') {
    return rpcResult(id, {})
  }

  if (method === 'tools/list') {
    const scopes = await scopesFromAuth(authorization)
    const tools = toolsForScopes(scopes)
    return rpcResult(id, {
      tools: tools.map((t) => ({
        name: t.name,
        description: t.description,
        inputSchema: t.inputSchema,
      })),
    })
  }

  if (method === 'tools/call') {
    const name = String(params.name || params.tool || '').trim()
    const args =
      params.arguments && typeof params.arguments === 'object'
        ? ({ ...(params.arguments as Record<string, unknown>) } as Record<string, unknown>)
        : {}
    if (!name) return rpcError(id, -32602, 'tools/call requires params.name')

    const scopes = await scopesFromAuth(
      authorization,
      args.api_key != null ? String(args.api_key) : undefined
    )
    const allowed = new Set(toolsForScopes(scopes).map((t) => t.name))
    if (!allowed.has(name) && name !== 'pair') {
      return rpcResult(id, {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              error: `Tool not available for this pairing scopes: ${name}`,
              scopes: scopes || [],
              hint:
                name.startsWith('get_') || name.includes('withdraw') || name.includes('commit')
                  ? 'Requires vault.allocate (approved wallet + active capital mandate).'
                  : 'Re-pair or re-fetch tools/list.',
            }),
          },
        ],
        isError: true,
      })
    }

    let upstream: { status: number; json: unknown }
    if (name === 'pair' || CORRIDOR_NAMES.has(name)) {
      upstream = await callDeskTool({
        tool: name,
        body: args,
        authorization,
      })
    } else {
      upstream = await callVaultBackend({
        tool: name,
        body: args,
        authorization,
        idempotencyKey:
          idempotencyKey ||
          (args.idempotencyKey != null ? String(args.idempotencyKey) : null),
      })
    }

    return rpcResult(id, {
      content: [
        {
          type: 'text',
          text:
            typeof upstream.json === 'string'
              ? upstream.json
              : JSON.stringify(upstream.json, null, 2),
        },
      ],
      isError: upstream.status >= 400,
      structuredContent: upstream.json,
      _meta: { httpStatus: upstream.status, scopes: scopes || [SCOPE_CORRIDOR_READ] },
    })
  }

  return rpcError(id, -32601, `Method not found: ${method}`)
}

function mcpFailed(out: Record<string, unknown>): boolean {
  if (out.error) return true
  const result = out.result as { isError?: boolean } | undefined
  return Boolean(result?.isError)
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS })
}

export async function GET() {
  return NextResponse.json(
    {
      ok: true,
      service: 'paga-unified-agent',
      mcp: UNIFIED_MCP_URL,
      scopes: [SCOPE_CORRIDOR_READ, SCOPE_VAULT_ALLOCATE],
      note: 'One MCP for routing + Phantom. Pair once. tools/list filters by token scope. Payouts disabled. REST twins at /api/desk/* and /api/vault/rest/v1 remain.',
    },
    { headers: CORS_HEADERS }
  )
}

export async function POST(req: NextRequest) {
  const started = Date.now()
  const authorization = req.headers.get('authorization')
  const idempotencyKey = req.headers.get('idempotency-key')
  const lifecycle = deprecationHeaders('POST /api/paga/mcp')
  let body: unknown
  try {
    body = await req.json()
  } catch {
    recordApiUsageSoon({
      surface: 'mcp',
      endpoint: 'invalid_json',
      status: 400,
      latencyMs: Date.now() - started,
      authorization,
    })
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400, headers: { ...CORS_HEADERS, ...lifecycle } })
  }

  if (Array.isArray(body)) {
    const out = []
    for (const msg of body as JsonRpcReq[]) {
      out.push(await handleJsonRpc(msg, authorization, idempotencyKey))
    }
    recordApiUsageSoon({
      surface: 'mcp',
      endpoint: 'batch',
      status: 200,
      latencyMs: Date.now() - started,
      authorization,
      mcpMethod: 'batch',
      failed: out.some((item) => mcpFailed(item as Record<string, unknown>)),
    })
    return NextResponse.json(out, { headers: { ...CORS_HEADERS, ...lifecycle } })
  }

  const obj = (body || {}) as Record<string, unknown>
  const hasLegacyTool = obj.tool != null && String(obj.tool).trim() !== ''
  const isJsonRpc =
    obj.jsonrpc === '2.0' ||
    (!hasLegacyTool && typeof obj.method === 'string' && String(obj.method).length > 0)

  if (isJsonRpc) {
    const method = String(obj.method || 'jsonrpc')
    const toolName =
      method === 'tools/call'
        ? String(((obj.params || {}) as Record<string, unknown>).name || 'tools/call')
        : method
    const out = await handleJsonRpc(obj as JsonRpcReq, authorization, idempotencyKey)
    recordApiUsageSoon({
      surface: 'mcp',
      endpoint: toolName,
      status: 200,
      latencyMs: Date.now() - started,
      authorization,
      bodyApiKey: ((obj.params || {}) as { arguments?: { api_key?: unknown } }).arguments?.api_key
        ? String(((obj.params || {}) as { arguments?: { api_key?: unknown } }).arguments?.api_key)
        : null,
      mcpMethod: method,
      failed: mcpFailed(out),
    })
    return NextResponse.json(out, { headers: { ...CORS_HEADERS, ...lifecycle } })
  }

  // Legacy { tool } → treat as tools/call
  const tool = String(obj.tool || '')
    .replace(/^tools\//, '')
    .trim()
  if (!tool) {
    recordApiUsageSoon({
      surface: 'mcp',
      endpoint: 'missing_tool',
      status: 400,
      latencyMs: Date.now() - started,
      authorization,
    })
    return NextResponse.json(
      { error: 'Expected MCP JSON-RPC or { "tool": "…" }', mcp: UNIFIED_MCP_URL },
      { status: 400, headers: { ...CORS_HEADERS, ...lifecycle } }
    )
  }
  const out = await handleJsonRpc(
    {
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name: tool, arguments: obj },
    },
    authorization,
    idempotencyKey
  )
  recordApiUsageSoon({
    surface: 'mcp',
    endpoint: tool,
    status: 200,
    latencyMs: Date.now() - started,
    authorization,
    bodyApiKey: obj.api_key == null ? null : String(obj.api_key),
    mcpMethod: 'legacy_tool',
    failed: mcpFailed(out),
  })
  return NextResponse.json(out, { headers: { ...CORS_HEADERS, ...lifecycle } })
}
