/**
 * Paper Appendix A. Illustrative parameters, US$2.5k grid.
 * Amounts are in US$k. This is the worked example, not a live book.
 */

export const APPENDIX_GRID = 2.5
export const APPENDIX_Q = 100
export const APPENDIX_BANK_B_CAP = 60

export type AppendixPath = {
  lambdaNormal: number
  lambdaTight: number
  theta: number
}

export const APPENDIX_PATHS: AppendixPath[] = [
  { lambdaNormal: 200, lambdaTight: 40, theta: 0.98 },
  { lambdaNormal: 160, lambdaTight: 45, theta: 0.97 },
  { lambdaNormal: 90, lambdaTight: 35, theta: 0.94 },
  { lambdaNormal: 70, lambdaTight: 65, theta: 0.95 },
]

export type Split = [number, number, number, number]

export function capacityTail(amount: number, lambda: number): number {
  if (!(amount > 0)) return 1
  return Math.exp(-((amount / lambda) ** 2))
}

function regimeProduct(split: Split, regime: 'normal' | 'tight'): number {
  let product = 1
  for (let i = 0; i < APPENDIX_PATHS.length; i++) {
    const amount = split[i]
    if (!(amount > 0)) continue
    const path = APPENDIX_PATHS[i]
    const lambda = regime === 'normal' ? path.lambdaNormal : path.lambdaTight
    product *= path.theta * capacityTail(amount, lambda)
  }
  return product
}

/** Equation 6, with ε = 0 and θ independent of regime. */
export function deliveryProbability(split: Split, tightening: number): number {
  const pi = Math.min(1, Math.max(0, tightening))
  return (1 - pi) * regimeProduct(split, 'normal') + pi * regimeProduct(split, 'tight')
}

function marginalTail(pathIndex: number, amount: number, tightening: number): number {
  if (!(amount > 0)) return 1
  const path = APPENDIX_PATHS[pathIndex]
  return (1 - tightening) * capacityTail(amount, path.lambdaNormal) + tightening * capacityTail(amount, path.lambdaTight)
}

/** Independent-paths objective: product of marginal tails, then scored later under equation 6. */
export function independentObjective(split: Split, tightening: number): number {
  let product = 1
  for (let i = 0; i < APPENDIX_PATHS.length; i++) {
    const amount = split[i]
    if (!(amount > 0)) continue
    product *= APPENDIX_PATHS[i].theta * marginalTail(i, amount, tightening)
  }
  return product
}

function onGrid(amount: number): boolean {
  return Math.abs(amount / APPENDIX_GRID - Math.round(amount / APPENDIX_GRID)) < 1e-9
}

export function feasibleSplits(): Split[] {
  const out: Split[] = []
  for (let a = 0; a <= APPENDIX_Q + 1e-9; a += APPENDIX_GRID) {
    for (let b = 0; b <= APPENDIX_Q + 1e-9; b += APPENDIX_GRID) {
      for (let c = 0; c <= APPENDIX_Q + 1e-9; c += APPENDIX_GRID) {
        const d = APPENDIX_Q - a - b - c
        if (d < -1e-9 || !onGrid(d)) continue
        if (b + c > APPENDIX_BANK_B_CAP + 1e-9) continue
        out.push([a, b, c, d])
      }
    }
  }
  return out
}

export function bestSplit(
  tightening: number,
  score: (split: Split, tightening: number) => number = deliveryProbability
): { split: Split; value: number } {
  let best: Split | null = null
  let bestValue = -1
  for (const split of feasibleSplits()) {
    const value = score(split, tightening)
    if (value > bestValue + 1e-15) {
      bestValue = value
      best = split
    }
  }
  if (!best) throw new Error('No feasible Appendix A split')
  return { split: best, value: bestValue }
}

export function sameSplit(a: Split, b: Split): boolean {
  return a.every((amount, index) => Math.abs(amount - b[index]) < 1e-9)
}

/**
 * Proposition 3. One regime, perfect delivery, independent uniform capacity
 * on {0, …, c}. Success is (c + 1 − q) / (c + 1).
 */
export function uniformSuccess(amount: number, capacity: number): number {
  if (amount <= 0) return 1
  if (amount > capacity) return 0
  return (capacity + 1 - amount) / (capacity + 1)
}

export function pickhardtRichterCost(amount: number, capacity: number): number {
  const success = uniformSuccess(amount, capacity)
  if (!(success > 0)) return Number.POSITIVE_INFINITY
  return -Math.log(success)
}
