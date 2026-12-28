import pages from './packPages.json'

export type DocsPackPage = {
  href: string
  file: string
  title: string
  description: string
  lead: string
  note: string
  kind: 'page' | 'endpoint'
  html: string
  noteHtml?: string
  afterRequestHtml?: string
  hasRequest?: boolean
  hasResponse?: boolean
  authLabel?: string
  scopeLabel?: string
  mcpLabel?: string
  sandboxLabel?: string
}

const PACK_PAGES = pages as DocsPackPage[]

export function listDocsPackPages(): DocsPackPage[] {
  return PACK_PAGES
}

export function docsPackPage(href: string): DocsPackPage | null {
  return PACK_PAGES.find((page) => page.href === href) || null
}

export function docsPackAddresses(): string[] {
  return PACK_PAGES.map((page) => (page.href ? `/${page.href}` : '/'))
}

export function isDocsHostName(host: string): boolean {
  const name = host.split(':')[0].toLowerCase()
  return name === 'docs.mozpaga.xyz' || name === 'docs.localhost'
}

export function docsPackHref(href: string, docsHost: boolean): string {
  if (href.startsWith('http://') || href.startsWith('https://')) return href
  if (docsHost) return href ? `/${href}` : '/'
  return href ? `/docs/${href}` : '/docs'
}

export function rewritePackHtml(html: string, docsHost: boolean): string {
  if (!docsHost) return html
  return html.replaceAll('href="/docs/', 'href="/').replaceAll('href="/docs"', 'href="/"')
}
