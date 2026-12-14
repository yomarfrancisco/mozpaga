'use client'

import type { WalletMap } from '@/types/wallet'
import type { FxRates } from '@/lib/exchangeRates/useFxRates'

const KEY = 'paga.lastKnownHome.v1'

export type LastKnownHome = {
  uid: string
  wallets: Partial<WalletMap>
  fx: FxRates | null
  updatedAt: number
}

export function readLastKnownHome(uid: string): LastKnownHome | null {
  if (typeof window === 'undefined' || !uid) return null
  try {
    const raw = window.localStorage.getItem(KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as LastKnownHome
    if (!parsed || parsed.uid !== uid || !parsed.wallets) return null
    return parsed
  } catch {
    return null
  }
}

export function writeLastKnownHome(next: LastKnownHome): void {
  if (typeof window === 'undefined' || !next.uid) return
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    // private mode / quota
  }
}

export function clearLastKnownHome(): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(KEY)
  } catch {
    // private mode
  }
}
