/**
 * Shadow comparison of residual EFT speed policies.
 * Live residual choice stays on the shipped chooser until a later approval.
 */
import { EFT_ROUTES, selectEftRoute } from '../../treasury/eftRouteCatalog'
import {
  chooseWithinPromise,
  onTimeProbability,
  priorForPath,
  PROMISE_PROBABILITY,
  WIDE_SPEED_PRIOR,
  type RouteSpeedBelief,
} from './learn'
import { DEADLINE_HOURS } from '../simulator/corridorSim'
import type { HierarchicalSpeedBelief } from './hierarchicalSpeed'

export type SpeedPolicyName = 'current' | 'sampleFloor' | 'uncertaintyAware'

export type PolicyChoice = {
  policy: SpeedPolicyName
  pathId: string
  usedSpeed: boolean
  hoursLeft: number
}

const SAMPLE_FLOOR = 3

function conservativeHours(route: RouteSpeedBelief): number {
  return route.meanHours + route.sdHours
}

function eligible(route: RouteSpeedBelief, hoursLeft: number, amountZar: number): boolean {
  return (
    onTimeProbability(route, hoursLeft) >= PROMISE_PROBABILITY &&
    route.meanCapacityZar + route.sdCapacityZar >= amountZar
  )
}

export function chooseByCurrentPolicy(input: {
  clockMs: number
  amountZar: number
  learned: RouteSpeedBelief[]
  hoursLeft?: number
}): PolicyChoice {
  const hoursLeft = input.hoursLeft ?? DEADLINE_HOURS
  const fallback = selectEftRoute(input.clockMs)
  const routes = EFT_ROUTES.map((route) => priorForPath(route.key, input.learned))
  const chosen = chooseWithinPromise({
    promiseHours: hoursLeft,
    amountZar: input.amountZar,
    routes,
    minProbability: PROMISE_PROBABILITY,
  })
  if (!chosen) return { policy: 'current', pathId: fallback.key, usedSpeed: false, hoursLeft }
  const tied = routes.filter((row) => row.meanHours === chosen.meanHours && row.sampleCount === chosen.sampleCount)
  if (tied.length === routes.length) {
    return { policy: 'current', pathId: fallback.key, usedSpeed: false, hoursLeft }
  }
  return { policy: 'current', pathId: chosen.pathId, usedSpeed: true, hoursLeft }
}

export function chooseBySampleFloor(input: {
  clockMs: number
  amountZar: number
  learned: RouteSpeedBelief[]
  hoursLeft?: number
}): PolicyChoice {
  const hoursLeft = input.hoursLeft ?? DEADLINE_HOURS
  const fallback = selectEftRoute(input.clockMs)
  const routes = EFT_ROUTES.map((route) => priorForPath(route.key, input.learned))
  const thin = routes.filter((row) => row.sampleCount < SAMPLE_FLOOR)
  if (thin.length) {
    const least = Math.min(...thin.map((row) => row.sampleCount))
    const candidates = thin.filter((row) => row.sampleCount === least)
    const weekday = candidates.find((row) => row.pathId === fallback.key)
    return {
      policy: 'sampleFloor',
      pathId: (weekday || candidates[0]!).pathId,
      usedSpeed: false,
      hoursLeft,
    }
  }
  const current = chooseByCurrentPolicy({ ...input, hoursLeft })
  return { ...current, policy: 'sampleFloor' }
}

export function chooseByUncertaintyAware(input: {
  clockMs: number
  amountZar: number
  learned: Array<RouteSpeedBelief | HierarchicalSpeedBelief>
  hoursLeft?: number
}): PolicyChoice {
  const hoursLeft = input.hoursLeft ?? DEADLINE_HOURS
  const fallback = selectEftRoute(input.clockMs)
  const routes = EFT_ROUTES.map((route) => priorForPath(route.key, input.learned))
  const safe = routes.filter(
    (row) => conservativeHours(row) <= hoursLeft && eligible(row, hoursLeft, input.amountZar)
  )
  if (!safe.length) {
    return { policy: 'uncertaintyAware', pathId: fallback.key, usedSpeed: false, hoursLeft }
  }
  const thinSafe = safe.filter((row) => row.sampleCount < SAMPLE_FLOOR)
  const slack = hoursLeft >= 12
  if (slack && thinSafe.length) {
    const pick = [...thinSafe].sort((a, b) => a.sampleCount - b.sampleCount || b.sdHours - a.sdHours)[0]!
    return { policy: 'uncertaintyAware', pathId: pick.pathId, usedSpeed: false, hoursLeft }
  }
  const pick = [...safe].sort((a, b) => a.meanHours - b.meanHours || b.sampleCount - a.sampleCount)[0]!
  return { policy: 'uncertaintyAware', pathId: pick.pathId, usedSpeed: pick.sampleCount > 0, hoursLeft }
}

export function compareSpeedPolicies(input: {
  clockMs: number
  amountZar: number
  learned: RouteSpeedBelief[]
  hierarchical?: HierarchicalSpeedBelief[]
  hoursLeft?: number
}): Record<SpeedPolicyName, PolicyChoice> {
  return {
    current: chooseByCurrentPolicy(input),
    sampleFloor: chooseBySampleFloor(input),
    uncertaintyAware: chooseByUncertaintyAware({
      ...input,
      learned: input.hierarchical?.length ? input.hierarchical : input.learned,
    }),
  }
}

export function unseenBelief(pathId: string): RouteSpeedBelief {
  return { pathId, ...WIDE_SPEED_PRIOR }
}
