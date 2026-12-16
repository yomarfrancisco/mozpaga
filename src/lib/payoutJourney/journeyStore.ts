'use client'

/**
 * One shared listener for the signed-in user's payout journeys + the per-user
 * switch. Components read it via `usePayoutJourneys()`.
 *
 * Only users with `payoutJourneySwitch/{uid}.enabled` render the journey stream; everyone
 * else keeps the current stream.
 */

import { useEffect, useSyncExternalStore } from 'react'
import { collection, doc, limit, onSnapshot, query, where, type Unsubscribe } from 'firebase/firestore'
import { getFirebaseAuth, getFirestoreDb } from '@/lib/firebase'
import { journeyFromDoc, type PayoutJourney } from './journeyTypes'

export type JourneyState = {
  /** The user's payout-journey switch. */
  enabled: boolean
  /** Switch and journeys have both reported at least once. */
  ready: boolean
  journeys: PayoutJourney[]
}

const EMPTY: JourneyState = { enabled: false, ready: false, journeys: [] }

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
  let unsubUser: Unsubscribe | null = null
  let unsubJourneys: Unsubscribe | null = null
  let flagSeen = false
  let journeysSeen = false
  const settle = () => {
    if (flagSeen && journeysSeen) set({ ready: true })
  }

  const listen = (uid: string) => {
    unsubUser?.()
    unsubJourneys?.()
    flagSeen = false
    journeysSeen = false
    unsubUser = onSnapshot(
      doc(getFirestoreDb(), 'payoutJourneySwitch', uid),
      (snap) => {
        flagSeen = true
        set({ enabled: snap.data()?.enabled === true })
        settle()
      },
      () => {
        flagSeen = true
        set({ enabled: false })
        settle()
      }
    )
    unsubJourneys = onSnapshot(
      query(collection(getFirestoreDb(), 'payoutJourneys'), where('userId', '==', uid), limit(50)),
      (snap) => {
        journeysSeen = true
        set({
          journeys: snap.docs
            .map((d) => journeyFromDoc(d.id, d.data() as Record<string, unknown>))
            .sort((a, b) => a.acceptedAtMs - b.acceptedAtMs),
        })
        settle()
      },
      () => {
        journeysSeen = true
        set({ journeys: [] })
        settle()
      }
    )
  }

  if (auth.currentUser?.uid) listen(auth.currentUser.uid)
  const authUnsub = auth.onAuthStateChanged((user) => {
    if (!user) {
      unsubUser?.()
      unsubJourneys?.()
      unsubUser = null
      unsubJourneys = null
      state = EMPTY
      listeners.forEach((fn) => fn())
      return
    }
    listen(user.uid)
  })
  return () => {
    authUnsub()
    unsubUser?.()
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
