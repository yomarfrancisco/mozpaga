/**
 * Regime-aware allocation beside the current desk router.
 * Paper §2.3. Shadow only: this module does not write balances or send instructions.
 */

import { freeFloat, type LedgerBooks, type LedgerCurrency } from '../control/ledgers'
import {
  regimeAwareDelivery,
  tailFromParticles,
  type CapacityBelief,
  type PathSpec,
} from '../belief/capacityBelief'

export type RouterPath = {
  id: string
  accountId: string
  currency: LedgerCurrency
  capGroup: string | null
  /** Shared resources this path consumes, such as an issuer, card, acquirer or POS. */
  capGroups?: string[]
  fee: number
}

/** Controller budget plus every shared resource the path draws on. */
export function pathCapGroups(path: RouterPath): string[] {
  const groups: string[] = []
  if (path.capGroup) groups.push(path.capGroup)
  for (const group of path.capGroups || []) {
    if (group && !groups.includes(group)) groups.push(group)
  }
  return groups
}

export type PathAmount = { pathId: string; amount: number }

export type AllocationResult = {
  obligation: number
  residual: number
  placed: number
  amounts: PathAmount[]
  deliveryProbability: number
  optimalityGap: number
  probe: PathAmount | null
}

type BeliefView = CapacityBelief & {
  particles: Array<{ regime: number; xi: number[]; weight: number }>
}

type Edge = { to: number; rev: number; cap: number }

function erfApprox(x: number): number {
  const sign = x < 0 ? -1 : 1
  const a = Math.abs(x)
  const t = 1 / (1 + 0.3275911 * a)
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-a * a)
  return sign * y
}

function addEdge(graph: Edge[][], from: number, to: number, cap: number): void {
  graph[from].push({ to, rev: graph[to].length, cap })
  graph[to].push({ to: from, rev: graph[from].length - 1, cap: 0 })
}

function maxFlow(graph: Edge[][], source: number, sink: number): number {
  let flow = 0
  while (true) {
    const parent = Array(graph.length).fill(-1)
    const parentEdge = Array(graph.length).fill(-1)
    const queue = [source]
    parent[source] = source
    for (let i = 0; i < queue.length; i++) {
      const node = queue[i]
      for (let e = 0; e < graph[node].length; e++) {
        const edge = graph[node][e]
        if (parent[edge.to] === -1 && edge.cap > 1e-9) {
          parent[edge.to] = node
          parentEdge[edge.to] = e
          queue.push(edge.to)
        }
      }
    }
    if (parent[sink] === -1) break
    let add = Number.POSITIVE_INFINITY
    for (let node = sink; node !== source; node = parent[node]) {
      add = Math.min(add, graph[parent[node]][parentEdge[node]].cap)
    }
    for (let node = sink; node !== source; node = parent[node]) {
      const edge = graph[parent[node]][parentEdge[node]]
      edge.cap -= add
      graph[node][edge.rev].cap += add
    }
    flow += add
  }
  return flow
}

function overlappingCaps(paths: RouterPath[]): boolean {
  return paths.some((path) => pathCapGroups(path).length > 1)
}

/**
 * Maximum placeable amount when a path consumes several shared resources.
 * Paper eq. (5) is a packing LP; overlapping caps are not a single-group flow.
 */
function maxPlaceablePacking(
  obligation: number,
  paths: RouterPath[],
  freeByAccount: Record<string, number>,
  caps: Record<string, number>
): number {
  const n = paths.length
  if (!n || !(obligation > 0)) return 0
  const rows: number[][] = []
  const rhs: number[] = []
  for (const accountId of [...new Set(paths.map((path) => path.accountId))]) {
    rows.push(paths.map((path) => (path.accountId === accountId ? 1 : 0)))
    rhs.push(Math.max(0, freeByAccount[accountId] || 0))
  }
  for (const group of [...new Set(paths.flatMap(pathCapGroups))]) {
    rows.push(paths.map((path) => (pathCapGroups(path).includes(group) ? 1 : 0)))
    rhs.push(Math.max(0, caps[group] ?? obligation))
  }
  return Math.min(obligation, simplexMaxSum(rows, rhs, n))
}

/** Maximise Σ q_i subject to A q ≤ b and q ≥ 0. Bland's rule. */
function simplexMaxSum(A: number[][], b: number[], n: number): number {
  const m = A.length
  if (!n) return 0
  if (!m) return Number.POSITIVE_INFINITY
  const cols = n + m
  const tableau = Array.from({ length: m + 1 }, () => Array(cols + 1).fill(0))
  for (let i = 0; i < m; i++) {
    for (let j = 0; j < n; j++) tableau[i][j] = A[i][j]
    tableau[i][n + i] = 1
    tableau[i][cols] = Math.max(0, b[i])
  }
  for (let j = 0; j < n; j++) tableau[m][j] = -1
  const basis = Array.from({ length: m }, (_, i) => n + i)
  for (let step = 0; step < 10_000; step++) {
    let enter = -1
    for (let j = 0; j < cols; j++) {
      if (tableau[m][j] < -1e-12) {
        enter = j
        break
      }
    }
    if (enter < 0) break
    let leave = -1
    let best = Number.POSITIVE_INFINITY
    for (let i = 0; i < m; i++) {
      if (tableau[i][enter] <= 1e-12) continue
      const ratio = tableau[i][cols] / tableau[i][enter]
      if (ratio < best - 1e-12 || (Math.abs(ratio - best) <= 1e-12 && (leave < 0 || basis[i] < basis[leave]))) {
        best = ratio
        leave = i
      }
    }
    if (leave < 0) return Number.POSITIVE_INFINITY
    const pivot = tableau[leave][enter]
    for (let j = 0; j <= cols; j++) tableau[leave][j] /= pivot
    for (let i = 0; i <= m; i++) {
      if (i === leave) continue
      const factor = tableau[i][enter]
      if (Math.abs(factor) <= 1e-15) continue
      for (let j = 0; j <= cols; j++) tableau[i][j] -= factor * tableau[leave][j]
    }
    basis[leave] = enter
  }
  return Math.max(0, tableau[m][cols])
}

/** Smallest unplaced remainder: obligation minus the most that balances and caps can fund. */
export function smallestResidual(
  obligation: number,
  paths: RouterPath[],
  freeByAccount: Record<string, number>,
  caps: Record<string, number>
): number {
  if (overlappingCaps(paths)) {
    const placed = maxPlaceablePacking(obligation, paths, freeByAccount, caps)
    return Math.max(0, obligation - placed)
  }
  const accounts = [...new Set(paths.map((path) => path.accountId))]
  const groups = [...new Set(paths.flatMap(pathCapGroups))]
  const source = 0
  const accountOffset = 1
  const pathOffset = accountOffset + accounts.length
  const groupOffset = pathOffset + paths.length
  const sink = groupOffset + groups.length
  const graph: Edge[][] = Array.from({ length: sink + 1 }, () => [])
  const accountIndex = new Map(accounts.map((id, index) => [id, accountOffset + index]))
  const groupIndex = new Map(groups.map((id, index) => [id, groupOffset + index]))

  for (const accountId of accounts) {
    addEdge(graph, source, accountIndex.get(accountId)!, Math.max(0, freeByAccount[accountId] || 0))
  }
  paths.forEach((path, index) => {
    const pathNode = pathOffset + index
    const group = pathCapGroups(path)[0]
    addEdge(graph, accountIndex.get(path.accountId)!, pathNode, obligation)
    if (group) addEdge(graph, pathNode, groupIndex.get(group)!, obligation)
    else addEdge(graph, pathNode, sink, obligation)
  })
  for (const group of groups) {
    addEdge(graph, groupIndex.get(group)!, sink, Math.max(0, caps[group] ?? obligation))
  }
  const placed = Math.min(obligation, maxFlow(graph, source, sink))
  return Math.max(0, obligation - placed)
}

function omega(
  belief: BeliefView,
  pathSpecs: PathSpec[],
  pathId: string,
  amount: number,
  regime: number
): number {
  const row = belief.paths.find((path) => path.pathId === pathId)
  const index = pathSpecs.findIndex((path) => path.id === pathId)
  if (!row || index < 0 || !(amount > 0)) return amount > 0 ? 0 : 1
  const tail = tailFromParticles(belief.particles, index, amount, regime)
  return Math.max(1e-12, (1 - row.epsilon) * row.theta[regime] * tail)
}

function deliveryOf(belief: BeliefView, pathSpecs: PathSpec[], amounts: Record<string, number>): number {
  return regimeAwareDelivery(belief, pathSpecs, amounts)
}

function feasible(
  amounts: number[],
  paths: RouterPath[],
  freeByAccount: Record<string, number>,
  caps: Record<string, number>
): boolean {
  const byAccount: Record<string, number> = {}
  const byGroup: Record<string, number> = {}
  for (let i = 0; i < paths.length; i++) {
    const amount = amounts[i]
    if (amount < -1e-9) return false
    byAccount[paths[i].accountId] = (byAccount[paths[i].accountId] || 0) + amount
    for (const group of pathCapGroups(paths[i])) {
      byGroup[group] = (byGroup[group] || 0) + amount
    }
  }
  for (const [accountId, used] of Object.entries(byAccount)) {
    if (used - (freeByAccount[accountId] || 0) > 1e-6) return false
  }
  for (const [group, used] of Object.entries(byGroup)) {
    if (used - (caps[group] ?? Number.POSITIVE_INFINITY) > 1e-6) return false
  }
  return true
}

/** Place as much as the caps allow when the search grid cannot land on a feasible split. */
function capAwareFill(
  total: number,
  paths: RouterPath[],
  freeByAccount: Record<string, number>,
  caps: Record<string, number>
): number[] {
  const amounts = paths.map(() => 0)
  const usedAccount: Record<string, number> = {}
  const usedGroup: Record<string, number> = {}
  let left = total
  paths.forEach((path, index) => {
    if (!(left > 0)) return
    const accountLeft = (freeByAccount[path.accountId] || 0) - (usedAccount[path.accountId] || 0)
    let groupLeft = left
    for (const group of pathCapGroups(path)) {
      groupLeft = Math.min(groupLeft, (caps[group] ?? total) - (usedGroup[group] || 0))
    }
    const take = Math.max(0, Math.min(left, accountLeft, groupLeft))
    amounts[index] = take
    usedAccount[path.accountId] = (usedAccount[path.accountId] || 0) + take
    for (const group of pathCapGroups(path)) usedGroup[group] = (usedGroup[group] || 0) + take
    left -= take
  })
  return amounts
}

function enumerateSplits(pathCount: number, total: number, grid: number): number[][] {
  const out: number[][] = []
  const current = Array(pathCount).fill(0)
  const walk = (index: number, left: number) => {
    if (index === pathCount - 1) {
      if (left >= -1e-9) {
        current[index] = Math.max(0, left)
        out.push(current.slice())
      }
      return
    }
    for (let amount = 0; amount <= left + 1e-9; amount += grid) {
      current[index] = amount
      walk(index + 1, left - amount)
    }
  }
  if (pathCount === 0) return []
  walk(0, total)
  return out
}

function certificate(
  belief: BeliefView,
  pathSpecs: PathSpec[],
  paths: RouterPath[],
  splits: number[][],
  chosenLog: number
): number {
  let bestRegime = Number.NEGATIVE_INFINITY
  for (let regime = 0; regime < 3; regime++) {
    let best = Number.NEGATIVE_INFINITY
    for (const split of splits) {
      let sum = 0
      let used = false
      for (let i = 0; i < paths.length; i++) {
        if (!(split[i] > 0)) continue
        used = true
        sum += Math.log(omega(belief, pathSpecs, paths[i].id, split[i], regime))
      }
      if (!used) sum = 0
      if (sum > best) best = sum
    }
    if (best > bestRegime) bestRegime = best
  }
  return Math.max(0, bestRegime - chosenLog)
}

function sampleParticle(belief: BeliefView, rng: () => number) {
  let draw = rng()
  for (const particle of belief.particles) {
    draw -= particle.weight
    if (draw <= 0) return particle
  }
  return belief.particles[belief.particles.length - 1]
}

export function thompsonProbe(
  belief: BeliefView,
  pathSpecs: PathSpec[],
  paths: RouterPath[],
  freeByAccount: Record<string, number>,
  probeAmount: number,
  rng: () => number
): PathAmount | null {
  if (!(probeAmount > 0) || !paths.length) return null
  const particle = sampleParticle(belief, rng)
  let best: PathAmount | null = null
  let bestScore = -1
  for (let i = 0; i < paths.length; i++) {
    const path = paths[i]
    if ((freeByAccount[path.accountId] || 0) + 1e-9 < probeAmount) continue
    const index = pathSpecs.findIndex((spec) => spec.id === path.id)
    const capacity = index >= 0 ? Math.exp(particle.xi[index]) : 0
    const row = belief.paths.find((item) => item.pathId === path.id)
    const theta = row ? row.theta[particle.regime] : 0
    const score = capacity >= probeAmount ? theta : 0
    if (score > bestScore) {
      bestScore = score
      best = { pathId: path.id, amount: probeAmount }
    }
  }
  return best
}

export function allocateObligation(input: {
  obligation: number
  paths: RouterPath[]
  freeByAccount: Record<string, number>
  caps: Record<string, number>
  belief: BeliefView
  pathSpecs: PathSpec[]
  grid: number
  probeAmount?: number
  rng?: () => number
  /** Shadow only. Live routing does not pass this. */
  speedGate?: {
    hoursLeft: number
    minProbability: number
    routes: Array<{ pathId: string; meanHours: number; sdHours: number }>
  }
}): AllocationResult {
  const residual = smallestResidual(input.obligation, input.paths, input.freeByAccount, input.caps)
  const placed = Math.max(0, input.obligation - residual)
  const onTime = (pathId: string): number => {
    if (!input.speedGate) return 1
    const route = input.speedGate.routes.find((row) => row.pathId === pathId)
    if (!route) return 0
    const sd = Math.max(1, route.sdHours)
    const z = (input.speedGate.hoursLeft - route.meanHours) / sd
    const p = 0.5 * (1 + erfApprox(z / Math.SQRT2))
    return p >= input.speedGate.minProbability ? p : 0
  }
  const splits = enumerateSplits(input.paths.length, placed, input.grid).filter((split) =>
    feasible(split, input.paths, input.freeByAccount, input.caps)
  )
  let bestSplit = input.paths.map(() => 0)
  let bestValue = -1
  for (const split of splits) {
    const amounts: Record<string, number> = {}
    input.paths.forEach((path, index) => {
      amounts[path.id] = split[index]
    })
    if (input.paths.some((path, index) => split[index] > 0 && onTime(path.id) <= 0)) continue
    const speedWeight = input.paths.reduce((product, path, index) => (split[index] > 0 ? product * onTime(path.id) : product), 1)
    const value = deliveryOf(input.belief, input.pathSpecs, amounts) * speedWeight
    if (value > bestValue) {
      bestValue = value
      bestSplit = split
    }
  }
  if (bestValue < 0 && placed > 0) {
    const allowed = input.paths.map((path) => (onTime(path.id) > 0 ? path : { ...path, capGroup: path.capGroup }))
    const filled = capAwareFill(
      placed,
      input.paths.map((path, index) => (onTime(path.id) > 0 ? path : { ...path, id: `${path.id}-blocked-${index}` })),
      input.freeByAccount,
      input.caps
    )
    void allowed
    const amounts: Record<string, number> = {}
    input.paths.forEach((path, index) => {
      amounts[path.id] = onTime(path.id) > 0 ? filled[index] : 0
    })
    bestSplit = input.paths.map((path, index) => amounts[path.id] || 0)
    bestValue = deliveryOf(input.belief, input.pathSpecs, amounts)
  }
  const amounts = input.paths
    .map((path, index) => ({ pathId: path.id, amount: bestSplit[index] }))
    .filter((row) => row.amount > 0)
  const chosenLog = Math.log(Math.max(1e-12, bestValue))
  const gap = splits.length ? certificate(input.belief, input.pathSpecs, input.paths, splits, chosenLog) : 0
  const probe = thompsonProbe(
    input.belief,
    input.pathSpecs,
    input.paths,
    input.freeByAccount,
    input.probeAmount ?? input.grid,
    input.rng ?? Math.random
  )
  return {
    obligation: input.obligation,
    residual,
    placed,
    amounts,
    deliveryProbability: Math.max(0, bestValue),
    optimalityGap: gap,
    probe,
  }
}

/** Greedy stand-in for today's ranking: fill the single strongest path first. */
export function concentrateOnBestPath(input: {
  obligation: number
  paths: RouterPath[]
  freeByAccount: Record<string, number>
  caps: Record<string, number>
  belief: BeliefView
  pathSpecs: PathSpec[]
}): PathAmount[] {
  const ranked = input.paths
    .map((path) => {
      const row = input.belief.paths.find((item) => item.pathId === path.id)
      return { path, score: row ? row.meanCapacity * (1 - row.epsilon) : 0 }
    })
    .sort((a, b) => b.score - a.score)
  const usedAccount: Record<string, number> = {}
  const usedGroup: Record<string, number> = {}
  let left = input.obligation
  const amounts: PathAmount[] = []
  for (const { path } of ranked) {
    if (!(left > 0)) break
    const accountLeft = (input.freeByAccount[path.accountId] || 0) - (usedAccount[path.accountId] || 0)
    let groupLeft = input.obligation
    for (const group of pathCapGroups(path)) {
      groupLeft = Math.min(groupLeft, (input.caps[group] ?? input.obligation) - (usedGroup[group] || 0))
    }
    const take = Math.max(0, Math.min(left, accountLeft, groupLeft))
    if (!(take > 0)) continue
    amounts.push({ pathId: path.id, amount: take })
    usedAccount[path.accountId] = (usedAccount[path.accountId] || 0) + take
    for (const group of pathCapGroups(path)) {
      usedGroup[group] = (usedGroup[group] || 0) + take
    }
    left -= take
  }
  return amounts
}

export function freeFloatByAccount(books: LedgerBooks, currency: LedgerCurrency): Record<string, number> {
  const out: Record<string, number> = {}
  for (const row of freeFloat(books)) {
    if (row.currency !== currency) continue
    out[row.accountId] = row.free
  }
  return out
}

export function shadowCompare(input: {
  books: LedgerBooks
  currency: LedgerCurrency
  obligation: number
  paths: RouterPath[]
  caps: Record<string, number>
  belief: BeliefView
  pathSpecs: PathSpec[]
  grid: number
  current: PathAmount[]
}): {
  current: PathAmount[]
  proposed: AllocationResult
  differences: Array<{ pathId: string; current: number; proposed: number }>
} {
  const proposed = allocateObligation({
    obligation: input.obligation,
    paths: input.paths,
    freeByAccount: freeFloatByAccount(input.books, input.currency),
    caps: input.caps,
    belief: input.belief,
    pathSpecs: input.pathSpecs,
    grid: input.grid,
    rng: () => 0.5,
  })
  const ids = new Set([...input.current.map((row) => row.pathId), ...proposed.amounts.map((row) => row.pathId)])
  const differences = [...ids].map((pathId) => ({
    pathId,
    current: input.current.find((row) => row.pathId === pathId)?.amount || 0,
    proposed: proposed.amounts.find((row) => row.pathId === pathId)?.amount || 0,
  }))
  return { current: input.current, proposed, differences }
}
