'use client'

import { useEffect } from 'react'
import SplashScreenOverlay from '@/components/SplashScreenOverlay'
import { useHomeArrivalStore } from '@/store/homeArrival'
import { useAuthStore } from '@/store/auth'
import { useWalletStore } from '@/store/wallets'
import { homeArriveMs, splashMinMs } from '@/lib/deskSnap'

function HomeArrivalController() {
  const phase = useHomeArrivalStore((s) => s.phase)
  const authReady = useAuthStore((s) => s.authReady)
  const isAuthed = useAuthStore((s) => s.isAuthed)
  const walletsHydrated = useWalletStore((s) => s.walletsHydrated)

  useEffect(() => {
    if (phase !== 'pulse') return
    const started = Date.now()
    const minMs = splashMinMs()
    const tick = () => {
      const auth = useAuthStore.getState()
      const homeReady = auth.authReady && (!auth.isAuthed || useWalletStore.getState().walletsHydrated)
      if (homeReady && Date.now() - started >= minMs) {
        useHomeArrivalStore.getState().beginArrive()
      }
    }
    tick()
    const id = window.setInterval(tick, 50)
    return () => window.clearInterval(id)
  }, [phase, authReady, isAuthed, walletsHydrated])

  useEffect(() => {
    if (phase !== 'arrive') return
    const t = window.setTimeout(() => {
      useHomeArrivalStore.getState().complete()
    }, homeArriveMs())
    return () => window.clearTimeout(t)
  }, [phase])

  return null
}

export default function SplashOnceProvider({ children }: { children: React.ReactNode }) {
  const phase = useHomeArrivalStore((s) => s.phase)
  const showSplash = phase === 'cover' || phase === 'pulse' || phase === 'arrive'

  return (
    <>
      <HomeArrivalController />
      {children}
      {showSplash ? <SplashScreenOverlay /> : null}
    </>
  )
}
