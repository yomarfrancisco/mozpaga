/**
 * Compressed belief state for the liquidity controller.
 * Paper eq. (9): φ(b_t), balances, liabilities, limits, and a demand forecast.
 */

import type { CapacityBelief, PathBelief } from '../belief/capacityBelief'
import type { ObservableCycle } from '../simulator/corridorSim'
import { freeFloat } from './ledgers'

export const CONTROLLER_PATH_IDS = ['bank-a', 'bank-b', 'rail'] as const

export type CompressedPath = {
  pathId: string
  meanLogCapacity: number
  sdLogCapacity: number
  epsilon: number
  theta: [number, number, number]
}

export type CompressedState = {
  regime: [number, number, number]
  paths: CompressedPath[]
  balances: { liquidZar: number; holdZar: number; usdc: number }
  obligations: { due: number; hoursToDeadline: number }
  limits: { restrictedZar: number; freeZar: number }
  demandForecast: number
}

function controllerPaths(belief: CapacityBelief): Array<PathBelief | undefined> {
  const named = CONTROLLER_PATH_IDS.map((id) => belief.paths.find((path) => path.pathId === id))
  if (named.every(Boolean)) return named
  return [belief.paths[0], belief.paths[1], belief.paths[2]]
}

function liquidAmount(view: ObservableCycle, accountId: string, currency: 'ZAR' | 'USDC'): number {
  return view.books.assets
    .filter((asset) => asset.accountId === accountId && asset.currency === currency && asset.stage === 'liquid')
    .reduce((sum, asset) => sum + asset.amount, 0)
}

function hoursToDeadline(view: ObservableCycle): number {
  const due = view.books.obligations
    .map((row) => row.dueAtMs)
    .filter((value) => Number.isFinite(value))
  if (!due.length) return 0
  const origin = Date.parse(`${view.date}T00:00:00.000Z`)
  if (!Number.isFinite(origin)) return 0
  return Math.max(0, (Math.min(...due) - origin) / 3_600_000)
}

export function compressedCycleState(view: ObservableCycle): CompressedState {
  const paths = controllerPaths(view.belief).map((path, index) => ({
    pathId: path?.pathId || CONTROLLER_PATH_IDS[index],
    meanLogCapacity: path?.meanLogCapacity || 0,
    sdLogCapacity: path?.sdLogCapacity || 0,
    epsilon: path?.epsilon || 0,
    theta: path?.theta || [0, 0, 0],
  }))
  const zar = freeFloat(view.books).filter((row) => row.currency === 'ZAR')
  return {
    regime: view.belief.regime,
    paths,
    balances: {
      liquidZar: zar.reduce((sum, row) => sum + row.liquid, 0),
      holdZar: liquidAmount(view, 'zar-hold', 'ZAR'),
      usdc: view.books.assets
        .filter((asset) => asset.currency === 'USDC' && asset.stage === 'liquid')
        .reduce((sum, asset) => sum + asset.amount, 0),
    },
    obligations: {
      due: view.obligationsDue,
      hoursToDeadline: hoursToDeadline(view),
    },
    limits: {
      restrictedZar: zar.reduce((sum, row) => sum + row.restricted, 0),
      freeZar: view.freeZar,
    },
    demandForecast: view.demand,
  }
}
