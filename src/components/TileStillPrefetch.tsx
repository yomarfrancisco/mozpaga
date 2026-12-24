'use client'

import { useEffect } from 'react'
import { videoTilePosterHrefs } from '@/lib/desk/videoTileStills'
import { useHomeArrivalStore } from '@/store/homeArrival'

function warmStills() {
  const desktop = window.matchMedia('(min-width: 1200px)').matches
  for (const href of videoTilePosterHrefs(desktop)) {
    const img = new Image()
    img.decoding = 'async'
    img.src = href
  }
}

/** After home has settled, quietly load the stills this width will need next. */
export default function TileStillPrefetch() {
  const phase = useHomeArrivalStore((s) => s.phase)

  useEffect(() => {
    if (phase !== 'done') return
    const idle = window.requestIdleCallback
      ? window.requestIdleCallback(() => warmStills(), { timeout: 1800 })
      : window.setTimeout(() => warmStills(), 600)
    return () => {
      if (window.cancelIdleCallback && typeof idle === 'number') {
        window.cancelIdleCallback(idle)
      } else {
        window.clearTimeout(idle)
      }
    }
  }, [phase])

  return null
}
