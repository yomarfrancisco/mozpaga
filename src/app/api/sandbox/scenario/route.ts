import { NextRequest, NextResponse } from 'next/server'
import { handleSandboxScenario, requestIp, sandboxCorsHeaders } from '@/lib/sandbox/handler'

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: sandboxCorsHeaders() })
}

export async function GET(req: NextRequest) {
  const result = handleSandboxScenario(requestIp(req.headers), req.nextUrl.searchParams.get('payment'))
  return NextResponse.json(result.json, {
    status: result.status,
    headers: { ...sandboxCorsHeaders(), ...(result.headers || {}) },
  })
}
