import { NextResponse } from 'next/server'
import {
  cycleRpcHostAllowed,
  cycleRpcOriginAllowed,
  cycleRpcRequestAllowed,
  forwardCycleRpc,
} from '@/lib/vault/cycleRpcProxy'

export const runtime = 'nodejs'

function forbidden() {
  return NextResponse.json({ error: 'This Solana connection is only available from PAGA.' }, { status: 403 })
}

export async function POST(request: Request) {
  const host = request.headers.get('host')
  if (!cycleRpcHostAllowed(host) || !cycleRpcOriginAllowed(request.headers.get('origin'), host)) {
    return forbidden()
  }

  const text = await request.text()
  if (text.length > 8000) {
    return NextResponse.json({ error: 'Request too large' }, { status: 413 })
  }

  let body: unknown
  try {
    body = JSON.parse(text)
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }
  if (!cycleRpcRequestAllowed(body)) {
    return NextResponse.json({ error: 'Unsupported Solana method' }, { status: 400 })
  }

  try {
    const result = await forwardCycleRpc(body)
    return NextResponse.json(result, {
      headers: { 'Cache-Control': 'no-store' },
    })
  } catch {
    return NextResponse.json(
      { jsonrpc: '2.0', id: (body as { id?: unknown }).id ?? 1, error: { message: 'Solana RPC unavailable' } },
      { status: 502 },
    )
  }
}
