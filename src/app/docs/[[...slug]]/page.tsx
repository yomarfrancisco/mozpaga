import { notFound } from 'next/navigation'
import {
  loadDocsNav,
  readDocsMarkdown,
  resolveDocsPage,
  rewriteMarkdownLinks,
} from '@/lib/docs/gitbookNav'
import { DocsArticle } from '../DocsArticle'
import { DocsHome } from '../DocsHome'

type PageProps = {
  params: { slug?: string[] }
}

export function generateStaticParams() {
  return loadDocsNav().map((item) => ({
    slug: item.href ? item.href.split('/') : [],
  }))
}

export function generateMetadata({ params }: PageProps) {
  const page = resolveDocsPage(params.slug)
  if (!page) return { title: 'Not found' }
  const path = page.href ? `/${page.href}` : '/'
  return {
    title: page.title,
    alternates: {
      canonical: `https://docs.mozpaga.xyz${path === '/' ? '/' : path}`,
    },
  }
}

export default function DocsPage({ params }: PageProps) {
  const page = resolveDocsPage(params.slug)
  if (!page) notFound()

  if (!page.href) return <DocsHome />

  const raw = readDocsMarkdown(page.filePath)
  const markdown = rewriteMarkdownLinks(raw, page.href)
  return <DocsArticle page={page} markdown={markdown} />
}
