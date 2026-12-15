/**
 * Live session signal: payment-in-progress for the home desk mark.
 * Depth tracks mounted Paying visuals; celebration also counts as money moving.
 */

import {
  isPayoutCelebrationActive,
  onPayoutCelebrationChange,
} from '@/lib/notifications/payoutCelebration'

type Listener = () => void

const listeners = new Set<Listener>()
let depth = 0

function notify(): void {
  Array.from(listeners).forEach((fn) => {
    try {
      fn()
    } catch {
      // ignore
    }
  })
}

export function pushDeskMoneyMoving(): void {
  depth += 1
  notify()
}

export function popDeskMoneyMoving(): void {
  depth = Math.max(0, depth - 1)
  notify()
}

export function isDeskMoneyMoving(): boolean {
  return depth > 0 || isPayoutCelebrationActive()
}

export function onDeskMoneyMovingChange(listener: Listener): () => void {
  listeners.add(listener)
  const unsubCelebration = onPayoutCelebrationChange(() => listener())
  return () => {
    listeners.delete(listener)
    unsubCelebration()
  }
}
