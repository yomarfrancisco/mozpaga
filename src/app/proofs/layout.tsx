import type { Metadata } from 'next'
import LegalDocumentShell from '@/components/LegalDocumentShell'

export const metadata: Metadata = {
  title: 'Proofs — PAGA',
  description:
    'Public transparency for PAGA: payment settlement evidence, capital statement verification, and treasury aggregates.',
  alternates: {
    canonical: 'https://www.mozpaga.xyz/proofs',
  },
}

export default function ProofsLayout({ children }: { children: React.ReactNode }) {
  return <LegalDocumentShell>{children}</LegalDocumentShell>
}
