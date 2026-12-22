import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

const CANONICAL_ORIGIN = 'https://www.mozpaga.xyz'
const DOCS_ORIGIN = 'https://docs.mozpaga.xyz'

function hostName(host: string): string {
  return host.split(':')[0].toLowerCase()
}

function isDocsHost(host: string): boolean {
  const h = hostName(host)
  return h === 'docs.mozpaga.xyz' || h === 'docs.localhost'
}

function isLegacyAppHost(host: string): boolean {
  const h = hostName(host)
  return h === 'gobankless.app' || h === 'www.gobankless.app'
}

function isCrawlFile(pathname: string): boolean {
  return pathname === '/robots.txt' || pathname === '/sitemap.xml'
}

/**
 * - Quarantine /profile → home
 * - docs.mozpaga.xyz serves the developer docs at the host root
 * - gobankless.app page requests consolidate onto www.mozpaga.xyz
 * - /docs on the app hosts consolidates onto docs.mozpaga.xyz
 */
export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl
  const host = request.headers.get('host') || ''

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
      pathname === '/favicon.ico' ||
      pathname.startsWith('/docs') ||
      isCrawlFile(pathname)
    ) {
      return NextResponse.next()
    }
    const url = request.nextUrl.clone()
    url.pathname = pathname === '/' ? '/docs' : `/docs${pathname}`
    return NextResponse.rewrite(url)
  }

  if (isLegacyAppHost(host)) {
    if (
      pathname.startsWith('/api') ||
      pathname.startsWith('/.well-known') ||
      pathname.startsWith('/_next')
    ) {
      return NextResponse.next()
    }
    const dest = new URL(pathname + request.nextUrl.search, CANONICAL_ORIGIN)
    if (pathname === '/docs' || pathname.startsWith('/docs/')) {
      dest.host = 'docs.mozpaga.xyz'
      dest.pathname = pathname === '/docs' ? '/' : pathname.slice('/docs'.length)
    }
    return NextResponse.redirect(dest, 308)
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
  matcher: ['/((?!_next/static|_next/image|.*\\.(?:png|jpg|jpeg|gif|svg|webp|ico)$).*)'],
}
