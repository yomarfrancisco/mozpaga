/**
 * Phase B — bridge desk ZAR float shortfall ↔ vault USDC capital demand/margin.
 * Pure helpers (testable) + small Firestore readers used by cycle jobs.
 */

export const FALLBACK_USD_ZAR = 18.1

export type DeskBookingLike = {
  wantZar: number
  bookedZar: number
}

/** ZAR the till could not cover for the next open → external capital demand. */
export function deskShortfallZar(bookings: DeskBookingLike[]): number {
  let shortfall = 0
  for (const b of bookings) {
    const want = Math.max(0, Number(b.wantZar) || 0)
    const booked = Math.max(0, Number(b.bookedZar) || 0)
    shortfall += Math.max(0, want - booked)
  }
  return Math.round(shortfall * 100) / 100
}

export function shortfallToDemandUsdc(shortfallZar: number, usdZar: number): number {
  const fx = Number(usdZar) > 0 ? Number(usdZar) : FALLBACK_USD_ZAR
  const zar = Math.max(0, Number(shortfallZar) || 0)
  return Math.round((zar / fx) * 1e6) / 1e6
}

export function demandUsdcFromDeskPlan(
  bookings: DeskBookingLike[],
  usdZar: number
): { shortfallZar: number; demandUsdc: number; usdZar: number } {
  const shortfallZar = deskShortfallZar(bookings)
  const fx = Number(usdZar) > 0 ? Number(usdZar) : FALLBACK_USD_ZAR
  return {
    shortfallZar,
    demandUsdc: shortfallToDemandUsdc(shortfallZar, fx),
    usdZar: fx,
  }
}

/**
 * Recorded realised margin only. A missing figure stays pending — never filled × return %.
 */
export function resolveCycleMarginUsdc(params: {
  marginUsdc?: number | null
}): { marginUsdc: number; source: 'recorded' | 'pending' } {
  const recorded = Number(params.marginUsdc)
  if (Number.isFinite(recorded) && recorded >= 0 && params.marginUsdc != null) {
    return { marginUsdc: Math.round(recorded * 1e6) / 1e6, source: 'recorded' }
  }
  return { marginUsdc: 0, source: 'pending' }
}

/** SAST day key for the cycle that returns at this morning's 09:00 (yesterday). */
export function cycleDayToSettleAt(atMs: number = Date.now()): string {
  const sast = new Date(atMs + 2 * 3600_000)
  const y = sast.getUTCFullYear()
  const m = sast.getUTCMonth()
  const d = sast.getUTCDate()
  const prev = new Date(Date.UTC(y, m, d - 1))
  const yy = prev.getUTCFullYear()
  const mm = String(prev.getUTCMonth() + 1).padStart(2, '0')
  const dd = String(prev.getUTCDate()).padStart(2, '0')
  return `${yy}-${mm}-${dd}`
}
