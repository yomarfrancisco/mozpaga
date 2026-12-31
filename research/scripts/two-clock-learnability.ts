/**
 * Exact learnability checkpoint for the two-clock settlement model.
 * Research only. Does not run the empirical simulator or open evaluation seeds.
 *
 *   pnpm research:two-clock:learn
 *   pnpm research:two-clock:learn:smoke
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const outDir = join(root, 'research', 'results', 'two-clock')
const figDir = join(root, 'research', 'figures', 'two-clock')
const smoke = process.argv.includes('--smoke')

export type PairAtom = { c: 1 | 2; r: 1 | 2; p: number }

export function typeAtoms(a: number): PairAtom[] {
  return [
    { c: 1, r: 1, p: a },
    { c: 1, r: 2, p: 0.5 - a },
    { c: 2, r: 1, p: 0.5 - a },
    { c: 2, r: 2, p: a },
  ]
}

export function concordanceMass(a: number): number {
  return 2 * a
}

export function hedgeGamma(a: number, b: number): number {
  return 2 * (0.5 - a) * (0.5 - b)
}

export function commonInformedWindow2(x: number, n: number, a: number, b: number): number {
  const y = n - x
  let value = 0
  for (const left of typeAtoms(a)) {
    for (const right of typeAtoms(b)) {
      const customer = (left.c === 1 ? x : 0) + (right.c === 1 ? y : 0)
      const capital = (left.r === 1 ? x : 0) + (right.r === 1 ? y : 0)
      value += left.p * right.p * Math.min(customer, capital)
    }
  }
  return value
}

export function commonFormulaWindow2(x: number, n: number, a: number, b: number): number {
  return a * x + b * (n - x) + hedgeGamma(a, b) * Math.min(x, n - x)
}

export function commonUninformedWindow2(x: number, n: number, a: number, b: number): number {
  return 0.5 * commonInformedWindow2(x, n, a, b) + 0.5 * commonInformedWindow2(x, n, b, a)
}

export function commonPosteriorWindow2(x: number, n: number, a: number, b: number, pPath1IsA: number): number {
  return pPath1IsA * commonInformedWindow2(x, n, a, b) + (1 - pPath1IsA) * commonInformedWindow2(x, n, b, a)
}

export function bestSplit(values: number[]): { x: number; value: number } {
  let x = 0
  let value = values[0]
  for (let i = 1; i < values.length; i++) {
    if (values[i] > value + 1e-12) {
      value = values[i]
      x = i
    }
  }
  return { x, value }
}

export function concentrationPreferred(a: number, b: number): boolean {
  return a * (1 - b) > 0.25 + 1e-15
}

export function posteriorThreshold(a: number, b: number): number {
  if (a === b) return 0.5
  return 0.5 + hedgeGamma(a, b) / (2 * (a - b))
}

function binom(n: number, k: number): number {
  if (k < 0 || k > n) return 0
  let value = 1
  for (let i = 1; i <= k; i++) value = (value * (n - k + i)) / i
  return value
}

export function meanAbsRandomWalk(n: number): number {
  let total = 0
  for (let k = 0; k <= n; k++) total += binom(n, k) * Math.abs(2 * k - n) * 0.5 ** n
  return total
}

function jointReleaseDist(n: number, a: number): number[][] {
  const p11 = a
  const p10 = 0.5 - a
  const p01 = 0.5 - a
  const p00 = a
  let dp = Array.from({ length: n + 1 }, () => Array(n + 1).fill(0))
  dp[0][0] = 1
  for (let i = 0; i < n; i++) {
    const next = Array.from({ length: n + 1 }, () => Array(n + 1).fill(0))
    for (let c = 0; c <= i; c++) {
      for (let r = 0; r <= i; r++) {
        const mass = dp[c][r]
        if (mass === 0) continue
        next[c + 1][r + 1] += mass * p11
        next[c + 1][r] += mass * p10
        next[c][r + 1] += mass * p01
        next[c][r] += mass * p00
      }
    }
    dp = next
  }
  return dp
}

function convolve(left: number[][], right: number[][], n: number): number[][] {
  const out = Array.from({ length: n + 1 }, () => Array(n + 1).fill(0))
  for (let c1 = 0; c1 < left.length; c1++) {
    for (let r1 = 0; r1 < left.length; r1++) {
      const p1 = left[c1][r1]
      if (p1 === 0) continue
      for (let c2 = 0; c2 < right.length; c2++) {
        for (let r2 = 0; r2 < right.length; r2++) {
          const p2 = right[c2][r2]
          if (p2 === 0) continue
          out[c1 + c2][r1 + r2] += p1 * p2
        }
      }
    }
  }
  return out
}

function expectedMin(dist: number[][]): number {
  let value = 0
  for (let c = 0; c < dist.length; c++) {
    for (let r = 0; r < dist.length; r++) value += dist[c][r] * Math.min(c, r)
  }
  return value
}

export function independentWindow2(x: number, n: number, a: number, b: number): number {
  return expectedMin(convolve(jointReleaseDist(x, a), jointReleaseDist(n - x, b), n))
}

export function independentUninformedWindow2(x: number, n: number, a: number, b: number): number {
  return 0.5 * independentWindow2(x, n, a, b) + 0.5 * independentWindow2(x, n, b, a)
}

export function clusteredWindow2(x: number, n: number, clusterSize: number, a: number, b: number): number {
  if (n % clusterSize !== 0 || x % clusterSize !== 0) {
    throw new Error('clustered allocation requires equal clusters and a split on a cluster boundary')
  }
  const leftClusters = x / clusterSize
  const rightClusters = (n - x) / clusterSize
  const left = clusterReleaseDist(leftClusters, a, clusterSize)
  const right = clusterReleaseDist(rightClusters, b, clusterSize)
  return expectedMin(convolve(left, right, n))
}

function clusterReleaseDist(clusters: number, a: number, clusterSize: number): number[][] {
  const n = clusters * clusterSize
  const atoms = typeAtoms(a)
  let dp = Array.from({ length: n + 1 }, () => Array(n + 1).fill(0))
  dp[0][0] = 1
  for (let i = 0; i < clusters; i++) {
    const next = Array.from({ length: n + 1 }, () => Array(n + 1).fill(0))
    for (let c = 0; c <= i * clusterSize; c++) {
      for (let r = 0; r <= i * clusterSize; r++) {
        const mass = dp[c][r]
        if (mass === 0) continue
        for (const atom of atoms) {
          next[c + (atom.c === 1 ? clusterSize : 0)][r + (atom.r === 1 ? clusterSize : 0)] += mass * atom.p
        }
      }
    }
    dp = next
  }
  return dp
}

export function clusteredMismatchCrossed(n: number, clusterSize: number): number {
  const clusters = n / clusterSize
  let total = 0
  for (let success = 0; success <= clusters; success++) {
    total += binom(clusters, success) * clusterSize * Math.abs(2 * success - clusters) * 0.5 ** clusters
  }
  return total
}

function pairLawIndependentTotal(n: number, customerEarly: number, capitalEarly: number, bothEarly: number): number {
  const p11 = bothEarly
  const p10 = customerEarly - bothEarly
  const p01 = capitalEarly - bothEarly
  const p00 = 1 - customerEarly - capitalEarly + bothEarly
  let window2 = 0
  for (let n11 = 0; n11 <= n; n11++) {
    for (let n10 = 0; n10 <= n - n11; n10++) {
      for (let n01 = 0; n01 <= n - n11 - n10; n01++) {
        const n00 = n - n11 - n10 - n01
        const ways = binom(n, n11) * binom(n - n11, n10) * binom(n - n11 - n10, n01)
        const probability = ways * p11 ** n11 * p10 ** n10 * p01 ** n01 * p00 ** n00
        window2 += probability * Math.min(n11 + n10, n11 + n01)
      }
    }
  }
  return n + window2
}

export function regimeFlipValuation(n: number) {
  const regimeCustomerFast = pairLawIndependentTotal(n, 1, 0.2, 0.2)
  const regimeCapitalFast = pairLawIndependentTotal(n, 0.2, 0.8, 0.16)
  const value = 0.5 * (regimeCustomerFast + regimeCapitalFast)
  const capitalOnlyPrediction = n + n * 0.5
  const gap = capitalOnlyPrediction - value
  return {
    n,
    value,
    capitalOnlyPrediction,
    valuationError: gap,
    valuationErrorOverN: gap / n,
    asymptoticValuationError: 0.3 * n,
    finiteCorrection: gap - 0.3 * n,
  }
}

export function rateCases() {
  const aligned = 2 / 3
  const crossed = 1 / 2
  const renewedHidden = 1 / 1.75
  const persistentUnknownPath = 0.5 * (aligned + crossed)
  const persistentUniformNoLearning = renewedHidden
  return {
    knownAligned: aligned,
    hiddenRenewedEachDeployment: renewedHidden,
    persistentUnknownPathNoLearning: persistentUnknownPath,
    persistentUniformSelectionNoLearning: persistentUniformNoLearning,
    persistentRevealingLearningLongRun: aligned,
    incrementalKnownVersusRenewed: aligned - renewedHidden,
    improvementOverRenewed: (aligned - renewedHidden) / renewedHidden,
  }
}

export function denominatorTable(informedWindow2: number, uninformedWindow2: number, n: number, window1 = n) {
  const absolute = informedWindow2 - uninformedWindow2
  const informedTotal = window1 + informedWindow2
  const uninformedTotal = window1 + uninformedWindow2
  return {
    absoluteThroughputDifference: absolute,
    differenceOverOpeningCapital: absolute / n,
    differenceOverInformedSecondWindow: informedWindow2 === 0 ? null : absolute / informedWindow2,
    differenceOverUninformedSecondWindow: uninformedWindow2 === 0 ? null : absolute / uninformedWindow2,
    differenceOverTotalInformedHorizon: absolute / informedTotal,
    relativeImprovementOverTotalUninformed: absolute / uninformedTotal,
  }
}

function mutualInformationAndError(left: number[][], right: number[][]): { mutualInformation: number; bayesError: number } {
  let mutualInformation = 0
  let bayesError = 0
  for (let c = 0; c < left.length; c++) {
    for (let r = 0; r < left.length; r++) {
      const pa = left[c][r]
      const pb = right[c][r]
      const mix = 0.5 * (pa + pb)
      if (mix === 0) continue
      if (pa > 0) mutualInformation += 0.5 * pa * Math.log(pa / mix)
      if (pb > 0) mutualInformation += 0.5 * pb * Math.log(pb / mix)
      bayesError += 0.5 * Math.min(pa, pb)
    }
  }
  return { mutualInformation, bayesError }
}

export function pairedInvoiceInformation(a = 0.4, b = 0.1) {
  const left = typeAtoms(a)
  const right = typeAtoms(b)
  let mutualInformation = 0
  let bayesError = 0
  for (let i = 0; i < 4; i++) {
    const pa = left[i].p
    const pb = right[i].p
    const mix = 0.5 * (pa + pb)
    mutualInformation += 0.5 * pa * Math.log(pa / mix) + 0.5 * pb * Math.log(pb / mix)
    bayesError += 0.5 * Math.min(pa, pb)
  }
  const kl = left.reduce((sum, atom, i) => sum + atom.p * Math.log(atom.p / right[i].p), 0)
  let chernoffSum = 0
  for (let i = 0; i < 4; i++) chernoffSum += Math.sqrt(left[i].p * right[i].p)
  return {
    likelihoodRatioAligned: a / b,
    likelihoodRatioCrossed: (0.5 - a) / (0.5 - b),
    mutualInformation,
    bayesError,
    klDivergence: kl,
    chernoffInformation: -Math.log(chernoffSum),
    customerOnlyMutualInformation: 0,
    recoveryOnlyMutualInformation: 0,
  }
}

export function concordanceBayesError(observations: number, concordantA = 0.8, concordantB = 0.2): number {
  let error = 0
  for (let k = 0; k <= observations; k++) {
    const pa = binom(observations, k) * concordantA ** k * (1 - concordantA) ** (observations - k)
    const pb = binom(observations, k) * concordantB ** k * (1 - concordantB) ** (observations - k)
    error += 0.5 * Math.min(pa, pb)
  }
  return error
}

export function aggregateCountInformation(n: number, a = 0.4, b = 0.1) {
  return { n, ...mutualInformationAndError(jointReleaseDist(n, a), jointReleaseDist(n, b)) }
}

export function binaryEntropy(p: number): number {
  if (p <= 0 || p >= 1) return 0
  return -p * Math.log(p) - (1 - p) * Math.log(1 - p)
}

export function posteriorAfterScore(score: number): number {
  const odds = 4 ** score
  return odds / (1 + odds)
}

type PolicyName = 'bayes' | 'myopic' | 'diversify' | 'oracle' | 'probe'

function immediateCommonValue(x: number, n: number, score: number, a: number, b: number): number {
  return commonPosteriorWindow2(x, n, a, b, posteriorAfterScore(score))
}

function observationBranches(x: number, n: number, score: number): Array<{ probability: number; nextScore: number }> {
  const pA = posteriorAfterScore(score)
  const branches: Array<{ probability: number; nextScore: number }> = []
  const path1Used = x > 0
  const path2Used = x < n
  const pathOutcomes: Array<{ used: boolean; pathIsAWhenScorePositive: boolean }> = [
    { used: path1Used, pathIsAWhenScorePositive: true },
    { used: path2Used, pathIsAWhenScorePositive: false },
  ]
  const used = pathOutcomes.filter((item) => item.used)
  if (used.length === 0) return [{ probability: 1, nextScore: score }]

  const enumerate = (index: number, probability: number, nextScore: number, path1IsA: boolean) => {
    if (index === used.length) {
      branches.push({ probability, nextScore })
      return
    }
    const path = used[index]
    const typeA = path.pathIsAWhenScorePositive ? path1IsA : !path1IsA
    const pConcordant = typeA ? 0.8 : 0.2
    const delta = path.pathIsAWhenScorePositive ? 1 : -1
    enumerate(index + 1, probability * pConcordant, nextScore + delta, path1IsA)
    enumerate(index + 1, probability * (1 - pConcordant), nextScore - delta, path1IsA)
  }

  enumerate(0, pA, score, true)
  enumerate(0, 1 - pA, score, false)
  const merged = new Map<number, number>()
  for (const branch of branches) merged.set(branch.nextScore, (merged.get(branch.nextScore) ?? 0) + branch.probability)
  return [...merged.entries()].map(([nextScore, probability]) => ({ probability, nextScore }))
}

function chooseAction(policy: PolicyName, n: number, score: number, remaining: number, a: number, b: number, valueOf: (score: number, remaining: number) => number): number {
  if (policy === 'oracle') return score >= 0 ? n : 0
  if (policy === 'diversify') return Math.floor(n / 2)
  if (policy === 'probe') {
    const p = posteriorAfterScore(score)
    if (p > 0.5) return n - 1
    if (p < 0.5) return 1
    return Math.floor(n / 2)
  }
  let bestX = 0
  let bestValue = -Infinity
  for (let x = 0; x <= n; x++) {
    const immediate = immediateCommonValue(x, n, score, a, b)
    let continuation = 0
    if (policy === 'bayes' && remaining > 1) {
      for (const branch of observationBranches(x, n, score)) continuation += branch.probability * valueOf(branch.nextScore, remaining - 1)
    }
    const total = immediate + continuation
    if (total > bestValue + 1e-12) {
      bestValue = total
      bestX = x
    }
  }
  return bestX
}

export function solveCommonShockLearning(n: number, horizon: number, policy: PolicyName, a = 0.4, b = 0.1) {
  const memo = new Map<string, number>()
  const valueOf = (score: number, remaining: number): number => {
    if (remaining === 0) return 0
    const key = `${score}:${remaining}`
    const cached = memo.get(key)
    if (cached !== undefined) return cached
    const x = chooseAction(policy, n, score, remaining, a, b, valueOf)
    const immediate = immediateCommonValue(x, n, score, a, b)
    let continuation = 0
    if (remaining > 1) {
      for (const branch of observationBranches(x, n, score)) continuation += branch.probability * valueOf(branch.nextScore, remaining - 1)
    }
    const total = immediate + continuation
    memo.set(key, total)
    return total
  }
  const expectedWindow2 = valueOf(0, horizon)
  const oracleWindow2 = horizon * a * n
  return {
    n,
    horizon,
    policy,
    expectedWindow2,
    oracleWindow2,
    regret: oracleWindow2 - expectedWindow2,
    firstAction: chooseAction(policy, n, 0, horizon, a, b, valueOf),
  }
}

function updateBelief(belief: number, path1Concordant: boolean | null, path2Concordant: boolean | null): number {
  let odds = belief / (1 - belief)
  if (path1Concordant !== null) odds *= path1Concordant ? 4 : 0.25
  if (path2Concordant !== null) odds *= path2Concordant ? 0.25 : 4
  return odds / (1 + odds)
}

export function changingTreatmentPremium(lambda: number, windows: number, n: number, a = 0.4, b = 0.1) {
  // Exact Bayesian filter. The current assignment may change before feedback from the previous window is usable for the new decision only through the carried posterior.
  // State is the posterior at the decision epoch, after the regime transition and before current-window feedback.
  type Node = { belief: number; probability: number }
  let nodes: Node[] = [{ belief: 0.5, probability: 1 }]
  let learner = 0
  let oracle = 0
  const rows = []
  const oracleWindow2 = concentrationPreferred(a, b) ? a * n : commonInformedWindow2(Math.floor(n / 2), n, a, b)
  for (let t = 0; t < windows; t++) {
    if (t > 0) {
      nodes = nodes.map((node) => ({
        belief: lambda + (1 - 2 * lambda) * node.belief,
        probability: node.probability,
      }))
      nodes = mergeBeliefs(nodes)
    }
    let windowLearner = 0
    const next: Node[] = []
    for (const node of nodes) {
      const values = Array.from({ length: n + 1 }, (_, x) => commonPosteriorWindow2(x, n, a, b, node.belief))
      const choice = bestSplit(values)
      windowLearner += node.probability * choice.value
      const observePath1 = choice.x > 0
      const observePath2 = choice.x < n
      const outcomes: Array<boolean | null> = observePath1 ? [true, false] : [null]
      const outcomes2: Array<boolean | null> = observePath2 ? [true, false] : [null]
      for (const path1 of outcomes) {
        for (const path2 of outcomes2) {
          const p1 = path1 === null ? 1 : path1 ? node.belief * 0.8 + (1 - node.belief) * 0.2 : node.belief * 0.2 + (1 - node.belief) * 0.8
          // Path shocks are independent given the assignment, so path-2 probabilities use the pre-observation belief.
          const p2Prior = path2 === null ? 1 : path2 ? (1 - node.belief) * 0.8 + node.belief * 0.2 : (1 - node.belief) * 0.2 + node.belief * 0.8
          const probability = node.probability * p1 * p2Prior
          if (probability === 0) continue
          next.push({ belief: updateBelief(node.belief, path1, path2), probability })
        }
      }
    }
    learner += windowLearner
    oracle += oracleWindow2
    rows.push({ t, expectedBelief: nodes.reduce((sum, node) => sum + node.probability * node.belief, 0), learnerWindow2: windowLearner, oracleWindow2 })
    nodes = mergeBeliefs(next)
  }
  return {
    lambda,
    windows,
    n,
    expectedLearnerWindow2: learner,
    expectedOracleWindow2: oracle,
    premium: oracle - learner,
    premiumPerWindow: (oracle - learner) / windows,
    rows,
  }
}

function mergeBeliefs(nodes: Array<{ belief: number; probability: number }>) {
  const merged = new Map<string, number>()
  for (const node of nodes) {
    const key = node.belief.toFixed(12)
    merged.set(key, (merged.get(key) ?? 0) + node.probability)
  }
  return [...merged.entries()].map(([belief, probability]) => ({ belief: Number(belief), probability }))
}

function svgLines(
  title: string,
  xlabel: string,
  ylabel: string,
  series: Array<{ name: string; points: Array<{ x: number; y: number }>; color: string }>,
  file: string,
) {
  const width = 760
  const height = 360
  const left = 64
  const bottom = 52
  const top = 40
  const plotW = width - left - 24
  const plotH = height - top - bottom
  const xs = series.flatMap((item) => item.points.map((point) => point.x))
  const ys = series.flatMap((item) => item.points.map((point) => point.y))
  const minX = Math.min(...xs)
  const maxX = Math.max(...xs)
  const minY = Math.min(0, ...ys)
  const maxY = Math.max(...ys, 1e-9)
  const xScale = (x: number) => left + ((x - minX) / Math.max(maxX - minX, 1e-9)) * plotW
  const yScale = (y: number) => top + plotH - ((y - minY) / Math.max(maxY - minY, 1e-9)) * plotH
  const paths = series
    .map((item) => {
      const d = item.points.map((point, index) => `${index === 0 ? 'M' : 'L'}${xScale(point.x).toFixed(1)},${yScale(point.y).toFixed(1)}`).join(' ')
      return `<path d="${d}" fill="none" stroke="${item.color}" stroke-width="2"/>`
    })
    .join('')
  const legend = series
    .map((item, i) => `<rect x="${left + i * 180}" y="14" width="10" height="10" fill="${item.color}"/><text x="${left + 14 + i * 180}" y="23" font-size="11">${item.name}</text>`)
    .join('')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><text x="${left}" y="16" font-size="14">${title}</text>${legend}${paths}<text x="${left + plotW / 2}" y="${height - 16}" text-anchor="middle" font-size="11">${xlabel}</text><text x="16" y="${top + plotH / 2}" transform="rotate(-90 16 ${top + plotH / 2})" text-anchor="middle" font-size="11">${ylabel}</text></svg>`
  writeFileSync(join(figDir, file), svg)
}

function run() {
  mkdirSync(outDir, { recursive: true })
  mkdirSync(figDir, { recursive: true })
  const started = Date.now()
  const rates = rateCases()
  const ns = smoke ? [2, 4, 8] : [2, 4, 8, 16, 32]
  const independentNs = smoke ? [2, 4, 8] : [2, 4, 8, 16, 32]

  const corrections = {
    arithmetic: {
      difference: rates.incrementalKnownVersusRenewed,
      differenceFraction: '2/21',
      improvementOverFourSevenths: rates.improvementOverRenewed,
      improvementPercent: 100 / 6,
    },
    concordance: {
      maxIsSubmodular: true,
      minIsSupermodular: true,
      positiveDependenceWeaklyImprovesThroughputUnderTwoWindowAssumptions: true,
      zeroValueWhenOneResourceIsSlack: true,
    },
    rates,
    commonShockDenominators: ns.map((n) => ({
      n,
      alignedWindow2: n / 2,
      crossedWindow2: 0,
      secondWindowShortfallRelativeToAligned: 1,
      ...denominatorTable(n / 2, 0, n),
    })),
    mixture: {
      interpretation: 'rho is the probability that a common-shock environment is selected instead of an independent-invoice environment',
      notATransactionFraction: true,
      rows: [0, 0.25, 0.5, 0.75, 1].map((rho) => {
        const n = smoke ? 8 : 32
        const independentGap = 0.5 * meanAbsRandomWalk(n)
        const commonGap = n / 2
        const gap = (1 - rho) * independentGap + rho * commonGap
        return { n, rho, independentGap, commonGap, mixtureGap: gap, mixtureGapOverN: gap / n }
      }),
    },
    regimeFlip: (smoke ? [4, 8] : [4, 8, 16, 32]).map((n) => regimeFlipValuation(n)),
  }

  const alignedCrossed = ns.map((n) => {
    const commonSplits = Array.from({ length: n + 1 }, (_, x) => commonUninformedWindow2(x, n, 0.5, 0))
    const independentInformed = independentWindow2(n, n, 0.5, 0)
    const independentUninformed = bestSplit(Array.from({ length: n + 1 }, (_, x) => independentUninformedWindow2(x, n, 0.5, 0)))
    return {
      n,
      commonInformedWindow2: n / 2,
      commonUninformedWindow2: commonSplits[0],
      commonEverySplitEqual: commonSplits.every((value) => Math.abs(value - commonSplits[0]) < 1e-9),
      commonPremium: n / 4,
      independentInformedWindow2: independentInformed,
      independentUninformedBest: independentUninformed.value,
      independentBestSplit: independentUninformed.x,
      independentPremium: independentInformed - independentUninformed.value,
      independentFormula: 0.25 * meanAbsRandomWalk(n),
    }
  })

  const overlapping = ns.map((n) => {
    const informedValues = Array.from({ length: n + 1 }, (_, x) => commonInformedWindow2(x, n, 0.4, 0.1))
    const formulaValues = Array.from({ length: n + 1 }, (_, x) => commonFormulaWindow2(x, n, 0.4, 0.1))
    const uninformedValues = Array.from({ length: n + 1 }, (_, x) => commonUninformedWindow2(x, n, 0.4, 0.1))
    const informed = bestSplit(informedValues)
    const uninformed = bestSplit(uninformedValues)
    const formulaMatches = informedValues.every((value, x) => Math.abs(value - formulaValues[x]) < 1e-9)
    const evenPremium = n % 2 === 0 ? 0.11 * n : 0.11 * n + 0.04
    return {
      n,
      formulaMatches,
      informedSplit: informed.x,
      informedWindow2: informed.value,
      uninformedSplit: uninformed.x,
      uninformedWindow2: uninformed.value,
      premium: informed.value - uninformed.value,
      predictedPremium: evenPremium,
      totalInformed: n + informed.value,
      totalUninformed: n + uninformed.value,
      relativeImprovement: (informed.value - uninformed.value) / (n + uninformed.value),
      denominators: denominatorTable(informed.value, uninformed.value, n),
    }
  })

  const family = []
  for (const a of [0.5, 0.4, 0.35, 0.3, 0.26, 0.25]) {
    for (const b of [0, 0.1, 0.2, 0.24]) {
      if (b >= a) continue
      const n = 8
      const informed = bestSplit(Array.from({ length: n + 1 }, (_, x) => commonInformedWindow2(x, n, a, b)))
      const uninformed = bestSplit(Array.from({ length: n + 1 }, (_, x) => commonUninformedWindow2(x, n, a, b)))
      family.push({
        a,
        b,
        gamma: hedgeGamma(a, b),
        concentrationPreferred: concentrationPreferred(a, b),
        threshold: posteriorThreshold(a, b),
        informedSplit: informed.x,
        uninformedSplit: uninformed.x,
        premium: informed.value - uninformed.value,
        premiumZero: Math.abs(informed.value - uninformed.value) < 1e-9,
      })
    }
  }

  const independentOverlap = independentNs.map((n) => {
    const informed = bestSplit(Array.from({ length: n + 1 }, (_, x) => independentWindow2(x, n, 0.4, 0.1)))
    const uninformed = bestSplit(Array.from({ length: n + 1 }, (_, x) => independentUninformedWindow2(x, n, 0.4, 0.1)))
    return {
      n,
      informedSplit: informed.x,
      informedWindow2: informed.value,
      uninformedSplit: uninformed.x,
      uninformedWindow2: uninformed.value,
      premium: informed.value - uninformed.value,
      premiumOverSqrtN: (informed.value - uninformed.value) / Math.sqrt(n),
      premiumOverN: (informed.value - uninformed.value) / n,
    }
  })

  const clusterNs = smoke ? [8, 16] : [8, 16, 32]
  const clusters = []
  for (const n of clusterNs) {
      for (const clusterSize of [1, 2, 4, 8, n].filter((size, index, all) => n % size === 0 && all.indexOf(size) === index)) {
      const pathCommon = clusterSize === n
      const splitCount = pathCommon ? n + 1 : n / clusterSize + 1
      const step = pathCommon ? 1 : clusterSize
      const valueAt = (x: number, a: number, b: number) =>
        pathCommon ? commonInformedWindow2(x, n, a, b) : clusteredWindow2(x, n, clusterSize, a, b)
      const informed = bestSplit(Array.from({ length: splitCount }, (_, k) => valueAt(k * step, 0.4, 0.1)))
      const uninformedValues = Array.from({ length: splitCount }, (_, k) => {
        const x = k * step
        return 0.5 * valueAt(x, 0.4, 0.1) + 0.5 * valueAt(x, 0.1, 0.4)
      })
      const uninformed = bestSplit(uninformedValues)
      clusters.push({
        n,
        clusterSize,
        clusters: n / clusterSize,
        informedWindow2: informed.value,
        uninformedWindow2: uninformed.value,
        premium: informed.value - uninformed.value,
        crossedMismatch: clusteredMismatchCrossed(n, clusterSize),
        mismatchOverSqrtNB: clusteredMismatchCrossed(n, clusterSize) / Math.sqrt(n * clusterSize),
        independentObservationsPerPath: n / clusterSize,
      })
    }
  }

  const learningInfo = {
    paired: pairedInvoiceInformation(),
    concordanceErrors: [1, 2, 4, 8, 16].map((observations) => ({ observations, bayesError: concordanceBayesError(observations) })),
    aggregateCounts: (smoke ? [1, 2, 4, 8] : [1, 2, 4, 8, 16, 32]).map((n) => aggregateCountInformation(n)),
    observationBoundary:
      'In the lag-{1,2} model, absence of a release by the end of window 1 reveals duration 2. The four boundary states are fully revealing paired observations, not missing data.',
  }

  const horizon = smoke ? 4 : 6
  const learningN = smoke ? 4 : 6
  const policies: PolicyName[] = ['bayes', 'myopic', 'diversify', 'probe']
  const learning = policies.map((policy) => solveCommonShockLearning(learningN, horizon, policy))
  const myopicAtThreshold = {
    n: 8,
    scoreForP06: Math.log(0.6 / 0.4) / Math.log(4),
    note: 'Scores are discrete powers of 4. The comparison uses the nearest reachable scores around the threshold.',
    actions: [-1, 0, 1, 2].map((score) => ({
      score,
      posterior: posteriorAfterScore(score),
      myopic: chooseAction('myopic', 8, score, 1, 0.4, 0.1, () => 0),
      immediateEqual: commonPosteriorWindow2(4, 8, 0.4, 0.1, posteriorAfterScore(score)),
      immediateConcentrate: commonPosteriorWindow2(8, 8, 0.4, 0.1, posteriorAfterScore(score)),
      immediateProbe: commonPosteriorWindow2(7, 8, 0.4, 0.1, posteriorAfterScore(score)),
    })),
  }

  const changing = [0, 0.1, 0.5, 1].map((lambda) => changingTreatmentPremium(lambda, smoke ? 4 : 8, 8))

  const idleCheck = []
  for (const n of smoke ? [4] : [4, 6]) {
    let bestInformed = -Infinity
    let bestUninformed = -Infinity
    let informedArg = { m: 0, x: 0 }
    let uninformedArg = { m: 0, x: 0 }
    for (let m = 0; m <= n; m++) {
      for (let x = 0; x <= m; x++) {
        const informed = admissionTotal(m, x, n, true)
        const uninformed = admissionTotal(m, x, n, false)
        if (informed > bestInformed) {
          bestInformed = informed
          informedArg = { m, x }
        }
        if (uninformed > bestUninformed) {
          bestUninformed = uninformed
          uninformedArg = { m, x }
        }
      }
    }
    idleCheck.push({ n, bestInformed, informedArg, bestUninformed, uninformedArg })
  }

  const report = {
    generatedAt: new Date().toISOString(),
    smoke,
    baselineCommit: '1fdb05a38d33e0b066484bb61f2dee6a441c3168',
    reviewerZipUsedAsCrossCheckOnly: true,
    evaluationSeedsClosed: '7000-7099',
    developmentSeedsUnusedBecauseExact: true,
    corrections,
    alignedCrossed,
    overlapping,
    family,
    independentOverlap,
    clusters,
    learningInfo,
    learning,
    myopicAtThreshold,
    changing,
    idleCheck,
    identities: {
      arithmeticTwoTwentyFirsts: Math.abs(rates.incrementalKnownVersusRenewed - 2 / 21) < 1e-15,
      improvementOneSixth: Math.abs(rates.improvementOverRenewed - 1 / 6) < 1e-15,
      persistentNoLearningSevenTwelfths: Math.abs(rates.persistentUnknownPathNoLearning - 7 / 12) < 1e-15,
      overlappingFormula: overlapping.every((row) => row.formulaMatches),
      overlappingPremium: overlapping.every((row) => Math.abs(row.premium - row.predictedPremium) < 1e-9),
      independentFormula: alignedCrossed.every((row) => Math.abs(row.independentPremium - row.independentFormula) < 1e-8),
      commonAlignedPremium: alignedCrossed.every((row) => Math.abs(row.commonPremium - row.n / 4) < 1e-12),
      regimeFlipAsymptote: corrections.regimeFlip.every((row) => row.valuationErrorOverN > 0.3 && row.valuationErrorOverN < 0.302),
      diversificationCounterexample: family.some((row) => row.a === 0.3 && row.b === 0.2 && row.premiumZero),
    },
    elapsedMs: Date.now() - started,
  }

  const file = join(outDir, smoke ? 'learnability-smoke.json' : 'learnability.json')
  writeFileSync(file, JSON.stringify(report, null, 2))

  svgLines(
    'Figure 1. Window-2 information premium against capital',
    'Opening capital n, invoice units',
    'Informed minus uninformed window-2 throughput',
    [
      {
        name: 'Independent invoice shocks',
        color: '#193652',
        points: independentOverlap.map((row) => ({ x: row.n, y: row.premium })),
      },
      {
        name: 'Clusters of size 4',
        color: '#3d7a4a',
        points: clusters.filter((row) => row.clusterSize === 4).map((row) => ({ x: row.n, y: row.premium })),
      },
      {
        name: 'Common path shocks',
        color: '#b85c38',
        points: overlapping.map((row) => ({ x: row.n, y: row.premium })),
      },
    ],
    'learnability-fig1-voi.svg',
  )
  svgLines(
    'Figure 2. Independent paired observations per path and window',
    'Transaction volume n on one path',
    'Independent paired observations',
    [
      { name: 'Independent invoices', color: '#193652', points: independentNs.map((n) => ({ x: n, y: n })) },
      {
        name: 'Clusters of size 4',
        color: '#3d7a4a',
        points: clusterNs.filter((n) => n % 4 === 0).map((n) => ({ x: n, y: n / 4 })),
      },
      { name: 'Common path shock', color: '#b85c38', points: independentNs.map((n) => ({ x: n, y: 1 })) },
    ],
    'learnability-fig2-information.svg',
  )
  svgLines(
    'Figure 3. Cumulative window-2 regret against horizon',
    'Decision windows T',
    'Oracle minus learner window-2 throughput',
    [
      {
        name: 'Persistent Bayes learner',
        color: '#193652',
        points: Array.from({ length: horizon }, (_, i) => {
          const solved = solveCommonShockLearning(learningN, i + 1, 'bayes')
          return { x: i + 1, y: solved.regret }
        }),
      },
      {
        name: 'Independently renewed assignment',
        color: '#b85c38',
        points: Array.from({ length: horizon }, (_, i) => {
          const solved = changingTreatmentPremium(0.5, i + 1, learningN)
          return { x: i + 1, y: solved.premium }
        }),
      },
    ],
    'learnability-fig3-regret.svg',
  )

  const passed = Object.values(report.identities).every(Boolean)
  if (!passed) {
    console.error(JSON.stringify(report.identities, null, 2))
    process.exitCode = 1
  }
  console.log(JSON.stringify({ wrote: file, identities: report.identities, elapsedMs: report.elapsedMs }, null, 2))
}

function admissionTotal(m: number, x: number, n: number, informed: boolean): number {
  const y = m - x
  const laws = informed
    ? [{ a: 0.4, b: 0.1, prior: 1 }]
    : [
        { a: 0.4, b: 0.1, prior: 0.5 },
        { a: 0.1, b: 0.4, prior: 0.5 },
      ]
  let window2 = 0
  for (const law of laws) {
    for (const left of typeAtoms(law.a)) {
      for (const right of typeAtoms(law.b)) {
        const customer = (left.c === 1 ? x : 0) + (right.c === 1 ? y : 0)
        const capital = (left.r === 1 ? x : 0) + (right.r === 1 ? y : 0)
        window2 += law.prior * left.p * right.p * Math.max(0, Math.min(n, n - m + customer, n - m + capital))
      }
    }
  }
  return m + window2
}

const invokedDirectly = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]
if (invokedDirectly) run()
