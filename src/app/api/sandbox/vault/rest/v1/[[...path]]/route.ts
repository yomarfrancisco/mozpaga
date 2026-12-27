import { NextRequest, NextResponse } from 'next/server'
import {
  handleSandboxVault,
  readJsonBody,
  requestIp,
  sandboxCorsHeaders,
} from '@/lib/sandbox/handler'

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: sandboxCorsHeaders() })
}

async function handle(req: NextRequest, ctx: { params: Promise<{ path?: string[] }> }) {
  const { path } = await ctx.params
  const body = req.method === 'GET' ? {} : await readJsonBody(req)
  const result = handleSandboxVault({
    method: req.method,
    segments: path || [],
    body,
    authorization: req.headers.get('authorization'),
    ip: requestIp(req.headers),
  })
  return NextResponse.json(result.json, {
    status: result.status,
    headers: { ...sandboxCorsHeaders(), ...(result.headers || {}) },
  })
}

export const GET = handle
export const POST = handle
