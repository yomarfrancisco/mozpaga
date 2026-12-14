/** Shared desk snap — signup tile swap and later desk message-to-message. */
export const DESK_SNAP_MS = 400
export const DESK_SNAP_EASE = 'cubic-bezier(0.2, 0, 0, 1)'

/** Signup-code → home: sheet drops down and speeds up as it leaves. */
export const SHEET_DONE_MS = 500
export const SHEET_DONE_EASE = 'cubic-bezier(0.7, 0, 1, 1)'

export const VERIFIED_HOLD_MS = 900
export const SPLASH_MIN_MS = 500
export const SPLASH_STILL_MS = 3000
export const SPLASH_OFFLINE_MS = 10000
export const HOME_ARRIVE_MS = 600
export const HOME_ARRIVE_FAB_DELAY_MS = 90
export const CROSSFADE_MS = 220

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function deskSnapMs(): number {
  if (typeof window === 'undefined') return DESK_SNAP_MS
  return prefersReducedMotion() ? 0 : DESK_SNAP_MS
}

export function verifiedHoldMs(): number {
  return prefersReducedMotion() ? 400 : VERIFIED_HOLD_MS
}

export function sheetDoneMs(): number {
  return prefersReducedMotion() ? CROSSFADE_MS : SHEET_DONE_MS
}

export function splashMinMs(): number {
  return prefersReducedMotion() ? 180 : SPLASH_MIN_MS
}

export function homeArriveMs(): number {
  return prefersReducedMotion() ? CROSSFADE_MS : HOME_ARRIVE_MS
}
