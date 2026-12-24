'use client'

import { create } from 'zustand'
import { useDeskChromeStore } from '@/store/deskChrome'
import { useAuthStore } from '@/store/auth'

export type HomeArrivalPhase = 'idle' | 'cover' | 'pulse' | 'arrive' | 'done'
export type HomeArrivalSource = 'launch' | 'signup' | null
export type SplashBootHint = 'none' | 'still' | 'offline'

type HomeArrivalState = {
  phase: HomeArrivalPhase
  source: HomeArrivalSource
  bootHint: SplashBootHint
  bootEpoch: number
  /** First paint: splash G as the launch loading state. */
  beginLaunch: () => void
  /** White splash under the signup sheet, before it drops. */
  beginSignupCover: () => void
  /** Desktop sign-in: pop-up is gone; G fades out and the portrait fades in. */
  beginSignupDesktopArrive: () => void
  /** Sheet is gone; G breathes until home is ready. */
  beginPulse: () => void
  /** G flies to the home mark; cards and lamp enter. */
  beginArrive: () => void
  setBootHint: (hint: SplashBootHint) => void
  retrySplash: () => void
  complete: () => void
}

export const useHomeArrivalStore = create<HomeArrivalState>((set, get) => ({
  phase: 'pulse',
  source: 'launch',
  bootHint: 'none',
  bootEpoch: 0,
  beginLaunch: () => {
    if (get().phase === 'pulse' && get().source === 'launch') return
    set({ phase: 'pulse', source: 'launch', bootHint: 'none' })
  },
  beginSignupCover: () => {
    // Sign-up lands on home with send in focus.
    useDeskChromeStore.getState().resetToDesk()
    set({ phase: 'cover', source: 'signup', bootHint: 'none' })
  },
  beginSignupDesktopArrive: () => {
    set({ phase: 'arrive', source: 'signup', bootHint: 'none' })
  },
  beginPulse: () => {
    const { phase } = get()
    if (phase === 'arrive' || phase === 'done') return
    set({ phase: 'pulse' })
  },
  beginArrive: () => {
    if (get().phase !== 'pulse') return
    set({ phase: 'arrive', bootHint: 'none' })
  },
  setBootHint: (bootHint) => {
    if (get().phase !== 'pulse') return
    set({ bootHint })
  },
  retrySplash: () => {
    set((s) => ({
      phase: 'pulse',
      bootHint: 'none',
      bootEpoch: s.bootEpoch + 1,
    }))
  },
  complete: () => {
    const source = get().source
    set({ phase: 'done', source, bootHint: 'none' })
    if (
      source === 'signup' &&
      typeof window !== 'undefined' &&
      window.matchMedia('(min-width: 1200px)').matches
    ) {
      useAuthStore.getState().runPendingAuthAction()
    }
  },
}))
