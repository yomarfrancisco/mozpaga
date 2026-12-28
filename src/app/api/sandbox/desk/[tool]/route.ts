import { NextRequest, NextResponse } from 'next/server'
import {
  handleSandboxDeskTool,
  readJsonBody,
  requestIp,
  sandboxCorsHeaders,
} from '@/lib/sandbox/handler'
import { recordApiUsageSoon } from '@/lib/paga/apiUsage'

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: sandboxCorsHeaders() })
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ tool: string }> }) {
  const started = Date.now()
  const { tool } = await ctx.params
  const body = await readJsonBody(req)
  const result = handleSandboxDeskTool({
    tool,
    body,
    authorization: req.headers.get('authorization'),
    ip: requestIp(req.headers),
  })
  recordApiUsageSoon({
    surface: 'sandbox',
    endpoint: tool,
    status: result.status,
    latencyMs: Date.now() - started,
    authorization: req.headers.get('authorization'),
    bodyApiKey: body.api_key == null ? null : String(body.api_key),
  })
  return NextResponse.json(result.json, {
    status: result.status,
    headers: { ...sandboxCorsHeaders(), ...(result.headers || {}) },
  })
}
