/**
 * Board 70.26 — last-known Phantom desk numbers for instant return visits.
 */

import type { VaultPosition } from '@/store/vault'

const KEY = 'paga.lastKnownPhantom.v1'

export type LastKnownPhantomSnapshot = {
  uid: string
  updatedAt: number
  position: Pick<
    VaultPosition,
    | 'suppliedUsdc'
    | 'usedUsdc'
    | 'withdrawableNowUsd'
    | 'committedUsdc'
    | 'expectedEarnedUsd'
    | 'earnedUsdToday'
    | 'lockedRatePct'
    | 'notePhase'
  >
  /** Display strings frozen at write time (locale-aware). */
  display: {
    vaultMajorLabel: string
    subLine: string
    rewardsMajorLabel: string | null
    showRewards: boolean
    messageHeadline: string
    messageSubKind: 'min' | 'corridor'
    dailyReturnPct: number
    usdcSharePct: number
    bankSharePct: number
    riskLevelLabel: string
    onTimeLabel: string
    delayed: boolean
  }
}

export function readLastKnownPhantom(uid: string): LastKnownPhantomSnapshot | null {
  if (typeof window === 'undefined' || !uid) return null
  try {
    const raw = window.localStorage.getItem(KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as LastKnownPhantomSnapshot
    if (!parsed || parsed.uid !== uid || !parsed.display || !parsed.position) return null
    return parsed
  } catch {
    return null
  }
}

export function writeLastKnownPhantom(next: LastKnownPhantomSnapshot): void {
  if (typeof window === 'undefined' || !next.uid) return
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    /* private mode / quota */
  }
}

export function formatPhantomUpdatedClock(ms: number): string {
  const d = new Date(ms)
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return `${hh}:${mm}`
}
