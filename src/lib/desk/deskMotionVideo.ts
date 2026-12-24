/** Temporary kill-switch: `?deskVideo=off`, localStorage deskVideo=off, or window.__setDeskVideo(false). */
export const DESK_VIDEO_FLAG_KEY = 'deskVideo'

declare global {
  interface Window {
    __setDeskVideo?: (on: boolean) => void
    __deskVideoOff?: boolean
  }
}

let forcedOff: boolean | null = null
const listeners = new Set<() => void>()

function readQueryOff(): boolean {
  if (typeof window === 'undefined') return false
  try {
    const q = new URLSearchParams(window.location.search)
    const novideo = (q.get('novideo') || '').toLowerCase()
    if (novideo === '1' || novideo === 'true') return true
    const raw = (q.get(DESK_VIDEO_FLAG_KEY) || '').toLowerCase()
    return raw === 'off' || raw === '0'
  } catch {
    return false
  }
}

function readStorageOff(): boolean {
  if (typeof window === 'undefined') return false
  try {
    const raw = window.localStorage.getItem(DESK_VIDEO_FLAG_KEY)
    return raw === 'off' || raw === '0'
  } catch {
    return false
  }
}

export function deskVideosDisabled(): boolean {
  if (forcedOff === true) return true
  if (forcedOff === false) return false
  if (typeof window !== 'undefined' && window.__deskVideoOff === true) return true
  return readQueryOff() || readStorageOff()
}

export function setDeskVideosEnabled(on: boolean): void {
  forcedOff = !on
  if (typeof window !== 'undefined') {
    window.__deskVideoOff = !on
    try {
      window.localStorage.setItem(DESK_VIDEO_FLAG_KEY, on ? 'on' : 'off')
    } catch {
      /* ignore */
    }
  }
  listeners.forEach((fn) => fn())
}

export function subscribeDeskVideoFlag(fn: () => void): () => void {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

export function bindDeskVideoFlag(): () => void {
  if (typeof window === 'undefined') return () => {}
  window.__setDeskVideo = (on: boolean) => setDeskVideosEnabled(on)
  // Keep the hook after clips unmount so testers can turn video back on.
  return () => {}
}

export function canPlayDeskMotionVideo(online: boolean): boolean {
  if (typeof window === 'undefined') return false
  if (deskVideosDisabled()) return false
  if (!online) return false
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false
  const nav = navigator as Navigator & {
    connection?: { saveData?: boolean; effectiveType?: string }
  }
  if (nav.connection?.saveData) return false
  const et = nav.connection?.effectiveType
  if (et === 'slow-2g' || et === '2g' || et === '3g') return false
  return true
}
