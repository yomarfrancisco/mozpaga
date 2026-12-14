'use client'

import { USER_PLACEHOLDER_AVATAR } from '@/lib/avatarAssets'
import { useAiFabHighlightStore } from '@/state/aiFabHighlight'
import { useHomeArrivalStore } from '@/store/homeArrival'

/** One celebration per signed-in uid until sign-out. */
let celebratedUid: string | null = null
let celebrateTimer: ReturnType<typeof setTimeout> | null = null

/**
 * Temporary $ FAB avatar takeover after auth is confirmed — fresh sign-in
 * and session restore / page refresh. Same motion as agent takeovers.
 */
export function celebrateSignInFab(opts: {
  uid: string
  avatarUrl?: string | null
  delayMs?: number
  durationMs?: number
}): void {
  if (typeof window === 'undefined') return
  if (!opts.uid || celebratedUid === opts.uid) return
  celebratedUid = opts.uid

  if (celebrateTimer) {
    clearTimeout(celebrateTimer)
    celebrateTimer = null
  }

  const avatar =
    (typeof opts.avatarUrl === 'string' && opts.avatarUrl.trim()) || USER_PLACEHOLDER_AVATAR

  const run = () => {
    useAiFabHighlightStore.getState().triggerAiFabHighlight({
      reason: 'sign-in',
      avatar,
      durationMs: opts.durationMs ?? 3500,
    })
  }

  const arrival = useHomeArrivalStore.getState()
  if (arrival.phase !== 'idle' && arrival.phase !== 'done') {
    let finished = false
    let unsub: () => void = () => {}
    const finish = () => {
      if (finished) return
      finished = true
      unsub()
      if (celebrateTimer) {
        clearTimeout(celebrateTimer)
        celebrateTimer = null
      }
      celebrateTimer = setTimeout(() => {
        celebrateTimer = null
        run()
      }, opts.delayMs ?? 320)
    }
    unsub = useHomeArrivalStore.subscribe((s) => {
      if (s.phase === 'done' || s.phase === 'idle') finish()
    })
    celebrateTimer = setTimeout(finish, 8000)
    return
  }

  celebrateTimer = setTimeout(() => {
    celebrateTimer = null
    run()
  }, opts.delayMs ?? 320)
}

/** Allow the next login for this session to celebrate again. */
export function clearSignInFabCelebration(): void {
  celebratedUid = null
  if (celebrateTimer) {
    clearTimeout(celebrateTimer)
    celebrateTimer = null
  }
}
