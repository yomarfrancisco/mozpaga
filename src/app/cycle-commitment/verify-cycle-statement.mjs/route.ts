import { readFile } from 'node:fs/promises'
import path from 'node:path'

export const dynamic = 'force-static'

export async function GET() {
  const file = path.join(process.cwd(), 'public/cycle-commitment/verify-cycle-statement.mjs')
  const body = await readFile(file)
  return new Response(body, {
    headers: {
      'content-type': 'text/javascript; charset=utf-8',
      'content-disposition': 'attachment; filename="verify-cycle-statement.mjs"',
      'cache-control': 'public, max-age=300',
    },
  })
}
