'use client'

import { useLayoutEffect, useState } from 'react'

const DESKTOP_MQ = '(min-width: 1200px)'

/**
 * Null until the first layout pass, then the width that should own the tile clip.
 * Poster choice stays in CSS and picture, so the still never swaps after paint.
 */
export function useVideoTileDesktop(): boolean | null {
  const [desktop, setDesktop] = useState<boolean | null>(null)

  useLayoutEffect(() => {
    const mq = window.matchMedia(DESKTOP_MQ)
    const sync = () => setDesktop(mq.matches)
    sync()
    mq.addEventListener('change', sync)
    return () => mq.removeEventListener('change', sync)
  }, [])

  return desktop
}
