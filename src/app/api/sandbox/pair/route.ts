import { NextRequest, NextResponse } from 'next/server'
import {
  handleSandboxPair,
  readJsonBody,
  requestIp,
  sandboxCorsHeaders,
} from '@/lib/sandbox/handler'

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: sandboxCorsHeaders() })
}

export async function POST(req: NextRequest) {
  const body = await readJsonBody(req)
  const result = handleSandboxPair(body, requestIp(req.headers))
  return NextResponse.json(result.json, {
    status: result.status,
    headers: { ...sandboxCorsHeaders(), ...(result.headers || {}) },
  })
}
