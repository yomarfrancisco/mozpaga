/**
 * Check whether the step-0.25 Proposition 2 calculation is a continuous bound.
 *
 *   pnpm exec tsx scripts/research-prop2-bound.ts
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
  const only = specs.filter((spec) => spec.id === pathId)
  const view = { ...belief, regime: [0, 0, 0].map((_, index) => (index === regime ? 1 : 0)) }
  return Math.log(Math.max(1e-12, regimeAwareDelivery(view, only, { [pathId]: amount })))
}

function gridUt(placed: number, caps: Record<string, number>, step: number) {
  let bestUt = Number.NEGATIVE_INFINITY
  for (let regime = 0; regime < 3; regime++) {
    for (let strong = 0; strong <= placed + 1e-9; strong += step) {
      const weak = placed - strong
      if (strong - (caps.strong || 0) > 1e-9) continue
      if (weak - (caps.weak || 0) > 1e-9) continue
      const sum = omegaLog('strong', strong, regime) + omegaLog('weak', weak, regime)
      if (sum > bestUt) bestUt = sum
    }
  }
  return bestUt
}

const hybrid = allocateObligation({
  obligation: 22,
  paths,
  freeByAccount: { zar: 22 },
  caps: { strong: 11, weak: 20 },
  belief,
  pathSpecs: specs,
  grid: 5,
  residualMode: 'hybrid',
  rng: () => 0.2,
})
const chosenLog = Math.log(Math.max(1e-12, hybrid.deliveryProbability))
write(`chosenLog=${chosenLog.toFixed(6)} restricted=${hybrid.optimalityGap.toFixed(6)} looseFull=${hybrid.fullFeasibleUpperGap.toFixed(6)} certificate=${hybrid.certificate.kind}`)
for (const step of [1, 0.25, 0.05, 0.01]) {
  const ut = gridUt(hybrid.placed, { strong: 11, weak: 20 }, step)
  write(`step=${step} gridUt=${ut.toFixed(6)} gridGap=${Math.max(0, ut - chosenLog).toFixed(6)}`)
}
write('A grid maximum is a lower bound on the continuous supremum Ut. gridUt - log P(chosen) is therefore not a valid Proposition 2 upper bound.')
write('A valid full-feasible certificate needs the continuous suprema, including allocations that approach zero, for every regime and active set.')
