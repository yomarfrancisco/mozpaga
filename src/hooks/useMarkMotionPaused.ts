'use client'

import { useEffect, useState, type RefObject } from 'react'
import { useNotificationsStore } from '@/state/notifications'

function popupIsOpen(): boolean {
  if (typeof document === 'undefined') return false
  if (document.documentElement.dataset.homeMenu === 'open') return true
  return Boolean(document.querySelector('[aria-modal="true"]'))
}

/** Pause home-switch motion when a pop-up is open, the tab is hidden, or the mark is off screen. */
export function useMarkMotionPaused(ref: RefObject<Element | null>): boolean {
  const notificationsOpen = useNotificationsStore((s) => s.isNotificationsOpen)
  const [paused, setPaused] = useState(false)

  useEffect(() => {
    const node = ref.current
    let visible = true
    let pageVisible = document.visibilityState !== 'hidden'
    let popup = popupIsOpen() || notificationsOpen

    const sync = () => {
      setPaused(!visible || !pageVisible || popup)
    }

    const onVisibility = () => {
      pageVisible = document.visibilityState !== 'hidden'
      sync()
    }
    document.addEventListener('visibilitychange', onVisibility)

    const mo = new MutationObserver(() => {
      popup = popupIsOpen() || notificationsOpen
      sync()
    })
    mo.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-home-menu'],
    })
    mo.observe(document.body, {
      attributes: true,
      subtree: true,
      childList: true,
      attributeFilter: ['aria-modal'],
    })

    let obs: IntersectionObserver | null = null
    if (node && typeof IntersectionObserver !== 'undefined') {
      obs = new IntersectionObserver(
        (entries) => {
          visible = entries.some((e) => e.isIntersecting)
          sync()
        },
        { root: null, threshold: 0.05 }
      )
      obs.observe(node)
    }

    sync()
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      mo.disconnect()
      obs?.disconnect()
    }
  }, [notificationsOpen, ref])

  return paused
}
