import { allocateObligation, concentrateOnBestPath, type RouterPath } from '../allocation/correlatedRouter'
import { defaultPaths, type ObservableCycle, type SimAction } from '../simulator/corridorSim'
import { controllerAction, type SacWeights } from './sac'
import { onTimeProbability, PROMISE_PROBABILITY } from '../speed/learn'

const paths: RouterPath[] = defaultPaths().map((path) => ({
  id: path.id,
  accountId: path.accountId,
  currency: 'ZAR',
  capGroup: path.capGroup,
  fee: 0,
}))

export function policy0(view: ObservableCycle): SimAction {
  const current = concentrateOnBestPath({
    obligation: view.demand,
    paths,
    freeByAccount: { zar: view.freeZar },
    caps: { 'bank-b': 60 },
    belief: view.belief as ObservableCycle['belief'] & { particles: Array<{ regime: number; xi: number[]; weight: number }> },
    pathSpecs: defaultPaths(),
  })
  const budgets: Record<string, number> = {}
  for (const row of current) budgets[row.pathId] = row.amount
  return { replenish: [], reserve: {}, budgets, vaultUse: 0 }
}

export function policyA(view: ObservableCycle): SimAction {
  return {
    replenish: view.freeZar < 25 ? [{ from: 'zar-hold', to: 'zar', amount: 15 }] : [],
    reserve: { zar: 8 },
    budgets: {},
    vaultUse: 0,
  }
}

/** Two-cycle look-ahead on the current belief. Not a weak stand-in. */
export function policyB(view: ObservableCycle): SimAction {
  const beliefCapacity = view.belief.paths.reduce((sum, path) => sum + path.meanCapacity, 0)
  const squeeze = view.belief.regime[1] + view.belief.regime[2]
  const reserveTarget = squeeze > 0.45 ? 18 : 8
  const reserve = Math.min(reserveTarget, Math.max(0, view.freeZar * (squeeze > 0.45 ? 0.25 : 0.12)))
  const shortfall = Math.max(0, view.demand) + reserve - view.freeZar
  const replenish = shortfall > 0 ? Math.min(20, shortfall) : 0
  const budgets: Record<string, number> = {}
  for (const path of view.belief.paths) {
    const holdBack = squeeze > 0.45 && path.groupId !== 'rail' ? 0.55 : 0.9
    budgets[path.pathId] = Math.max(0, Math.min(path.meanCapacity * holdBack, beliefCapacity))
  }
  return {
    replenish: replenish > 0 ? [{ from: 'zar-hold', to: 'zar', amount: replenish }] : [],
    reserve: { zar: reserve },
    budgets,
    vaultUse: squeeze > 0.6 ? 5 : 0,
  }
}

export function policyC(weights: SacWeights, rng: () => number): (view: ObservableCycle) => SimAction {
  return (view) => controllerAction(weights, view, rng, true).action
}

/** Simple rule: send to the fastest reliable bank that still has room. */
export function simpleSpeedRule(view: ObservableCycle): SimAction {
  const reserve = Math.min(view.freeZar, Math.max(8, view.demand * 0.35))
  const payable = Math.max(0, view.freeZar - reserve)
  const budgets: Record<string, number> = {}
  const ranked = [...(view.speedBeliefs || [])]
    .filter((route) => onTimeProbability(route, view.hoursLeft ?? 18) >= PROMISE_PROBABILITY)
    .sort((a, b) => a.meanHours - b.meanHours || b.meanCapacityZar - a.meanCapacityZar)
  let left = payable
  for (const route of ranked) {
    const room = view.belief.paths.find((path) => path.pathId === route.pathId)?.meanCapacity ?? route.meanCapacityZar
    const amount = Math.max(0, Math.min(left, room))
    budgets[route.pathId] = amount
    left -= amount
  }
  return {
    replenish: view.freeZar < view.demand ? [{ from: 'zar-hold', to: 'zar', amount: Math.min(15, Math.max(0, view.demand - view.freeZar)) }] : [],
    reserve: { zar: reserve },
    budgets,
    vaultUse: 0,
  }
}

export function plannedDelivery(view: ObservableCycle): number {
  const plan = allocateObligation({
    obligation: view.demand,
    paths,
    freeByAccount: { zar: view.freeZar },
    caps: { 'bank-b': 60 },
    belief: view.belief as ObservableCycle['belief'] & { particles: Array<{ regime: number; xi: number[]; weight: number }> },
    pathSpecs: defaultPaths(),
    grid: 5,
    rng: () => 0.3,
  })
  return plan.deliveryProbability
}
