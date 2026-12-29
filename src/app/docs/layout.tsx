import type { Viewport } from 'next'
import { headers } from 'next/headers'
import { loadDocsPackNav } from '@/lib/docs/packNav'
import { loadDocsPackSearchIndex } from '@/lib/docs/packSearch'
import { isDocsHostName } from '@/lib/docs/packPages'
import { DocsPackChrome } from './DocsPackChrome'
import './docsPack.css'

const DOCS_SHARE_IMAGE = {
  url: '/docs-pack/assets/paga-architecture-share.png',
  width: 2000,
  height: 1040,
  alt: 'PAGA',
}

export const metadata = {
  metadataBase: new URL('https://docs.mozpaga.xyz'),
  title: {
    default: 'PAGA developer docs',
    template: '%s · PAGA docs',
  },
  description:
    'Cross-border settlement infrastructure for markets where dollar liquidity is hidden and fragmented.',
  icons: {
    icon: [
      { url: '/docs-pack/icons/favicon.ico', sizes: 'any' },
      { url: '/docs-pack/icons/favicon-16x16.png', sizes: '16x16', type: 'image/png' },
      { url: '/docs-pack/icons/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
    ],
    apple: [{ url: '/docs-pack/icons/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
    shortcut: '/docs-pack/icons/favicon.ico',
  },
  manifest: '/docs-pack/site.webmanifest',
  openGraph: {
    title: 'PAGA developer docs',
    description:
      'Cross-border settlement infrastructure for markets where dollar liquidity is hidden and fragmented.',
    url: 'https://docs.mozpaga.xyz/',
    siteName: 'PAGA',
    type: 'website',
    images: [DOCS_SHARE_IMAGE],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'PAGA developer docs',
    description:
      'Cross-border settlement infrastructure for markets where dollar liquidity is hidden and fragmented.',
    images: [DOCS_SHARE_IMAGE.url],
  },
  alternates: {
    canonical: 'https://docs.mozpaga.xyz/',
  },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
  viewportFit: 'cover',
}

export default function DocsLayout({ children }: { children: React.ReactNode }) {
  const host = headers().get('host') || ''
  const docsHost = isDocsHostName(host)
  const groups = loadDocsPackNav()
  const searchDocs = loadDocsPackSearchIndex()

  return (
    <>
      <link rel="preconnect" href="https://cdn.jsdelivr.net" />
      <link
        rel="stylesheet"
        href="https://cdn.jsdelivr.net/npm/@fontsource-variable/dm-sans@5/index.css"
      />
      <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@fontsource/dm-mono@5/400.css" />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'WebSite',
            name: 'PAGA docs',
            url: 'https://docs.mozpaga.xyz',
            publisher: {
              '@type': 'Organization',
              name: 'PAGA',
              logo: 'https://docs.mozpaga.xyz/docs-pack/icons/apple-touch-icon.png',
            },
          }),
        }}
      />
      <DocsPackChrome groups={groups} docsHost={docsHost} searchDocs={searchDocs}>
        {children}
      </DocsPackChrome>
    </>
  )
}
