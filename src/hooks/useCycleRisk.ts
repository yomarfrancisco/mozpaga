'use client'

import { useEffect, useMemo, useState } from 'react'
import { getFunctions, httpsCallable } from 'firebase/functions'
import { getFirebaseApp } from '@/lib/firebase'
import {
  buildCycleRiskModel,
  type CycleRiskModel,
  type RawCycleHint,
} from '@/lib/vault/cycleRisk'
import type { CycleRiskIndicators } from '@/lib/vault/cycleRiskIndicators'

export function mapCapitalMetricsToCycleHints(raw: unknown): RawCycleHint[] {
  const obj = (raw || {}) as {
    recentCycles?: RawCycleHint[]
    opportunity?: RawCycleHint
    rateSnapshots?: RawCycleHint[]
  }
  const out: RawCycleHint[] = []
  for (const c of obj.recentCycles || []) out.push(c)
  for (const s of obj.rateSnapshots || []) out.push(s)
  if (obj.opportunity) out.push(obj.opportunity)
  return out
}

export type UseCycleRiskOptions = {
  delayed?: boolean
  hoursLate?: number | null
  /** When provided, internal metrics fetch is skipped. */
  cycleHints?: RawCycleHint[]
  indicators?: CycleRiskIndicators
  /** When false, never fetch metrics inside the hook. Default true. */
  fetchEnabled?: boolean
}

/**
 * Desk cycle + delivery-risk model. Rebuilds when `nowMs` or hints change;
 * metrics fetch once on mount unless disabled or hints are supplied.
 */
export function useCycleRisk(nowMs: number, opts?: UseCycleRiskOptions): CycleRiskModel {
  const [internalHints, setInternalHints] = useState<RawCycleHint[]>([])
  const [internalIndicators, setInternalIndicators] = useState<CycleRiskIndicators | undefined>()
  const delayed = Boolean(opts?.delayed)
  const hoursLate = opts?.hoursLate ?? null
  const externalHints = opts?.cycleHints
  const fetchEnabled = opts?.fetchEnabled !== false && externalHints === undefined

  useEffect(() => {
    if (!fetchEnabled) return
    let cancelled = false
    ;(async () => {
      try {
        const fn = httpsCallable(
          getFunctions(getFirebaseApp(), 'us-central1'),
          'vault_capitalMetrics'
        )
        const res = await fn({})
        if (cancelled) return
        setInternalHints(mapCapitalMetricsToCycleHints(res.data))
        const indicators = (res.data as { indicators?: CycleRiskIndicators } | undefined)?.indicators
        if (indicators) setInternalIndicators(indicators)
      } catch {
        // Placeholders cover missing metrics.
      }
    })()
    return () => {
      cancelled = true
    }
  }, [fetchEnabled])

  const hints = externalHints ?? internalHints
  const indicators = opts?.indicators ?? internalIndicators

  return useMemo(
    () =>
      buildCycleRiskModel({
        nowMs,
        cycleHints: hints,
        delayed,
        hoursLate,
        indicators,
      }),
    [nowMs, hints, delayed, hoursLate, indicators]
  )
}
