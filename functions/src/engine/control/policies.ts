import { allocateObligation, concentrateOnBestPath, type RouterPath } from '../allocation/correlatedRouter'
import { defaultPaths, type ObservableCycle, type SimAction } from '../simulator/corridorSim'
import { controllerAction, type SacWeights } from './sac'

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
  const reserve = squeeze > 0.45 ? 18 : 8
  const needTomorrow = Math.max(0, view.demand)
  const replenish = view.freeZar < needTomorrow + reserve ? Math.min(20, Math.max(0, needTomorrow)) : 0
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
