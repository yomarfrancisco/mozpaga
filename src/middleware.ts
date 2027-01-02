import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

const DOCS_ORIGIN = 'https://docs.mozpaga.xyz'

function hostName(host: string): string {
  return host.split(':')[0].toLowerCase()
}

function isDocsHost(host: string): boolean {
  const h = hostName(host)
  return h === 'docs.mozpaga.xyz' || h === 'docs.localhost'
}

function isStatusHost(host: string): boolean {
  const h = hostName(host)
  return h === 'status.mozpaga.xyz' || h === 'status.localhost'
}

function isCrawlFile(pathname: string): boolean {
  return pathname === '/robots.txt' || pathname === '/sitemap.xml'
}

/**
 * - Quarantine /profile → home
 * - docs.mozpaga.xyz serves the developer docs at the host root
 * - /docs on the app hosts consolidates onto docs.mozpaga.xyz
 */
export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl
  const host = request.headers.get('host') || ''

  if (
    pathname === '/concepts/cycle-statement-trust' ||
    pathname === '/docs/concepts/cycle-statement-trust'
  ) {
    if (isDocsHost(host) || hostName(host) === 'localhost' || hostName(host) === '127.0.0.1') {
      const dest = isDocsHost(host)
        ? '/concepts/cycle-statement-verification'
        : '/docs/concepts/cycle-statement-verification'
      return NextResponse.redirect(new URL(`${dest}#what-a-match-proves`, request.url), 308)
    }
    return NextResponse.redirect(
      new URL(`${DOCS_ORIGIN}/concepts/cycle-statement-verification#what-a-match-proves`),
      308,
    )
  }

  if (isStatusHost(host)) {
    if (
      pathname.startsWith('/_next') ||
      pathname.startsWith('/api') ||
      pathname.startsWith('/assets') ||
      pathname === '/favicon.ico' ||
      pathname === '/status' ||
      isCrawlFile(pathname)
    ) {
      return NextResponse.next()
    }
    const url = request.nextUrl.clone()
    url.pathname = pathname === '/' ? '/status' : `/status${pathname}`
    return NextResponse.rewrite(url)
  }

  if (isDocsHost(host)) {
    if (pathname === '/robots.txt') {
      return new NextResponse(
        'User-agent: *\nAllow: /\n\nSitemap: https://docs.mozpaga.xyz/sitemap.xml\n',
        { headers: { 'content-type': 'text/plain; charset=utf-8' } },
      )
    }
    if (
      pathname.startsWith('/_next') ||
      pathname.startsWith('/api') ||
      pathname.startsWith('/assets') ||
      pathname.startsWith('/docs-pack') ||
      pathname.startsWith('/docs') ||
      isCrawlFile(pathname)
    ) {
      return NextResponse.next()
    }
    if (pathname === '/favicon.ico') {
      const url = request.nextUrl.clone()
      url.pathname = '/docs-pack/icons/favicon.ico'
      return NextResponse.rewrite(url)
    }
    const accept = request.headers.get('accept') || ''
    const wantsMarkdown =
      pathname.endsWith('.md') ||
      (accept.includes('text/markdown') && !accept.includes('text/html'))
    const url = request.nextUrl.clone()
    if (pathname === '/llms.txt' || pathname === '/llms-full.txt') {
      url.pathname = `/docs${pathname}`
      return NextResponse.rewrite(url)
    }
    if (wantsMarkdown) {
      const clean = pathname.replace(/\.md$/, '')
      url.pathname = clean === '/' || clean === '/index' ? '/docs/raw' : `/docs/raw${clean}`
      return NextResponse.rewrite(url)
    }
    url.pathname = pathname === '/' ? '/docs' : `/docs${pathname}`
    return NextResponse.rewrite(url)
  }

  const h = hostName(host)
  if (
    (h === 'mozpaga.xyz' || h === 'www.mozpaga.xyz') &&
    (pathname === '/docs' || pathname.startsWith('/docs/'))
  ) {
    const destPath = pathname === '/docs' ? '/' : pathname.slice('/docs'.length)
    return NextResponse.redirect(
      new URL(destPath + request.nextUrl.search, DOCS_ORIGIN),
      308,
    )
  }

  if (pathname !== '/profile' && !pathname.startsWith('/profile/')) {
    return NextResponse.next()
  }

  const url = request.nextUrl.clone()
  url.pathname = '/'
  if (url.searchParams.get('activity') === '1') {
    url.searchParams.delete('activity')
    url.searchParams.set('desk', '1')
  }
  return NextResponse.redirect(url)
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|.*\\.(?:png|jpg|jpeg|gif|svg|webp|ico)$).*)',
    '/favicon.ico',
  ],
}
