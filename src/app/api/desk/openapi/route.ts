import { NextResponse } from 'next/server'
import { buildDeskOpenApi } from '@/lib/desk/deskOpenApi'

/** Public OpenAPI for desk REST and ChatGPT Custom GPT Actions import. */
export async function GET() {
  return NextResponse.json(buildDeskOpenApi(), {
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
    },
  })
}
