import { NextRequest, NextResponse } from 'next/server'
import { CORS_HEADERS, UNIFIED_MCP_URL } from '@/lib/paga/unifiedMcpCatalog'
import { recordApiUsageSoon } from '@/lib/paga/apiUsage'

const DESK_ACTIONS =
  process.env.DESK_CHATGPT_ACTIONS_URL ||
  'https://us-central1-gobankless-dev.cloudfunctions.net/desk_chatgptActions'

/** Unified pair — same handler as desk pair (now exchanges unified keys). */
export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS })
}

export async function POST(req: NextRequest) {
  const started = Date.now()
  try {
    const body = await req.text()
    const res = await fetch(`${DESK_ACTIONS}/pair`, {
      method: 'POST',
      headers: {
        'content-type': req.headers.get('content-type') || 'application/json',
      },
      body,
      cache: 'no-store',
    })
    const text = await res.text()
    let json: Record<string, unknown> = {}
    try {
      json = JSON.parse(text)
    } catch {
      recordApiUsageSoon({
        surface: 'pair',
        endpoint: 'pair',
        status: res.status,
        latencyMs: Date.now() - started,
      })
      return new NextResponse(text, {
        status: res.status,
        headers: { 'content-type': 'application/json', ...CORS_HEADERS },
      })
    }
    if (!json.mcp_server) json.mcp_server = UNIFIED_MCP_URL
    recordApiUsageSoon({
      surface: 'pair',
      endpoint: 'pair',
      status: res.status,
      latencyMs: Date.now() - started,
    })
    return NextResponse.json(json, { status: res.status, headers: CORS_HEADERS })
  } catch {
    recordApiUsageSoon({
      surface: 'pair',
      endpoint: 'pair',
      status: 502,
      latencyMs: Date.now() - started,
    })
    return NextResponse.json({ error: 'Pair proxy unavailable' }, { status: 502, headers: CORS_HEADERS })
  }
}
