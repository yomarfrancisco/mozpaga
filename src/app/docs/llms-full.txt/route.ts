import { renderLlmsFullTxt } from '@/lib/docs/llmsTxt'

export function GET() {
  return new Response(renderLlmsFullTxt(), {
    headers: {
      'content-type': 'text/plain; charset=utf-8',
      'cache-control': 'public, max-age=60',
    },
  })
}
