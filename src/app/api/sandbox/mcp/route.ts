import { NextRequest, NextResponse } from 'next/server'
import {
  handleSandboxMcp,
  readJsonBody,
  requestIp,
  sandboxCorsHeaders,
} from '@/lib/sandbox/handler'

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: sandboxCorsHeaders() })
}

export async function POST(req: NextRequest) {
  const body = await readJsonBody(req)
  const result = handleSandboxMcp({
    body,
    authorization: req.headers.get('authorization'),
    ip: requestIp(req.headers),
  })
  return NextResponse.json(result.json, {
    status: result.status,
    headers: { ...sandboxCorsHeaders(), ...(result.headers || {}) },
  })
}
