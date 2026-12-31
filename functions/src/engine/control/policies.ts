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

/** Historical Policy 0: concentrate on the path with the strongest current belief. */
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

/** Manual sequential fill: bank-a, then bank-b, then rail, with no reserve or replenishment. */
export function policySequential(view: ObservableCycle): SimAction {
  return policySequentialOrder(['bank-a', 'bank-b', 'rail'])(view)
}

export function policySequentialOrder(order: string[]): (view: ObservableCycle) => SimAction {
  return (view) => {
    const budgets: Record<string, number> = {}
    const deployable = Math.max(0, Math.min(view.demand, view.freeZar))
    for (const pathId of order) {
      budgets[pathId] = deployable
    }
    return { replenish: [], reserve: {}, budgets, vaultUse: 0 }
  }
}

/** Sequential fill ordered by current believed capacity, then path id. */
export function policyAdaptiveSequential(view: ObservableCycle): SimAction {
  const order = [...view.belief.paths]
    .sort((a, b) => b.meanCapacity - a.meanCapacity || a.pathId.localeCompare(b.pathId))
    .map((path) => path.pathId)
  return splitByCapacity(view, order, (pathId) => view.belief.paths.find((path) => path.pathId === pathId)?.meanCapacity || 0)
}

/** Bayesian router with unrestricted deployment: no reserve and no replenishment. */
export function policyBayesianUnrestricted(view: ObservableCycle): SimAction {
  return { replenish: [], reserve: {}, budgets: {}, vaultUse: 0 }
}

function rankSpeedAware(view: ObservableCycle): string[] {
  const hoursLeft = view.hoursLeft ?? 18
  return [...view.belief.paths]
    .map((path) => {
      const speed = view.speedBeliefs?.find((row) => row.pathId === path.pathId)
      const meanHours = speed?.meanHours ?? 12
      const onTime = speed ? onTimeProbability(speed, hoursLeft) : 0.5
      return { pathId: path.pathId, capacity: path.meanCapacity, meanHours, onTime }
    })
    .sort(
      (a, b) =>
        Number(b.onTime >= 0.8) - Number(a.onTime >= 0.8) ||
        a.meanHours - b.meanHours ||
        b.capacity - a.capacity ||
        a.pathId.localeCompare(b.pathId)
    )
    .map((row) => row.pathId)
}

function splitByCapacity(view: ObservableCycle, order: string[], capacityOf: (pathId: string) => number): SimAction {
  const budgets: Record<string, number> = {}
  const deployable = Math.max(0, Math.min(view.demand, view.freeZar))
  for (const pathId of order) {
    budgets[pathId] = Math.max(0, Math.min(deployable, capacityOf(pathId)))
  }
  return { replenish: [], reserve: {}, budgets, vaultUse: 0 }
}

/** Speed-aware sequential split using capacity belief, speed belief, deadline and free capital. */
export function policySpeedAwareAdaptive(view: ObservableCycle): SimAction {
  const order = rankSpeedAware(view)
  return splitByCapacity(view, order, (pathId) => view.belief.paths.find((path) => path.pathId === pathId)?.meanCapacity || 0)
}

function rankRecoveryAware(view: ObservableCycle): string[] {
  const scarce = view.freeZar < Math.max(view.demand, view.obligationsDue)
  return [...view.belief.paths]
    .map((path) => {
      const recovery = view.recoveryBeliefs?.find((row) => row.pathId === path.pathId)
      const customer = view.speedBeliefs?.find((row) => row.pathId === path.pathId)
      return {
        pathId: path.pathId,
        capacity: path.meanCapacity,
        recoveryHours: recovery?.meanHours ?? 12,
        customerHours: customer?.meanHours ?? 12,
      }
    })
    .sort((a, b) => {
      if (scarce) return a.recoveryHours - b.recoveryHours || b.capacity - a.capacity || a.pathId.localeCompare(b.pathId)
      return a.customerHours - b.customerHours || b.capacity - a.capacity || a.pathId.localeCompare(b.pathId)
    })
    .map((row) => row.pathId)
}

/** Recovery-aware sequential split. Uses decision-time recovery and customer clocks. */
export function policyRecoveryAwareSequential(view: ObservableCycle): SimAction {
  return splitByCapacity(
    view,
    rankRecoveryAware(view),
    (pathId) => view.belief.paths.find((path) => path.pathId === pathId)?.meanCapacity || 0
  )
}

/** Old capacity sequential: dump deployable demand on the largest believed path first. */
export function policyAdaptiveDump(view: ObservableCycle): SimAction {
  const order = [...view.belief.paths]
    .sort((a, b) => b.meanCapacity - a.meanCapacity || a.pathId.localeCompare(b.pathId))
    .map((path) => path.pathId)
  return policySequentialOrder(order)(view)
}

/** Theoretical upper benchmark. Uses hidden capacity and true typical hours. */
export function policyOracle(view: ObservableCycle): SimAction {
  const oracle = view.oracle
  if (!oracle) return policySpeedAwareAdaptive(view)
  const hoursLeft = view.hoursLeft ?? 18
  const order = Object.keys(oracle.remainingCapacity).sort((a, b) => {
    const aHours = oracle.typicalHours[a] ?? 12
    const bHours = oracle.typicalHours[b] ?? 12
    const aOk = aHours <= hoursLeft ? 1 : 0
    const bOk = bHours <= hoursLeft ? 1 : 0
    return (
      bOk - aOk ||
      aHours - bHours ||
      (oracle.remainingCapacity[b] || 0) - (oracle.remainingCapacity[a] || 0) ||
      a.localeCompare(b)
    )
  })
  return splitByCapacity(view, order, (pathId) => oracle.remainingCapacity[pathId] || 0)
}

export function withFixedReserve(
  choose: (view: ObservableCycle) => SimAction,
  reserveZar: number
): (view: ObservableCycle) => SimAction {
  return (view) => {
    const action = choose(view)
    return {
      ...action,
      reserve: { zar: Math.min(reserveZar, Math.max(0, view.freeZar)) },
    }
  }
}

/** Bayesian router with a fixed reserve and replenishment rule. */
export function policyA(view: ObservableCycle): SimAction {
  return {
    replenish: view.freeZar < 25 ? [{ from: 'zar-hold', to: 'zar', amount: 15 }] : [],
    reserve: { zar: 8 },
    budgets: {},
    vaultUse: 0,
  }
}

/** Threshold heuristic on the current belief: reserve, replenish and path budgets. */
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

/**
 * One-cycle model-predictive comparator.
 * Searches a small reserve and budget grid against the current belief means.
 */
export function policyMpc(view: ObservableCycle): SimAction {
  const candidates = [
    { reserve: 0, scale: 1 },
    { reserve: 8, scale: 1 },
    { reserve: 12, scale: 0.85 },
    { reserve: 18, scale: 0.7 },
  ]
  let best = candidates[0]!
  let bestScore = Number.NEGATIVE_INFINITY
  for (const candidate of candidates) {
    const reserve = Math.min(candidate.reserve, Math.max(0, view.freeZar))
    const payable = Math.max(0, view.freeZar - reserve)
    const capacity = view.belief.paths.reduce((sum, path) => sum + path.meanCapacity * candidate.scale, 0)
    const expected = Math.min(view.demand, payable, capacity)
    const miss = Math.max(0, view.demand - expected)
    const score = expected - 0.25 * miss - 0.02 * reserve
    if (score > bestScore) {
      best = candidate
      bestScore = score
    }
  }
  const reserve = Math.min(best.reserve, Math.max(0, view.freeZar))
  const shortfall = Math.max(0, view.demand) + reserve - view.freeZar
  const budgets: Record<string, number> = {}
  for (const path of view.belief.paths) {
    budgets[path.pathId] = Math.max(0, path.meanCapacity * best.scale)
  }
  return {
    replenish: shortfall > 0 ? [{ from: 'zar-hold', to: 'zar', amount: Math.min(20, shortfall) }] : [],
    reserve: { zar: reserve },
    budgets,
    vaultUse: 0,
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
