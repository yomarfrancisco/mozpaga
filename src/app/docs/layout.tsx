import { headers } from 'next/headers'
import { loadDocsPackNav } from '@/lib/docs/packNav'
import { isDocsHostName } from '@/lib/docs/packPages'
import { DocsPackChrome } from './DocsPackChrome'
import './docsPack.css'

export const metadata = {
  metadataBase: new URL('https://docs.mozpaga.xyz'),
  title: {
    default: 'PAGA developer docs',
    template: '%s · PAGA docs',
  },
  description:
    'Cross-border settlement infrastructure for markets where dollar liquidity is hidden and fragmented.',
  alternates: {
    canonical: 'https://docs.mozpaga.xyz/',
  },
}

export default function DocsLayout({ children }: { children: React.ReactNode }) {
  const host = headers().get('host') || ''
  const docsHost = isDocsHostName(host)
  const groups = loadDocsPackNav()

  return (
    <>
      <link rel="preconnect" href="https://cdn.jsdelivr.net" />
      <link
        rel="stylesheet"
        href="https://cdn.jsdelivr.net/npm/@fontsource-variable/dm-sans@5/index.css"
      />
      <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@fontsource/dm-mono@5/400.css" />
      <DocsPackChrome groups={groups} docsHost={docsHost}>
        {children}
      </DocsPackChrome>
    </>
  )
}
