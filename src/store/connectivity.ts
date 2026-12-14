'use client'

import { create } from 'zustand'
import type { FxRates } from '@/lib/exchangeRates/useFxRates'
import { readLastKnownHome, writeLastKnownHome } from '@/lib/lastKnownHome'
import type { WalletMap } from '@/types/wallet'

type ConnectivityState = {
  online: boolean
  lastUid: string | null
  lastUpdatedAt: number | null
  lastFx: FxRates | null
  setOnline: (online: boolean) => void
  rememberLive: (opts: {
    uid?: string | null
    wallets?: Partial<WalletMap>
    fx?: FxRates | null
    at?: number
  }) => void
  hydrateFromCache: (uid: string) => void
}

function readOnline(): boolean {
  if (typeof navigator === 'undefined') return true
  return navigator.onLine
}

export const useConnectivityStore = create<ConnectivityState>((set, get) => ({
  online: readOnline(),
  lastUid: null,
  lastUpdatedAt: null,
  lastFx: null,
  setOnline: (online) => set({ online }),
  rememberLive: ({ uid, wallets, fx, at }) => {
    const when = at ?? Date.now()
    const resolvedUid = uid || get().lastUid
    set((s) => ({
      lastUpdatedAt: when,
      lastFx: fx === undefined ? s.lastFx : fx,
      lastUid: resolvedUid || s.lastUid,
    }))
    if (!resolvedUid) return
    const prev = readLastKnownHome(resolvedUid)
    writeLastKnownHome({
      uid: resolvedUid,
      wallets: wallets ?? prev?.wallets ?? {},
      fx: fx === undefined ? prev?.fx ?? get().lastFx : fx,
      updatedAt: when,
    })
  },
  hydrateFromCache: (uid) => {
    const cached = readLastKnownHome(uid)
    if (!cached) return
    set({
      lastUid: uid,
      lastUpdatedAt: cached.updatedAt,
      lastFx: cached.fx,
    })
  },
}))

export function bindConnectivityListeners(): () => void {
  if (typeof window === 'undefined') return () => {}
  const sync = () => useConnectivityStore.getState().setOnline(navigator.onLine)
  sync()
  window.addEventListener('online', sync)
  window.addEventListener('offline', sync)
  return () => {
    window.removeEventListener('online', sync)
    window.removeEventListener('offline', sync)
  }
}

export function formatLastUpdatedClock(at: number): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date(at))
  } catch {
    const d = new Date(at)
    const hh = String(d.getHours()).padStart(2, '0')
    const mm = String(d.getMinutes()).padStart(2, '0')
    return `${hh}:${mm}`
  }
}
