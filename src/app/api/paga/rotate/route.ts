import { NextRequest, NextResponse } from 'next/server'
import { CORS_HEADERS } from '@/lib/paga/unifiedMcpCatalog'

const DESK_ACTIONS =
  process.env.DESK_CHATGPT_ACTIONS_URL ||
  'https://us-central1-gobankless-dev.cloudfunctions.net/desk_chatgptActions'

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS })
}

export async function POST(req: NextRequest) {
  try {
    const res = await fetch(`${DESK_ACTIONS}/rotate`, {
      method: 'POST',
      headers: {
        'content-type': req.headers.get('content-type') || 'application/json',
        authorization: req.headers.get('authorization') || '',
      },
      body: await req.text(),
      cache: 'no-store',
    })
    const text = await res.text()
    return new NextResponse(text, {
      status: res.status,
      headers: {
        'content-type': res.headers.get('content-type') || 'application/json',
        ...CORS_HEADERS,
      },
    })
  } catch {
    return NextResponse.json({ error: 'Rotate proxy unavailable' }, { status: 502, headers: CORS_HEADERS })
  }
}
