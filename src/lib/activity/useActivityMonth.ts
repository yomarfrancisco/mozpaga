'use client'

import { useEffect, useMemo, useState } from 'react'
import { collection, onSnapshot, type Unsubscribe } from 'firebase/firestore'
import { onAuthStateChanged } from 'firebase/auth'
import { getFirebaseAuth, getFirestoreDb } from '@/lib/firebase'
import {
  activityEventToItem,
  type ActivityEventDoc,
} from '@/lib/activity/activityEvents'
import type { ActivityItem } from '@/store/activity'
import { useVaultStore } from '@/store/vault'
import { useFxRates } from '@/lib/exchangeRates/useFxRates'
import { usePhantomSaLocale } from '@/lib/vault/phantomSaLocale'
import { sellMznPerUsd, usdToZar } from '@/lib/mznZar'
import { sastParts } from '@/lib/routing/routingTime'
import {
  buildMonthBucket,
  classifyActivityRole,
  isPaidPayoutItem,
  type ActivityRole,
  type MonthBucket,
  type VaultRewardEvent,
} from '@/lib/activity/activityMonth'

function asVaultEvent(data: Record<string, unknown>): VaultRewardEvent | null {
  const kind = String(data.kind || '')
  const amountUsdc = Number(data.amountUsdc) || 0
  const atMs = Number(data.atMs) || 0
  if (!kind || !(atMs > 0)) return null
  return {
    kind,
    amountUsdc,
    atMs,
    cycleDay: typeof data.cycleDay === 'string' ? data.cycleDay : undefined,
  }
}

export function useActivityMonth(year: number, month: number): {
  ready: boolean
  role: ActivityRole
  bucket: MonthBucket
  items: ActivityItem[]
  paymentCurrency: 'ZAR' | 'MZN'
  earnCurrency: 'ZAR' | 'MZN'
  today: { year: number; month: number; day: number }
} {
  const [items, setItems] = useState<ActivityItem[]>([])
  const [vaultEvents, setVaultEvents] = useState<VaultRewardEvent[]>([])
  const [eventsReady, setEventsReady] = useState(false)
  const [vaultReady, setVaultReady] = useState(false)
  const position = useVaultStore((s) => s.position)
  const vaultHydrated = useVaultStore((s) => s.hydrated)
  const southAfrican = usePhantomSaLocale()
  const { rates } = useFxRates(['USD', 'MZN'])

  useEffect(() => {
    const auth = getFirebaseAuth()
    let eventsUnsub: Unsubscribe | null = null
    let vaultUnsub: Unsubscribe | null = null

    const stop = () => {
      eventsUnsub?.()
      vaultUnsub?.()
      eventsUnsub = null
      vaultUnsub = null
    }

    const listen = (uid: string | null) => {
      stop()
      if (!uid) {
        setItems([])
        setVaultEvents([])
        setEventsReady(true)
        setVaultReady(true)
        return
      }
      setEventsReady(false)
      setVaultReady(false)
      eventsUnsub = onSnapshot(
        collection(getFirestoreDb(), 'users', uid, 'activityEvents'),
        (snap) => {
          const next = snap.docs.map((docSnap) =>
            activityEventToItem(docSnap.id, docSnap.data() as ActivityEventDoc)
          )
          setItems(next)
          setEventsReady(true)
        },
        () => {
          setItems([])
          setEventsReady(true)
        }
      )
      vaultUnsub = onSnapshot(
        collection(getFirestoreDb(), 'users', uid, 'vaultEvents'),
        (snap) => {
          const next = snap.docs
            .map((docSnap) => asVaultEvent(docSnap.data() as Record<string, unknown>))
            .filter((row): row is VaultRewardEvent => row != null)
          setVaultEvents(next)
          setVaultReady(true)
        },
        () => {
          setVaultEvents([])
          setVaultReady(true)
        }
      )
    }

    listen(auth.currentUser?.uid ?? null)
    const unsubAuth = onAuthStateChanged(auth, (user) => listen(user?.uid ?? null))
    return () => {
      unsubAuth()
      stop()
    }
  }, [])

  const sellMzn = typeof rates?.rates?.MZN === 'number' ? rates.rates.MZN : 0
  const usdPerZar = typeof rates?.rates?.USD === 'number' ? rates.rates.USD : 0
  const mtPerUsd = sellMznPerUsd(sellMzn, usdPerZar)

  const earnCurrency: 'ZAR' | 'MZN' = southAfrican ? 'ZAR' : 'MZN'
  const paymentCurrency: 'ZAR' | 'MZN' = 'ZAR'

  const earnToLocal = (usd: number) => {
    if (!(usd > 0)) return 0
    if (earnCurrency === 'ZAR') return usdToZar(usd, usdPerZar)
    return mtPerUsd > 0 ? usd * mtPerUsd : 0
  }
  const suppliedToLocal = (usd: number) => earnToLocal(usd)

  const todayParts = sastParts(Date.now())
  const today = { year: todayParts.year, month: todayParts.month, day: todayParts.day }
  const isCurrentMonth = year === today.year && month === today.month

  const rewards = useMemo(
    () => vaultEvents.filter((event) => event.kind === 'reward'),
    [vaultEvents]
  )
  const supplies = useMemo(
    () => vaultEvents.filter((event) => event.kind === 'deposit_confirmed'),
    [vaultEvents]
  )

  const bucket = useMemo(
    () =>
      buildMonthBucket({
        year,
        month,
        items,
        rewards,
        supplies,
        earnToLocal,
        suppliedToLocal,
        currentSuppliedLocal: suppliedToLocal(Number(position.suppliedUsdc) || 0),
        isCurrentMonth,
        todayDay: today.day,
        todayEarnLocal: earnToLocal(Number(position.earnedUsdToday) || 0),
      }),
    // earnToLocal closes over live FX; include the quotes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [year, month, items, rewards, supplies, sellMzn, usdPerZar, position.suppliedUsdc, position.earnedUsdToday, isCurrentMonth, earnCurrency, today.day]
  )

  const hasPayments = items.some(isPaidPayoutItem)
  const hasEarnings =
    rewards.some((event) => event.amountUsdc > 0) ||
    (Number(position.suppliedUsdc) || 0) > 0.005 ||
    (Number(position.earnedUsdToday) || 0) > 0.005

  const role = classifyActivityRole({ hasPayments, hasEarnings, southAfrican })

  return {
    ready: eventsReady && vaultReady && vaultHydrated,
    role,
    bucket,
    items,
    paymentCurrency,
    earnCurrency,
    today,
  }
}
