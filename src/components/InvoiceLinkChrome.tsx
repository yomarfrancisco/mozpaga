'use client'

import { usePathname } from 'next/navigation'

export function InvoiceLinkChrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || ''
  if (pathname === '/i' || pathname.startsWith('/i/')) return null
  return <>{children}</>
}
