/**
 * Prefetch auth background images to improve perceived load speed
 * Called when auth is about to open (hover, tap, or modal open)
 *
 * Client-only, idempotent, non-blocking prefetch using native DOM API
 */

const AUTH_IMAGES = [
  '/assets/sign up_first contact091120264.png',
  '/assets/sign_up - phone2.png',
] as const

const SIGNUP_POSTER_PHONE = '/assets/signup-tile-skyline-poster.jpg'
const SIGNUP_POSTER_DESKTOP = '/assets/signup-banknote-1920-poster.jpg'

// Idempotency: check both module scope and sessionStorage
let prefetched = false
const PREFETCH_KEY = 'auth-images-prefetched'

function signupPosterHref(): string {
  if (typeof window === 'undefined') return SIGNUP_POSTER_PHONE
  return window.matchMedia('(min-width: 1200px)').matches
    ? SIGNUP_POSTER_DESKTOP
    : SIGNUP_POSTER_PHONE
}

function preloadPoster(src: string) {
  const existing = document.querySelector(`link[rel="preload"][href="${src}"]`)
  if (existing) return
  const link = document.createElement('link')
  link.rel = 'preload'
  link.as = 'image'
  link.href = src
  link.setAttribute('fetchpriority', 'high')
  document.head.appendChild(link)
}

/**
 * Prefetch auth background images using browser's native prefetch
 * This is lightweight, non-blocking, and idempotent
 *
 * Client-only: guards SSR with typeof document check
 */
export function prefetchAuthImages() {
  // Guard SSR - this is client-only
  if (typeof document === 'undefined') {
    return
  }

  preloadPoster(signupPosterHref())

  // Check module scope
  if (prefetched) return

  // Check sessionStorage (survives page navigation within session)
  if (typeof sessionStorage !== 'undefined' && sessionStorage.getItem(PREFETCH_KEY)) {
    prefetched = true
    return
  }

  // Use browser's native link prefetch for optimal performance
  AUTH_IMAGES.forEach((src) => {
    // Check if link already exists in DOM
    const existingLink = document.querySelector(`link[rel="prefetch"][href*="${src}"]`)
    if (existingLink) return

    const link = document.createElement('link')
    link.rel = 'prefetch'
    link.as = 'image' // Important: tells browser this is an image

    // Use fetchPriority="low" if supported (optional, safe)
    if ('fetchPriority' in link) {
      ;(link as HTMLLinkElement & { fetchPriority?: string }).fetchPriority = 'low'
    }

    link.href = src
    document.head.appendChild(link)
  })

  // Mark as prefetched
  prefetched = true
  if (typeof sessionStorage !== 'undefined') {
    sessionStorage.setItem(PREFETCH_KEY, 'true')
  }
}

/**
 * Reset prefetch state (useful for testing)
 */
export function resetPrefetchState() {
  // Guard SSR
  if (typeof document === 'undefined') {
    return
  }

  prefetched = false
  if (typeof sessionStorage !== 'undefined') {
    sessionStorage.removeItem(PREFETCH_KEY)
  }
  // Remove prefetch links from DOM
  AUTH_IMAGES.forEach((src) => {
    const link = document.querySelector(`link[rel="prefetch"][href*="${src}"]`)
    if (link) {
      link.remove()
    }
  })
}
