'use client'

/**
 * One shared listener for the signed-in user's payout journeys. Components read it
 * via `usePayoutJourneys()`. Which pay-ins follow a journey is decided by the
 * server and recorded on the journey (`mode: 'live'`); the client never guesses.
 */

import { useEffect, useSyncExternalStore } from 'react'
import { collection, limit, onSnapshot, query, where, type Unsubscribe } from 'firebase/firestore'
import { getFirebaseAuth, getFirestoreDb } from '@/lib/firebase'
import { journeyFromDoc, type PayoutJourney } from './journeyTypes'

export type JourneyState = {
  /** Journeys have reported at least once. */
  ready: boolean
  journeys: PayoutJourney[]
}

const EMPTY: JourneyState = { ready: false, journeys: [] }

let state: JourneyState = EMPTY
const listeners = new Set<() => void>()
let refs = 0
let teardown: (() => void) | null = null

function set(next: Partial<JourneyState>) {
  state = { ...state, ...next }
  listeners.forEach((fn) => fn())
}

function start(): () => void {
  const auth = getFirebaseAuth()
  let unsubJourneys: Unsubscribe | null = null
  const settle = () => set({ ready: true })

  const listen = (uid: string) => {
    unsubJourneys?.()
    unsubJourneys = onSnapshot(
      query(collection(getFirestoreDb(), 'payoutJourneys'), where('userId', '==', uid), limit(200)),
      (snap) => {
        set({
          journeys: snap.docs
            .map((d) => journeyFromDoc(d.id, d.data() as Record<string, unknown>))
            .sort((a, b) => a.acceptedAtMs - b.acceptedAtMs),
        })
        settle()
      },
      () => {
        set({ journeys: [] })
        settle()
      }
    )
  }

  if (auth.currentUser?.uid) listen(auth.currentUser.uid)
  const authUnsub = auth.onAuthStateChanged((user) => {
    if (!user) {
      unsubJourneys?.()
      unsubJourneys = null
      state = EMPTY
      listeners.forEach((fn) => fn())
      return
    }
    listen(user.uid)
  })
  return () => {
    authUnsub()
    unsubJourneys?.()
    state = EMPTY
  }
}

export function usePayoutJourneys(): JourneyState {
  useEffect(() => {
    refs += 1
    if (refs === 1) {
      try {
        teardown = start()
      } catch {
        teardown = null
      }
    }
    return () => {
      refs -= 1
      if (refs === 0) {
        teardown?.()
        teardown = null
      }
    }
  }, [])
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    () => state,
    () => EMPTY
  )
}

/** Ticks `Date.now()` so countdowns and progress move without a new event. */
export function useNowTick(intervalMs = 15_000): number {
  const subscribe = (fn: () => void) => {
    const id = window.setInterval(fn, intervalMs)
    return () => window.clearInterval(id)
  }
  // Quantise so getSnapshot is stable between ticks.
  return useSyncExternalStore(
    subscribe,
    () => Math.floor(Date.now() / intervalMs) * intervalMs,
    () => 0
  )
}
