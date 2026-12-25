import { NextRequest, NextResponse } from 'next/server'
import { getAuth } from '@/lib/firebase-admin'

export async function requireUser(
  request: NextRequest
): Promise<{ uid: string } | NextResponse> {
  const header = request.headers.get('authorization') || ''
  const match = header.match(/^Bearer\s+(.+)$/i)
  if (!match) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  try {
    const decoded = await getAuth().verifyIdToken(match[1])
    if (!decoded.uid) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    return { uid: decoded.uid }
  } catch {
    return NextResponse.json({ error: 'Invalid token' }, { status: 401 })
  }
}

export function isNextResponse(value: { uid: string } | NextResponse): value is NextResponse {
  return value instanceof NextResponse
}
