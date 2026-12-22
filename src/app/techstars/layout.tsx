import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'PAGA · Techstars memo',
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
    canonical: 'https://www.mozpaga.xyz/techstars',
  },
}

export default function TechstarsLayout({ children }: { children: React.ReactNode }) {
  return children
}
