import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'PAGA · Pre-seed',
  description: 'PAGA pre-seed deck — December 2026.',
  robots: {
    index: false,
    follow: false,
    googleBot: {
      index: false,
      follow: false,
    },
  },
  alternates: {
    canonical: 'https://www.mozpaga.xyz/tsdeck',
  },
}

export default function TsDeckLayout({ children }: { children: React.ReactNode }) {
  return children
}
