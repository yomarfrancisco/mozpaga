'use client'

import { useEffect, useState } from 'react'
import type { DeskMarkMotion } from '@/components/icons/DeskMark'
import {
  isDeskMoneyMoving,
  onDeskMoneyMovingChange,
} from '@/lib/desk/deskMarkMoney'
import {
  selectHasUnseenLiquidityActivity,
  useActivityUnreadStore,
} from '@/store/activityUnread'

type DeskMarkForce = DeskMarkMotion | null

function readForcedMotion(): DeskMarkForce {
  if (typeof window === 'undefined') return null
  const w = window as Window & { __deskMarkMotion?: string }
  const raw = String(w.__deskMarkMotion || '').trim().toLowerCase()
  if (raw === 'idle' || raw === 'waiting' || raw === 'money') return raw
  try {
    const q = new URLSearchParams(window.location.search).get('deskMark')
    if (q === 'idle' || q === 'waiting' || q === 'money') return q
  } catch {
    // ignore
  }
  return null
}

/** Home FAB desk-mark state. Money moving wins over waiting. */
export function useDeskMarkHomeMotion(): DeskMarkMotion {
  const hasUnseen = useActivityUnreadStore(selectHasUnseenLiquidityActivity)
  const [money, setMoney] = useState(false)
  const [forced, setForced] = useState<DeskMarkForce>(null)

  useEffect(() => {
    const syncMoney = () => setMoney(isDeskMoneyMoving())
    syncMoney()
    const unsub = onDeskMoneyMovingChange(syncMoney)

    const syncForced = () => setForced(readForcedMotion())
    syncForced()
    const onHash = () => syncForced()
    window.addEventListener('popstate', onHash)
    // Poll lightly so console `__deskMarkMotion = 'waiting'` updates without reload.
    const timer = window.setInterval(syncForced, 400)

    return () => {
      unsub()
      window.removeEventListener('popstate', onHash)
      window.clearInterval(timer)
    }
  }, [])

  if (forced) return forced
  if (money) return 'money'
  if (hasUnseen) return 'waiting'
  return 'idle'
}
