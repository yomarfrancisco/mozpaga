import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'PAGA · Response to the EASY Residency follow-up questions',
  description:
    'Ownership and licensing, capital efficiency, fee compression and how the routing engine scales beyond Mozambique.',
  robots: {
    index: false,
    follow: false,
    googleBot: {
      index: false,
      follow: false,
    },
  },
  alternates: {
    canonical: 'https://www.mozpaga.xyz/yzi',
  },
}

export default function YziLayout({ children }: { children: React.ReactNode }) {
  return children
}
