import { NextRequest, NextResponse } from 'next/server'
import { deprecationHeaders } from '@/lib/paga/apiLifecycle'
import { recordApiUsageSoon } from '@/lib/paga/apiUsage'

const ACTIONS_BASE =
  process.env.DESK_CHATGPT_ACTIONS_URL ||
  'https://us-central1-gobankless-dev.cloudfunctions.net/desk_chatgptActions'

const ALLOWED = new Set([
  'pair',
  'get_rates',
  'get_calendar',
  'get_payments',
  'get_events',
  'get_proof',
  'get_linked_banks',
  'get_mandate',
  'split_payout',
])

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    },
  })
}

function readBodyApiKey(body: string): string | null {
  try {
    const json = JSON.parse(body) as { api_key?: unknown }
    return json.api_key == null ? null : String(json.api_key)
  } catch {
    return null
  }
}

/** Proxy ChatGPT Actions REST tools to Firebase. */
export async function POST(
  req: NextRequest,
  ctx: { params: Promise<{ tool: string }> }
) {
  const { tool } = await ctx.params
  const started = Date.now()
  const surface = `POST /api/desk/${tool}`
  if (!ALLOWED.has(tool)) {
    recordApiUsageSoon({
      surface: 'desk',
      endpoint: tool,
      status: 404,
      latencyMs: Date.now() - started,
      authorization: req.headers.get('authorization'),
    })
    return NextResponse.json({ error: 'Unknown tool' }, { status: 404 })
  }
  try {
    const body = await req.text()
    const res = await fetch(`${ACTIONS_BASE}/${tool}`, {
      method: 'POST',
      headers: {
        'content-type': req.headers.get('content-type') || 'application/json',
        authorization: req.headers.get('authorization') || '',
      },
      body,
      cache: 'no-store',
    })
    const text = await res.text()
    recordApiUsageSoon({
      surface: 'desk',
      endpoint: tool,
      status: res.status,
      latencyMs: Date.now() - started,
      authorization: req.headers.get('authorization'),
      bodyApiKey: readBodyApiKey(body),
    })
    return new NextResponse(text, {
      status: res.status,
      headers: {
        'content-type': res.headers.get('content-type') || 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Expose-Headers': 'Deprecation, Sunset, Link',
        ...deprecationHeaders(surface),
      },
    })
  } catch {
    recordApiUsageSoon({
      surface: 'desk',
      endpoint: tool,
      status: 502,
      latencyMs: Date.now() - started,
      authorization: req.headers.get('authorization'),
    })
    return NextResponse.json({ error: 'Desk tool proxy unavailable' }, { status: 502 })
  }
}
