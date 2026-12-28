import { notFound } from 'next/navigation'
import {
  loadDocsNav,
  readDocsMarkdown,
  resolveDocsPage,
  rewriteMarkdownLinks,
} from '@/lib/docs/gitbookNav'
import { listDocsApiOperations, resolveDocsApiOperation } from '@/lib/docs/apiCatalog'
import { DocsAgents } from '../DocsAgents'
import { DocsApiOperation } from '../DocsApiOperation'
import { DocsArticle } from '../DocsArticle'
import { DocsHome } from '../DocsHome'

type PageProps = {
  params: { slug?: string[] }
}

function extraSlugs(): string[][] {
  return [
    ['guides', 'routing-replay'],
    ...listDocsApiOperations().map((op) => op.href.split('/')),
  ]
}

export function generateStaticParams() {
  const published = loadDocsNav().map((item) => ({
    slug: item.href ? item.href.split('/') : [],
  }))
  const extra = extraSlugs()
    .filter((slug) => !published.some((item) => item.slug.join('/') === slug.join('/')))
    .map((slug) => ({ slug }))
  return [...published, ...extra]
}

export function generateMetadata({ params }: PageProps) {
  const slug = params.slug || []
  const key = slug.join('/')
  if (slug[0] === 'rest' && (slug[1] === 'desk' || slug[1] === 'vault') && slug[2]) {
    const op = resolveDocsApiOperation(slug[1], slug[2])
    if (op) {
      return {
        title: op.tool,
        alternates: { canonical: `https://docs.mozpaga.xyz/${op.href}` },
      }
    }
  }
  const page = resolveDocsPage(params.slug)
  if (!page && key !== 'guides/routing-replay') return { title: 'Not found' }
  const path = key ? `/${key}` : '/'
  return {
    title: page?.title || 'Routing replay',
    alternates: {
      canonical: `https://docs.mozpaga.xyz${path === '/' ? '/' : path}`,
    },
  }
}

export default function DocsPage({ params }: PageProps) {
  const slug = params.slug || []
  const key = slug.join('/')

  if (!key) return <DocsHome />

  if (slug[0] === 'rest' && (slug[1] === 'desk' || slug[1] === 'vault') && slug[2] && !slug[3]) {
    const op = resolveDocsApiOperation(slug[1], slug[2])
    if (!op) notFound()
    const markdown = [
      `# ${op.tool}`,
      '',
      `${op.method} ${op.path}`,
      '',
      op.description || op.summary,
      '',
      `Scope: ${op.scope}`,
      `Authentication: ${op.authentication}`,
      op.mcpTool ? `MCP tool: ${op.mcpTool}` : 'MCP tool: none',
      `Sandbox: ${op.sandbox ? 'available' : 'copy only'}`,
    ].join('\n')
    return <DocsApiOperation op={op} markdown={markdown} />
  }

  if (key === 'quickstart/cursor') {
    const page = resolveDocsPage(params.slug)
    if (!page) notFound()
    const markdown = rewriteMarkdownLinks(readDocsMarkdown(page.filePath), page.href)
    return (
      <>
        <DocsAgents />
        <DocsArticle page={page} markdown={markdown} />
      </>
    )
  }

  const page = resolveDocsPage(params.slug)
  if (!page) notFound()

  const raw = readDocsMarkdown(page.filePath)
  const markdown = rewriteMarkdownLinks(raw, page.href)
  return <DocsArticle page={page} markdown={markdown} />
}
