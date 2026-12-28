import { markdownForDocsPath } from '@/lib/docs/docsMarkdown'

export function GET(_req: Request, ctx: { params: { slug?: string[] } }) {
  const markdown = markdownForDocsPath(ctx.params.slug)
  if (!markdown) {
    return new Response('Not found', { status: 404 })
  }
  return new Response(markdown, {
    headers: {
      'content-type': 'text/markdown; charset=utf-8',
      'cache-control': 'public, max-age=60',
    },
  })
}
