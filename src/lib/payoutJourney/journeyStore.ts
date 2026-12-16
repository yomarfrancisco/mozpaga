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
  const merged = { ...state, ...next }
  // No change → no notification, so nothing re-renders for an identical snapshot.
  if (merged.ready === state.ready && merged.journeys === state.journeys) return
  state = merged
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
        // A journey whose content did not change keeps the same object, so the stream
        // only updates the cards that actually changed.
        const prev = new Map(state.journeys.map((j) => [j.journeyId, j] as const))
        const next = snap.docs
          .map((d) => {
            const fresh = journeyFromDoc(d.id, d.data() as Record<string, unknown>)
            const old = prev.get(fresh.journeyId)
            return old && JSON.stringify(old) === JSON.stringify(fresh) ? old : fresh
          })
          .sort((a, b) => a.acceptedAtMs - b.acceptedAtMs)
        const same =
          next.length === state.journeys.length && next.every((j, i) => j === state.journeys[i])
        set(same ? { ready: true } : { journeys: next, ready: true })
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
        set({ ready: true })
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
