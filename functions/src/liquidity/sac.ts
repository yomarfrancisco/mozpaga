/**
 * Soft Actor-Critic liquidity controller.
 * Critics learn from the projected action. Entropy is measured on the proposal.
 * Temperature is tuned from the variety of corrected actions.
 */

import type { ObservableCycle, SimAction } from './corridorSim'

export const SAC_STATE_DIM = 16
export const SAC_ACTION_DIM = 6
export const AMOUNT_SCALE = 100

/** Conservative retained margin. The 10% customer fee is not settlement income. */
export const SETTLEMENT_INCOME_RATE = 0.03

/** Equation 12 weights chosen so a miss costs the margin it failed to earn. */
export const PENALTY_WEIGHTS = {
  undelivered: 0.03,
  missed: 0.25,
  projection: 0.05,
} as const

export type SacWeights = {
  version: string
  w1: number[][]
  b1: number[]
  wMean: number[][]
  bMean: number[]
  wLogStd: number[][]
  bLogStd: number[]
}

export type Projection = {
  proposed: number[]
  corrected: number[]
  distance: number
}

type Transition = {
  state: number[]
  proposed: number[]
  corrected: number[]
  reward: number
  nextState: number[]
  done: boolean
}

function zeros(rows: number, cols: number): number[][] {
  return Array.from({ length: rows }, () => Array(cols).fill(0))
}

function randn(rng: () => number): number {
  const u = Math.max(1e-12, rng())
  const v = Math.max(1e-12, rng())
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v)
}

function mulberry32(seed: number): () => number {
  let t = seed >>> 0
  return () => {
    t += 0x6d2b79f5
    let r = Math.imul(t ^ (t >>> 15), 1 | t)
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r)
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}

function tanh(x: number): number {
  return Math.tanh(x)
}

function initMatrix(rows: number, cols: number, rng: () => number, scale: number): number[][] {
  return Array.from({ length: rows }, () => Array.from({ length: cols }, () => (rng() * 2 - 1) * scale))
}

export function createWeights(seed = 1, version = 'sac-shadow-0'): SacWeights {
  const rng = mulberry32(seed)
  const hidden = 24
  return {
    version,
    w1: initMatrix(hidden, SAC_STATE_DIM, rng, 0.2),
    b1: Array(hidden).fill(0),
    wMean: initMatrix(SAC_ACTION_DIM, hidden, rng, 0.2),
    bMean: [-1.2, 0.2, 0.2, 0.2, -0.4, -1.2],
    wLogStd: initMatrix(SAC_ACTION_DIM, hidden, rng, 0.05),
    bLogStd: Array(SAC_ACTION_DIM).fill(-0.5),
  }
}

function hiddenOf(weights: SacWeights, state: number[]): number[] {
  return weights.b1.map((bias, i) => {
    let sum = bias
    for (let j = 0; j < state.length; j++) sum += weights.w1[i][j] * state[j]
    return tanh(sum)
  })
}

export function encodeState(view: ObservableCycle): number[] {
  const paths = view.belief.paths
  const mean = (index: number) => (paths[index]?.meanCapacity || 0) / AMOUNT_SCALE
  const sd = (index: number) => (paths[index]?.sdCapacity || 0) / AMOUNT_SCALE
  return [
    view.belief.regime[0],
    view.belief.regime[1],
    view.belief.regime[2],
    mean(0),
    mean(1),
    mean(2),
    sd(0),
    sd(1),
    sd(2),
    view.freeZar / AMOUNT_SCALE,
    view.demand / AMOUNT_SCALE,
    view.obligationsDue / AMOUNT_SCALE,
    view.bankingDay ? 1 : 0,
    view.weekday / 6,
    view.hourSast / 24,
    view.books.assets.filter((asset) => asset.currency === 'USDC').reduce((sum, asset) => sum + asset.amount, 0) / AMOUNT_SCALE,
  ]
}

export function proposeAction(weights: SacWeights, state: number[], rng: () => number): { proposed: number[]; logProb: number } {
  const hidden = hiddenOf(weights, state)
  const proposed: number[] = []
  let logProb = 0
  for (let i = 0; i < SAC_ACTION_DIM; i++) {
    let mean = weights.bMean[i]
    let logStd = weights.bLogStd[i]
    for (let j = 0; j < hidden.length; j++) {
      mean += weights.wMean[i][j] * hidden[j]
      logStd += weights.wLogStd[i][j] * hidden[j]
    }
    logStd = Math.max(-4, Math.min(1, logStd))
    const std = Math.exp(logStd)
    const noise = randn(rng)
    const raw = mean + std * noise
    const squashed = (tanh(raw) + 1) / 2
    proposed.push(squashed)
    logProb += -0.5 * noise * noise - logStd - 0.5 * Math.log(2 * Math.PI)
  }
  return { proposed, logProb }
}

export function proposeMeanAction(weights: SacWeights, state: number[]): { proposed: number[]; logProb: number } {
  const hidden = hiddenOf(weights, state)
  const proposed: number[] = []
  for (let i = 0; i < SAC_ACTION_DIM; i++) {
    let mean = weights.bMean[i]
    for (let j = 0; j < hidden.length; j++) mean += weights.wMean[i][j] * hidden[j]
    proposed.push((tanh(mean) + 1) / 2)
  }
  return { proposed, logProb: 0 }
}

export function safeAction(): number[] {
  return [0, 0, 0, 0, 0, 0]
}

export function projectAction(proposed: number[], view: ObservableCycle): Projection {
  const free = Math.max(0, view.freeZar)
  const hold = view.books.assets
    .filter((asset) => asset.accountId === 'zar-hold' && asset.stage === 'liquid')
    .reduce((sum, asset) => sum + asset.amount, 0)
  const vault = view.books.assets
    .filter((asset) => asset.currency === 'USDC' && asset.stage === 'liquid')
    .reduce((sum, asset) => sum + asset.amount, 0)
  const corrected = [
    Math.min(free, Math.max(0, proposed[0] * AMOUNT_SCALE)),
    Math.min(free, Math.max(0, proposed[1] * AMOUNT_SCALE)),
    Math.min(free, Math.max(0, proposed[2] * AMOUNT_SCALE)),
    Math.min(free, Math.max(0, proposed[3] * AMOUNT_SCALE)),
    Math.min(hold, Math.max(0, proposed[4] * AMOUNT_SCALE)),
    view.hourSast >= 15 ? 0 : Math.min(vault, Math.max(0, proposed[5] * AMOUNT_SCALE)),
  ]
  const budgetSum = corrected[1] + corrected[2] + corrected[3]
  if (budgetSum > free && budgetSum > 0) {
    const scale = free / budgetSum
    corrected[1] *= scale
    corrected[2] *= scale
    corrected[3] *= scale
  }
  let distance = 0
  for (let i = 0; i < SAC_ACTION_DIM; i++) {
    const scaledProposed = proposed[i] * AMOUNT_SCALE
    distance += ((scaledProposed - corrected[i]) / AMOUNT_SCALE) ** 2
  }
  return { proposed, corrected, distance }
}

export function actionFromCorrected(corrected: number[]): SimAction {
  return {
    reserve: { zar: corrected[0] },
    budgets: {
      'bank-a': corrected[1],
      'bank-b': corrected[2],
      rail: corrected[3],
    },
    replenish: corrected[4] > 0 ? [{ from: 'zar-hold', to: 'zar', amount: corrected[4] }] : [],
    vaultUse: corrected[5],
  }
}

export function rewardFromCycle(input: {
  settledOnTime: number
  refunds: number
  missedDeadlines: number
  projectionDistance: number
  replenishCost: number
  weights?: { undelivered: number; missed: number; projection: number }
}): number {
  const weights = input.weights ?? PENALTY_WEIGHTS
  const income = input.settledOnTime * SETTLEMENT_INCOME_RATE
  return (
    income -
    input.replenishCost -
    weights.undelivered * input.refunds -
    weights.missed * input.missedDeadlines -
    weights.projection * input.projectionDistance
  )
}

class Critic {
  w1: number[][]
  b1: number[]
  w2: number[]
  b2: number
  constructor(rng: () => number) {
    this.w1 = initMatrix(24, SAC_STATE_DIM + SAC_ACTION_DIM, rng, 0.2)
    this.b1 = Array(24).fill(0)
    this.w2 = Array.from({ length: 24 }, () => (rng() * 2 - 1) * 0.2)
    this.b2 = 0
  }
  value(state: number[], action: number[]): number {
    const input = state.concat(action.map((value) => value / AMOUNT_SCALE))
    let out = this.b2
    for (let i = 0; i < this.b1.length; i++) {
      let sum = this.b1[i]
      for (let j = 0; j < input.length; j++) sum += this.w1[i][j] * input[j]
      out += this.w2[i] * tanh(sum)
    }
    return out
  }
  copyFrom(other: Critic): void {
    this.w1 = other.w1.map((row) => row.slice())
    this.b1 = other.b1.slice()
    this.w2 = other.w2.slice()
    this.b2 = other.b2
  }
  softUpdate(other: Critic, tau: number): void {
    for (let i = 0; i < this.w1.length; i++) {
      for (let j = 0; j < this.w1[i].length; j++) this.w1[i][j] = (1 - tau) * this.w1[i][j] + tau * other.w1[i][j]
      this.b1[i] = (1 - tau) * this.b1[i] + tau * other.b1[i]
      this.w2[i] = (1 - tau) * this.w2[i] + tau * other.w2[i]
    }
    this.b2 = (1 - tau) * this.b2 + tau * other.b2
  }
  train(state: number[], action: number[], target: number, lr: number): void {
    const input = state.concat(action.map((value) => value / AMOUNT_SCALE))
    const hidden = this.b1.map((bias, i) => {
      let sum = bias
      for (let j = 0; j < input.length; j++) sum += this.w1[i][j] * input[j]
      return tanh(sum)
    })
    const pred = hidden.reduce((sum, value, i) => sum + this.w2[i] * value, this.b2)
    const err = pred - target
    this.b2 -= lr * err
    for (let i = 0; i < hidden.length; i++) {
      const upstream = err * this.w2[i] * (1 - hidden[i] ** 2)
      this.w2[i] -= lr * err * hidden[i]
      this.b1[i] -= lr * upstream
      for (let j = 0; j < input.length; j++) this.w1[i][j] -= lr * upstream * input[j]
    }
  }
}

export type SacTrainReport = {
  weights: SacWeights
  proposedEntropy: number
  correctedVariety: number
  alpha: number
}

export function fitActorMeans(
  weights: SacWeights,
  samples: Array<{ state: number[]; proposed: number[] }>,
  steps = 80
): void {
  if (!samples.length) return
  for (let step = 0; step < steps; step++) {
    const sample = samples[step % samples.length]
    const hidden = hiddenOf(weights, sample.state)
    const drawn = proposeMeanAction(weights, sample.state)
    for (let a = 0; a < SAC_ACTION_DIM; a++) {
      const target = Math.max(0.01, Math.min(0.99, sample.proposed[a] || 0))
      const err = drawn.proposed[a] - target
      weights.bMean[a] -= 0.05 * err
      for (let h = 0; h < hidden.length; h++) weights.wMean[a][h] -= 0.05 * err * hidden[h]
    }
  }
}

export function trainSac(input: {
  steps: number
  seed: number
  rollout: (weights: SacWeights, rng: () => number) => Transition[]
  initialWeights?: SacWeights
}): SacTrainReport {
  const rng = mulberry32(input.seed)
  const weights = input.initialWeights
    ? {
        ...input.initialWeights,
        w1: input.initialWeights.w1.map((row) => row.slice()),
        b1: input.initialWeights.b1.slice(),
        wMean: input.initialWeights.wMean.map((row) => row.slice()),
        bMean: input.initialWeights.bMean.slice(),
        wLogStd: input.initialWeights.wLogStd.map((row) => row.slice()),
        bLogStd: input.initialWeights.bLogStd.slice(),
      }
    : createWeights(input.seed)
  const q1 = new Critic(rng)
  const q2 = new Critic(rng)
  const t1 = new Critic(rng)
  const t2 = new Critic(rng)
  t1.copyFrom(q1)
  t2.copyFrom(q2)
  const replay: Transition[] = []
  let alpha = 0.2
  const targetVariety = 0.15
  let proposedEntropy = 0
  let correctedVariety = 0

  for (let step = 0; step < input.steps; step++) {
    const batch = input.rollout(weights, rng)
    for (const row of batch) {
      replay.push(row)
      if (replay.length > 4000) replay.shift()
    }
    if (replay.length < 16) continue
    for (let i = 0; i < 16; i++) {
      const row = replay[Math.floor(rng() * replay.length)]
      const next = proposeAction(weights, row.nextState, rng)
      const nextProj = next.proposed.map((value) => value * AMOUNT_SCALE)
      const qNext = Math.min(t1.value(row.nextState, nextProj), t2.value(row.nextState, nextProj))
      const target = row.reward + (row.done ? 0 : 0.97 * (qNext + alpha * proposedEntropy))
      q1.train(row.state, row.corrected, target, 0.01)
      q2.train(row.state, row.corrected, target, 0.01)
    }
    t1.softUpdate(q1, 0.01)
    t2.softUpdate(q2, 0.01)

    const sample = replay[replay.length - 1]
    const drawn = proposeAction(weights, sample.state, rng)
    proposedEntropy = -drawn.logProb
    const corrected = sample.corrected.map((value) => value / AMOUNT_SCALE)
    const mean = corrected.reduce((sum, value) => sum + value, 0) / corrected.length
    correctedVariety = Math.sqrt(corrected.reduce((sum, value) => sum + (value - mean) ** 2, 0) / corrected.length)
    alpha = Math.max(0.01, alpha + 0.01 * (targetVariety - correctedVariety))

    const hidden = hiddenOf(weights, sample.state)
    const meanAction = proposeMeanAction(weights, sample.state).proposed.map((value) => value * AMOUNT_SCALE)
    for (let a = 0; a < SAC_ACTION_DIM; a++) {
      const up = meanAction.slice()
      const down = meanAction.slice()
      up[a] += 1
      down[a] = Math.max(0, down[a] - 1)
      const grad =
        (Math.min(q1.value(sample.state, up), q2.value(sample.state, up)) -
          Math.min(q1.value(sample.state, down), q2.value(sample.state, down))) /
        2
      weights.bMean[a] += 0.01 * grad
      weights.bLogStd[a] += 0.002 * (0.4 - Math.exp(Math.max(-4, Math.min(1, weights.bLogStd[a]))))
      for (let h = 0; h < hidden.length; h++) {
        weights.wMean[a][h] += 0.01 * grad * hidden[h]
      }
    }
  }

  return { weights, proposedEntropy, correctedVariety, alpha }
}

export function controllerAction(
  weights: SacWeights,
  view: ObservableCycle,
  rng: () => number,
  deterministic = false
): { action: SimAction; projection: Projection; logProb: number } {
  if (!view.bankingDay) {
    const projection = { proposed: safeAction(), corrected: safeAction().map((value) => value * AMOUNT_SCALE), distance: 0 }
    return { action: actionFromCorrected(projection.corrected), projection, logProb: 0 }
  }
  const state = encodeState(view)
  const drawn = deterministic ? proposeMeanAction(weights, state) : proposeAction(weights, state, rng)
  const projection = projectAction(drawn.proposed, view)
  return { action: actionFromCorrected(projection.corrected), projection, logProb: drawn.logProb }
}
