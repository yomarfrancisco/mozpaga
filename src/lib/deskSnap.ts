/** Shared desk snap — signup tile swap and later desk message-to-message. */
export const DESK_SNAP_MS = 400
export const DESK_SNAP_EASE = 'cubic-bezier(0.2, 0, 0, 1)'

export function deskSnapMs(): number {
  if (typeof window === 'undefined') return DESK_SNAP_MS
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ? 0
    : DESK_SNAP_MS
}
