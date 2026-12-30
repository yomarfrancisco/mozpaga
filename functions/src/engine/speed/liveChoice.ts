/**
 * Live EFT route choice from learned bank speed.
 * Card routing stays on the current engine. The 18-hour promise comes first.
 */
import { EFT_ROUTES, selectEftRoute, type EftRoute } from '../../treasury/eftRouteCatalog'
import { loadAllRouteEvidence } from '../../belief/evidenceLoad'
import { CLIENT_SUPPLIER_INVOICE_COLLECTION } from '../belief/collections'
import {
  chooseWithinPromise,
  learnRouteSpeeds,
  priorForPath,
  PROMISE_PROBABILITY,
  type RouteSpeedBelief,
} from './learn'
import { DEADLINE_HOURS } from '../simulator/corridorSim'
import * as admin from 'firebase-admin'

export const LIVE_SPEED_VERSION = 'speed-live-1'

export const SPEED_SWITCH = {
  enabled: true,
  mode: 'live' as 'off' | 'shadow' | 'live',
}

export function liveSpeedEnabled(): boolean {
  return SPEED_SWITCH.enabled && SPEED_SWITCH.mode === 'live'
}

async function attachedInvoices(): Promise<Record<string, 'yes' | 'no' | 'unknown'>> {
  const snap = await admin.firestore().collection(CLIENT_SUPPLIER_INVOICE_COLLECTION).get()
  const out: Record<string, 'yes' | 'no' | 'unknown'> = {}
  for (const doc of snap.docs) {
    const data = doc.data() as { onFile?: 'yes' | 'no' | 'unknown'; generatedBySystem?: boolean }
    out[doc.id] = data.generatedBySystem ? 'no' : data.onFile || 'unknown'
  }
  return out
}

export function chooseEftRouteBySpeed(input: {
  clockMs: number
  amountZar: number
  routeKey?: string | null
  learned: RouteSpeedBelief[]
}): { route: EftRoute; belief: RouteSpeedBelief; guessed: boolean; usedSpeed: boolean } {
  const fallback = selectEftRoute(input.clockMs, input.routeKey)
  if (input.routeKey) {
    const belief = priorForPath(fallback.key, input.learned)
    return { route: fallback, belief, guessed: belief.sampleCount === 0, usedSpeed: false }
  }
  const routes = EFT_ROUTES.map((route) => priorForPath(route.key, input.learned))
  const chosen = chooseWithinPromise({
    promiseHours: DEADLINE_HOURS,
    amountZar: input.amountZar,
    routes,
    minProbability: PROMISE_PROBABILITY,
  })
  if (!chosen) {
    const belief = priorForPath(fallback.key, input.learned)
    return { route: fallback, belief, guessed: true, usedSpeed: false }
  }
  const tied = routes.filter(
    (row) =>
      row.meanHours === chosen.meanHours &&
      row.sampleCount === chosen.sampleCount &&
      chooseWithinPromise({
        promiseHours: DEADLINE_HOURS,
        amountZar: input.amountZar,
        routes: [row],
      })
  )
  if (tied.length === routes.length) {
    const belief = priorForPath(fallback.key, input.learned)
    return { route: fallback, belief, guessed: belief.sampleCount === 0, usedSpeed: false }
  }
  const route = EFT_ROUTES.find((row) => row.key === chosen.pathId) || fallback
  return { route, belief: chosen, guessed: chosen.sampleCount === 0, usedSpeed: true }
}

export async function chooseLiveEftRoute(input: {
  clockMs: number
  amountZar: number
  routeKey?: string | null
}): Promise<{ route: EftRoute; belief: RouteSpeedBelief; guessed: boolean; usedSpeed: boolean }> {
  const fallback = selectEftRoute(input.clockMs, input.routeKey)
  const fallbackBelief = priorForPath(fallback.key, [])
  if (!liveSpeedEnabled()) {
    return { route: fallback, belief: fallbackBelief, guessed: true, usedSpeed: false }
  }
  try {
    const evidence = await loadAllRouteEvidence()
    const invoices = await attachedInvoices()
    const learned = learnRouteSpeeds(evidence, new Date().toISOString(), invoices)
    return chooseEftRouteBySpeed({ ...input, learned })
  } catch (error) {
    console.warn('[speed] live EFT choice skipped', error)
    return { route: fallback, belief: fallbackBelief, guessed: true, usedSpeed: false }
  }
}
