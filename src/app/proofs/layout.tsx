import type { Metadata } from 'next'
import LegalDocumentShell from '@/components/LegalDocumentShell'
import './proofsPage.css'

export const metadata: Metadata = {
  title: 'Proofs — PAGA',
  description: 'Check PAGA for yourself.',
  alternates: {
    canonical: 'https://www.mozpaga.xyz/proofs',
  },
}

export default function ProofsLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <link rel="preconnect" href="https://cdn.jsdelivr.net" />
      <link
        rel="stylesheet"
        href="https://cdn.jsdelivr.net/npm/@fontsource-variable/dm-sans@5/index.css"
      />
      <LegalDocumentShell>{children}</LegalDocumentShell>
    </>
  )
}
