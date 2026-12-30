'use client'

import { useEffect } from 'react'
import { usePathname } from 'next/navigation'
import { isDocsSurface } from '@/lib/docs/docsSurface'
import SplashScreenOverlay from '@/components/SplashScreenOverlay'
import { useHomeArrivalStore } from '@/store/homeArrival'
import { useAuthStore } from '@/store/auth'
import { useWalletStore } from '@/store/wallets'
import {
  bindConnectivityListeners,
  useConnectivityStore,
} from '@/store/connectivity'
import {
  homeArriveMs,
  splashMinMs,
  SPLASH_OFFLINE_MS,
  SPLASH_STILL_MS,
} from '@/lib/deskSnap'

function splashCanArrive(): boolean {
  const auth = useAuthStore.getState()
  if (!auth.authReady) return false
  if (useConnectivityStore.getState().online) return true
  if (!auth.isAuthed) return true
  return useWalletStore.getState().walletsHydrated
}

function HomeArrivalController() {
  const phase = useHomeArrivalStore((s) => s.phase)
  const bootEpoch = useHomeArrivalStore((s) => s.bootEpoch)
  const bootHint = useHomeArrivalStore((s) => s.bootHint)
  const authReady = useAuthStore((s) => s.authReady)
  const online = useConnectivityStore((s) => s.online)
  const walletsHydrated = useWalletStore((s) => s.walletsHydrated)

  useEffect(() => bindConnectivityListeners(), [])

  useEffect(() => {
    if (phase !== 'pulse') return
    const started = Date.now()
    const minMs = splashMinMs()
    const tick = () => {
      const elapsed = Date.now() - started
      const arrival = useHomeArrivalStore.getState()
      if (splashCanArrive() && elapsed >= minMs) {
        arrival.beginArrive()
        return
      }
      if (elapsed >= SPLASH_OFFLINE_MS) {
        if (arrival.bootHint !== 'offline') arrival.setBootHint('offline')
      } else if (elapsed >= SPLASH_STILL_MS) {
        if (arrival.bootHint !== 'still') arrival.setBootHint('still')
      }
    }
    tick()
    const id = window.setInterval(tick, 50)
    return () => window.clearInterval(id)
  }, [phase, bootEpoch, authReady, online, walletsHydrated])

  useEffect(() => {
    if (phase !== 'pulse') return
    if (bootHint !== 'offline') return
    if (!splashCanArrive()) return
    useHomeArrivalStore.getState().beginArrive()
  }, [phase, bootHint, online, authReady, walletsHydrated])

  useEffect(() => {
    if (phase !== 'arrive') return
    const t = window.setTimeout(() => {
      useHomeArrivalStore.getState().complete()
    }, homeArriveMs())
    return () => window.clearTimeout(t)
  }, [phase])

  return null
}

export default function SplashOnceProvider({
  children,
  docsHost = false,
}: {
  children: React.ReactNode
  docsHost?: boolean
}) {
  const pathname = usePathname()
  const phase = useHomeArrivalStore((s) => s.phase)
  const host = typeof window === 'undefined' ? '' : window.location.hostname
  const hideSplash =
    docsHost ||
    pathname === '/status' ||
    pathname.startsWith('/status/') ||
    pathname === '/i' ||
    pathname.startsWith('/i/') ||
    pathname.startsWith('/internal/invoice-screens') ||
    isDocsSurface(pathname, host)
  const showSplash = !hideSplash && (phase === 'cover' || phase === 'pulse' || phase === 'arrive')

  return (
    <>
      <HomeArrivalController />
      {children}
      {showSplash ? <SplashScreenOverlay /> : null}
    </>
  )
}
