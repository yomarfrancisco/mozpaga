'use client'

import { useEffect, useState } from 'react'

/** Desktop-native layout starts here. Below this the phone layout stays unchanged. */
export const DESKTOP_LAYOUT_MQ = '(min-width: 1200px)'

export function useDesktopLayout(): boolean {
  const [desktop, setDesktop] = useState(false)

  useEffect(() => {
    const mq = window.matchMedia(DESKTOP_LAYOUT_MQ)
    const sync = () => setDesktop(mq.matches)
    sync()
    mq.addEventListener('change', sync)
    return () => mq.removeEventListener('change', sync)
  }, [])

  return desktop
}
