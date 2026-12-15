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

/** Home FAB desk-mark state. Money moving wins over waiting. */
export function useDeskMarkHomeMotion(): DeskMarkMotion {
  const hasUnseen = useActivityUnreadStore(selectHasUnseenLiquidityActivity)
  const [money, setMoney] = useState(false)

  useEffect(() => {
    const sync = () => setMoney(isDeskMoneyMoving())
    sync()
    return onDeskMoneyMovingChange(sync)
  }, [])

  if (money) return 'money'
  if (hasUnseen) return 'waiting'
  return 'idle'
}
