'use client'

import { create } from 'zustand'

export type HomeArrivalPhase = 'idle' | 'cover' | 'pulse' | 'arrive' | 'done'
export type HomeArrivalSource = 'launch' | 'signup' | null

type HomeArrivalState = {
  phase: HomeArrivalPhase
  source: HomeArrivalSource
  /** First paint: splash G as the launch loading state. */
  beginLaunch: () => void
  /** White splash under the signup sheet, before it drops. */
  beginSignupCover: () => void
  /** Sheet is gone; G breathes until home is ready. */
  beginPulse: () => void
  /** G flies to the home mark; cards and lamp enter. */
  beginArrive: () => void
  complete: () => void
}

export const useHomeArrivalStore = create<HomeArrivalState>((set, get) => ({
  phase: 'pulse',
  source: 'launch',
  beginLaunch: () => {
    if (get().phase === 'pulse' && get().source === 'launch') return
    set({ phase: 'pulse', source: 'launch' })
  },
  beginSignupCover: () => set({ phase: 'cover', source: 'signup' }),
  beginPulse: () => {
    const { phase } = get()
    if (phase === 'arrive' || phase === 'done') return
    set({ phase: 'pulse' })
  },
  beginArrive: () => {
    if (get().phase !== 'pulse') return
    set({ phase: 'arrive' })
  },
  complete: () => set({ phase: 'done', source: get().source }),
}))
