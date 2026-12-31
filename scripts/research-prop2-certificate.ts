/**
 * Proposition 2 certificate cost on tractable two-path cases.
 *
 *   pnpm exec tsx scripts/research-prop2-certificate.ts
 */
import { defaultBeliefConfig, filterCapacityBelief, regimeAwareDelivery, type PathSpec } from '../functions/src/engine/belief/capacityBelief'
import { allocateObligation, type RouterPath } from '../functions/src/engine/allocation/correlatedRouter'

function write(line: string) {
  process.stdout.write(`${line}\n`)
}

const specs: PathSpec[] = [
  { id: 'strong', groupId: 'bank-a', mu: Math.log(200), rho: 0.85, sigma: 0.05, zeta: [0, -0.04, -0.08] },
  { id: 'weak', groupId: 'rail', mu: Math.log(18), rho: 0.8, sigma: 0.08, zeta: [0, -0.2, -0.4] },
]
const paths: RouterPath[] = specs.map((spec) => ({
  id: spec.id,
  accountId: 'zar',
  currency: 'ZAR',
  capGroup: spec.id,
  fee: 0,
}))
const belief = filterCapacityBelief(specs, [], 0, { ...defaultBeliefConfig(7), particleCount: 200 })

function omegaLog(pathId: string, amount: number, regime: number) {
  if (!(amount > 0)) return 0
  const amounts: Record<string, number> = { strong: 0, weak: 0, [pathId]: amount }
  // Single-path regime product via delivery with a one-hot regime is not exposed;
  // use a tiny two-path delivery after isolating the path.
  const only = specs.filter((spec) => spec.id === pathId)
  const view = {
    ...belief,
    regime: [0, 0, 0].map((_, index) => (index === regime ? 1 : 0)),
  }
  return Math.log(Math.max(1e-12, regimeAwareDelivery(view, only, amounts)))
}

function proposition2(placed: number, caps: Record<string, number>, step: number) {
  let bestUt = Number.NEGATIVE_INFINITY
  let evaluations = 0
  for (let regime = 0; regime < 3; regime++) {
    for (let strong = 0; strong <= placed + 1e-9; strong += step) {
      const weak = placed - strong
      if (strong - (caps.strong || 0) > 1e-9) continue
      if (weak - (caps.weak || 0) > 1e-9) continue
      if (strong < -1e-9 || weak < -1e-9) continue
      evaluations += 1
      const sum = omegaLog('strong', strong, regime) + omegaLog('weak', weak, regime)
      if (sum > bestUt) bestUt = sum
    }
  }
  return { bestUt, evaluations }
}

const cases = [
  { name: 'unequal 11+20', obligation: 22, caps: { strong: 11, weak: 20 } },
  { name: '15+15', obligation: 22, caps: { strong: 15, weak: 15 } },
]

for (const row of cases) {
  const hybrid = allocateObligation({
    obligation: row.obligation,
    paths,
    freeByAccount: { zar: row.obligation },
    caps: row.caps,
    belief,
    pathSpecs: specs,
    grid: 5,
    residualMode: 'hybrid',
    rng: () => 0.2,
  })
  const chosenLog = Math.log(Math.max(1e-12, hybrid.deliveryProbability))
  for (const step of [1, 0.25]) {
    const t0 = process.hrtime.bigint()
    const bound = proposition2(hybrid.placed, row.caps, step)
    const ms = Number(process.hrtime.bigint() - t0) / 1e6
    const gap = Math.max(0, bound.bestUt - chosenLog)
    write(
      `${row.name} step=${step} Ut=${bound.bestUt.toFixed(4)} chosenLog=${chosenLog.toFixed(4)} prop2gap=${gap.toFixed(4)} restricted=${hybrid.optimalityGap.toFixed(4)} looseFull=${hybrid.fullFeasibleUpperGap.toFixed(4)} evals=${bound.evaluations} ${ms.toFixed(1)}ms`
    )
  }
}
