/**
 * Paper §2.3 concave surrogate J_t and Weibull IFR search tails.
 * Search uses the fitted tails. Every candidate is scored with particle tails.
 */

import type { CapacityBelief, PathSpec } from '../belief/capacityBelief'
import { regimeAwareDelivery } from '../belief/capacityBelief'

export type FittedTail = {
  pathId: string
  regime: number
  lambda: number
  shape: number
}

export function weibullSurvival(amount: number, lambda: number, shape = 2): number {
  if (!(amount > 0)) return 1
  const scale = Math.max(1e-6, lambda)
  return Math.exp(-((amount / scale) ** shape))
}

/** Fit a Weibull scale so S(mean) matches the particle tail at the path mean. */
export function fitIfrTails(
  belief: CapacityBelief & { particles?: Array<{ regime: number; xi: number[]; weight: number }> },
  paths: PathSpec[]
): FittedTail[] {
  const fitted: FittedTail[] = []
  paths.forEach((path, index) => {
    const row = belief.paths.find((item) => item.pathId === path.id)
    for (let regime = 0; regime < 3; regime++) {
      const mean = Math.max(1e-6, row?.meanCapacity || Math.exp(path.mu + path.zeta[regime]))
      let survival = 0.5
      if (belief.particles) {
        let mass = 0
        let survive = 0
        for (const particle of belief.particles) {
          if (particle.regime !== regime) continue
          mass += particle.weight
          if (Math.exp(particle.xi[index]) >= mean) survive += particle.weight
        }
        if (mass > 0) survival = Math.min(0.99, Math.max(0.01, survive / mass))
      }
      const lambda = mean / Math.pow(-Math.log(survival), 0.5)
      fitted.push({ pathId: path.id, regime, lambda, shape: 2 })
    }
  })
  return fitted
}

export function fittedOmega(
  belief: CapacityBelief,
  fitted: FittedTail[],
  pathId: string,
  amount: number,
  regime: number
): number {
  const row = belief.paths.find((path) => path.pathId === pathId)
  const tail = fitted.find((item) => item.pathId === pathId && item.regime === regime)
  if (!row || !tail) return amount > 0 ? 0 : 1
  return Math.max(1e-12, (1 - row.epsilon) * row.theta[regime] * weibullSurvival(amount, tail.lambda, tail.shape))
}

/** Equation 7. */
export function surrogateJt(
  belief: CapacityBelief,
  fitted: FittedTail[],
  amounts: Record<string, number>,
  fees: Record<string, number> = {},
  eta = 0
): number {
  let total = 0
  for (let regime = 0; regime < 3; regime++) {
    let sumLog = 0
    for (const [pathId, amount] of Object.entries(amounts)) {
      if (!(amount > 0)) continue
      sumLog += Math.log(fittedOmega(belief, fitted, pathId, amount, regime))
    }
    total += belief.regime[regime] * sumLog
  }
  let cost = 0
  for (const [pathId, amount] of Object.entries(amounts)) cost += (fees[pathId] || 0) * amount
  return total - eta * cost
}

export function scoreCandidate(
  belief: CapacityBelief & { particles?: Array<{ regime: number; xi: number[]; weight: number }> },
  paths: PathSpec[],
  amounts: Record<string, number>
): number {
  return regimeAwareDelivery(belief, paths, amounts)
}

export function fitGap(
  belief: CapacityBelief & { particles?: Array<{ regime: number; xi: number[]; weight: number }> },
  paths: PathSpec[],
  fitted: FittedTail[],
  amounts: number[]
): number {
  let worst = 0
  paths.forEach((path, index) => {
    for (let regime = 0; regime < 3; regime++) {
      const tail = fitted.find((item) => item.pathId === path.id && item.regime === regime)
      if (!tail || !belief.particles) continue
      for (const amount of amounts) {
        let mass = 0
        let survive = 0
        for (const particle of belief.particles) {
          if (particle.regime !== regime) continue
          mass += particle.weight
          if (Math.exp(particle.xi[index]) >= amount) survive += particle.weight
        }
        const particleTail = mass > 0 ? survive / mass : 0
        worst = Math.max(worst, Math.abs(particleTail - weibullSurvival(amount, tail.lambda, tail.shape)))
      }
    }
  })
  return worst
}
