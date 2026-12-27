import { NextRequest, NextResponse } from 'next/server'
import { handleSandboxPublicProof, requestIp, sandboxCorsHeaders } from '@/lib/sandbox/handler'

export async function GET(req: NextRequest) {
  const id = String(req.nextUrl.searchParams.get('id') || '')
    .replace(/[^\w-]+/g, '')
    .slice(0, 64)
  if (!id) {
    return NextResponse.json({ ok: false, error: 'id required' }, { status: 400, headers: sandboxCorsHeaders() })
  }
  const result = handleSandboxPublicProof(id, requestIp(req.headers))
  return NextResponse.json(result.json, {
    status: result.status,
    headers: { ...sandboxCorsHeaders(), ...(result.headers || {}) },
  })
}
