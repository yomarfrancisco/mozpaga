import { NextRequest, NextResponse } from 'next/server'
import { assembleStatus, publicStatusPayload } from '@/lib/status/assembleStatus'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const origin = req.nextUrl.origin
  const report = await assembleStatus(origin)
  return NextResponse.json(publicStatusPayload(report), {
    headers: {
      'Cache-Control': 'no-store',
    },
  })
}
