'use client'

import { useEffect } from 'react'
import { useHomeArrivalStore } from '@/store/homeArrival'
import {
  bindConnectivityListeners,
  formatLastUpdatedClock,
  useConnectivityStore,
} from '@/store/connectivity'

export default function HomeOfflinePill() {
  const online = useConnectivityStore((s) => s.online)
  const lastUpdatedAt = useConnectivityStore((s) => s.lastUpdatedAt)
  const phase = useHomeArrivalStore((s) => s.phase)

  useEffect(() => bindConnectivityListeners(), [])

  if (online || (phase !== 'done' && phase !== 'idle')) return null

  const clock = lastUpdatedAt ? formatLastUpdatedClock(lastUpdatedAt) : null

  return (
    <div className="home-offline-pill" role="status">
      <span className="home-offline-pill__dot" aria-hidden />
      <span>
        {clock ? `Offline · last updated ${clock}` : 'Offline'}
      </span>
    </div>
  )
}
