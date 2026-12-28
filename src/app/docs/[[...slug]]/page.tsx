import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import { loadDocsNav, resolveDocsPage } from '@/lib/docs/gitbookNav'
import { listDocsApiOperations, resolveDocsApiOperation } from '@/lib/docs/apiCatalog'
import { docsPackPage, isDocsHostName, rewritePackHtml } from '@/lib/docs/packPages'
import { DocsPackEndpoint } from '../DocsPackEndpoint'
import { DocsPackHtml } from '../DocsPackHtml'

type PageProps = {
  params: { slug?: string[] }
}

function extraSlugs(): string[][] {
  return [
    ['guides', 'routing-replay'],
    ['quickstart', 'cursor'],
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
  const pack = docsPackPage(key)
  if (pack) {
    return {
      title: pack.title,
      description: pack.description,
      alternates: { canonical: `https://docs.mozpaga.xyz/${key}` },
    }
  }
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
  if (!page && key !== 'guides/routing-replay') {
    return { title: 'Not found' }
  }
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
  const docsHost = isDocsHostName(headers().get('host') || '')

  if (slug[0] === 'rest' && (slug[1] === 'desk' || slug[1] === 'vault') && slug[2] && !slug[3]) {
    const op = resolveDocsApiOperation(slug[1], slug[2])
    if (!op) notFound()
    return (
      <DocsPackEndpoint
        op={op}
        siblings={listDocsApiOperations(op.surface)}
        pack={docsPackPage(op.href)}
        docsHost={docsHost}
      />
    )
  }

  const pack = docsPackPage(key)
  if (pack?.kind === 'page') {
    return <DocsPackHtml html={rewritePackHtml(pack.html, docsHost)} />
  }

  const page = resolveDocsPage(params.slug)
  if (!page) notFound()
  notFound()
}
