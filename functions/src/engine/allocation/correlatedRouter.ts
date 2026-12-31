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

export type ResidualMode = 'last' | 'symmetric' | 'split' | 'hybrid'

export type CertificateKind =
  | 'restricted-candidate-set'
  | 'full-feasible-loose'
  | 'unavailable'
  | 'proposition-2'

export type AllocationCertificate = {
  version: 1
  kind: CertificateKind
  scope: AllocationResult['certificateScope']
  available: boolean
  /** Restricted candidate-set gap, full-feasible gap, or null when unavailable. */
  gap: number | null
  restrictedGap: number | null
  fullFeasibleUpperGap: number | null
}

export type AllocationResult = {
  obligation: number
  residual: number
  placed: number
  amounts: PathAmount[]
  deliveryProbability: number
  /** Gap over the enumerated candidate set only. Not a Proposition 2 bound on F_t. */
  optimalityGap: number
  certificateScope: 'enumerated-last' | 'enumerated-symmetric' | 'enumerated-split' | 'enumerated-hybrid' | 'fallback-only'
  certificateAvailable: boolean
  /** Restricted candidate-set gap, or null when no certificate is available. */
  reportedOptimalityGap: number | null
  certificateKind: CertificateKind
  /** Valid but typically loose upper bound on log P* - log P(chosen) over the full feasible set. */
  fullFeasibleUpperGap: number
  /** Additive versioned certificate. Existing numeric fields stay in place. */
  certificate: AllocationCertificate
  allocationSource: 'enumeration' | 'fallback'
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

function splitSignature(paths: RouterPath[], split: number[]): string {
  const used = paths
    .map((path, index) => ({ id: path.id, amount: split[index] || 0 }))
    .filter((row) => row.amount > 1e-9)
    .sort((a, b) => a.id.localeCompare(b.id))
  return `${used.length}|${used.map((row) => `${row.id}:${row.amount.toFixed(6)}`).join('|')}`
}

function enumerateSplits(pathCount: number, total: number, grid: number): number[][] {
  return enumerateSplitsWithResidual(pathCount, total, grid, pathCount - 1)
}

function enumerateSplitsWithResidual(
  pathCount: number,
  total: number,
  grid: number,
  residualIndex: number
): number[][] {
  const out: number[][] = []
  const current = Array(pathCount).fill(0)
  const walk = (index: number, left: number) => {
    if (index === pathCount) {
      if (left >= -1e-9) {
        current[residualIndex] = Math.max(0, left)
        out.push(current.slice())
      }
      return
    }
    if (index === residualIndex) {
      walk(index + 1, left)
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

/** Experimental: every path may receive the non-grid remainder. Live routing does not use this. */
export function enumerateSymmetricSplits(pathCount: number, total: number, grid: number): number[][] {
  const seen = new Set<string>()
  const out: number[][] = []
  for (let residualIndex = 0; residualIndex < pathCount; residualIndex++) {
    for (const split of enumerateSplitsWithResidual(pathCount, total, grid, residualIndex)) {
      const key = split.map((amount) => amount.toFixed(6)).join('|')
      if (seen.has(key)) continue
      seen.add(key)
      out.push(split)
    }
  }
  return out
}

function remainderPrecision(total: number, grid: number): number {
  const integral = (value: number) => Math.abs(value - Math.round(value)) < 1e-9
  return integral(total) && integral(grid) ? 1 : 0.01
}

function combinationCount(units: number, pathCount: number): number {
  if (units < 0 || pathCount <= 0) return 0
  const n = units + pathCount - 1
  const k = Math.min(units, pathCount - 1)
  let value = 1
  for (let i = 1; i <= k; i++) {
    value = (value * (n - k + i)) / i
    if (value > 1_000_000) return value
  }
  return value
}

function pushUnique(out: number[][], seen: Set<string>, split: number[]): void {
  const key = split.map((amount) => amount.toFixed(6)).join('|')
  if (seen.has(key)) return
  seen.add(key)
  out.push(split.slice())
}

function nonGridRemainder(amount: number, grid: number): number {
  if (!(amount > 0) || !(grid > 0)) return 0
  const steps = Math.floor((amount + 1e-9) / grid)
  return Math.max(0, amount - steps * grid)
}

/**
 * Experimental remainder-split search.
 * Starts from symmetric one-path remainders, then divides that leftover across
 * other paths. This stays tractable at the live 8-path shortlist.
 * Live routing does not use this.
 */
export function enumerateRemainderSplits(
  pathCount: number,
  total: number,
  grid: number,
  precision = remainderPrecision(total, grid)
): number[][] {
  if (pathCount <= 0) return []
  const seen = new Set<string>()
  const out: number[][] = []
  const base = enumerateSymmetricSplits(pathCount, total, grid)
  for (const split of base) pushUnique(out, seen, split)
  if (pathCount > 3) return out
  for (const split of base) {
    const residualIndex = split.findIndex((amount) => nonGridRemainder(amount, grid) > 1e-9)
    if (residualIndex < 0) continue
    const leftover = nonGridRemainder(split[residualIndex]!, grid)
    const step = pathCount <= 3 ? Math.max(precision, leftover / 32) : Math.max(precision, leftover / 8)
    const units = Math.max(0, Math.round(leftover / step))
    if (units <= 1) continue
    if (pathCount <= 3 && combinationCount(units, pathCount) <= 4000) {
      const current = split.slice()
      const baseAmount = split.map((amount, index) => (index === residualIndex ? amount - leftover : amount))
      const walk = (index: number, leftUnits: number) => {
        if (index === pathCount) {
          if (leftUnits === 0) pushUnique(out, seen, current)
          return
        }
        for (let take = 0; take <= leftUnits; take++) {
          current[index] = baseAmount[index]! + take * step
          walk(index + 1, leftUnits - take)
        }
        current[index] = split[index]!
      }
      walk(0, units)
      continue
    }
    for (let other = 0; other < pathCount; other++) {
      if (other === residualIndex) continue
      for (let take = 1; take < units; take++) {
        const next = split.slice()
        next[residualIndex]! -= take * step
        next[other]! += take * step
        if (next[residualIndex]! >= -1e-9) pushUnique(out, seen, next)
      }
    }
  }
  return out
}

function pathSlack(
  path: RouterPath,
  amount: number,
  split: number[],
  paths: RouterPath[],
  freeByAccount: Record<string, number>,
  caps: Record<string, number>
): number {
  const accountUsed = paths.reduce((sum, item, index) => sum + (item.accountId === path.accountId ? split[index]! : 0), 0)
  let slack = (freeByAccount[path.accountId] || 0) - accountUsed
  for (const group of pathCapGroups(path)) {
    const used = paths.reduce((sum, item, index) => sum + (pathCapGroups(item).includes(group) ? split[index]! : 0), 0)
    slack = Math.min(slack, (caps[group] ?? Number.POSITIVE_INFINITY) - used)
  }
  return Math.max(0, slack)
}

function expandRemainderNeighbors(split: number[], grid: number, precision: number): number[][] {
  const residualIndex = split.findIndex((amount) => nonGridRemainder(amount, grid) > 1e-9)
  if (residualIndex < 0) return []
  const leftover = nonGridRemainder(split[residualIndex]!, grid)
  const step = Math.max(precision, leftover / 8)
  const units = Math.max(0, Math.round(leftover / step))
  const out: number[][] = []
  for (let other = 0; other < split.length; other++) {
    if (other === residualIndex) continue
    for (let take = 1; take < units; take++) {
      const next = split.slice()
      next[residualIndex]! -= take * step
      next[other]! += take * step
      if (next[residualIndex]! >= -1e-9) out.push(next)
    }
  }
  return out
}

function snapSplitToCaps(
  split: number[],
  paths: RouterPath[],
  freeByAccount: Record<string, number>,
  caps: Record<string, number>
): number[][] {
  const out: number[][] = []
  for (let target = 0; target < paths.length; target++) {
    const next = split.slice()
    let need = pathSlack(paths[target]!, next[target]!, next, paths, freeByAccount, caps)
    if (!(need > 1e-9)) continue
    for (let donor = 0; donor < paths.length && need > 1e-9; donor++) {
      if (donor === target || !(next[donor]! > 0)) continue
      const take = Math.min(need, next[donor]!)
      next[donor]! -= take
      next[target]! += take
      need -= take
    }
    if (need <= 1e-6) out.push(next)
  }
  return out
}

function rotateFill(
  total: number,
  paths: RouterPath[],
  freeByAccount: Record<string, number>,
  caps: Record<string, number>,
  start: number
): number[] {
  const rotated = paths.map((_, index) => paths[(start + index) % paths.length]!)
  const filled = capAwareFill(total, rotated, freeByAccount, caps)
  const amounts = paths.map(() => 0)
  rotated.forEach((_, index) => {
    amounts[(start + index) % paths.length] = filled[index] || 0
  })
  return amounts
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

/**
 * Valid upper bound on Ut over the full feasible set.
 * Uses omega <= (1-eps)*theta and ignores capacity tails, so the bound is loose.
 * Proposition 2 requires Ut = max_m sup_{q in F_t} sum log omega, which this is not.
 */
function fullFeasibleUpperGap(
  belief: BeliefView,
  paths: RouterPath[],
  freeByAccount: Record<string, number>,
  caps: Record<string, number>,
  placed: number,
  chosenLog: number
): number {
  if (!(placed > 0) || !paths.length) return Math.max(0, -chosenLog)
  let bestUt = Number.NEGATIVE_INFINITY
  const limit = 1 << paths.length
  for (let mask = 1; mask < limit; mask++) {
    const active = paths.map(() => 0)
    let members = 0
    for (let i = 0; i < paths.length; i++) {
      if (mask & (1 << i)) {
        active[i] = 1
        members += 1
      }
    }
    if (!members) continue
    const subset = paths.filter((_, index) => active[index])
    if (smallestResidual(placed, subset, freeByAccount, caps) > 1e-6) continue
    for (let regime = 0; regime < 3; regime++) {
      let sum = 0
      for (let i = 0; i < paths.length; i++) {
        if (!active[i]) continue
        const row = belief.paths.find((path) => path.pathId === paths[i]!.id)
        const ceiling = Math.max(1e-12, (1 - (row?.epsilon || 0)) * (row?.theta[regime] || 1e-12))
        sum += Math.log(ceiling)
      }
      if (sum > bestUt) bestUt = sum
    }
  }
  if (!Number.isFinite(bestUt)) bestUt = 0
  return Math.max(0, bestUt - chosenLog)
}

function amountsOf(paths: RouterPath[], split: number[]): Record<string, number> {
  const amounts: Record<string, number> = {}
  paths.forEach((path, index) => {
    amounts[path.id] = split[index] || 0
  })
  return amounts
}

function pathUpperBound(
  path: RouterPath,
  placed: number,
  freeByAccount: Record<string, number>,
  caps: Record<string, number>
): number {
  let bound = Math.min(placed, freeByAccount[path.accountId] || 0)
  for (const group of pathCapGroups(path)) {
    bound = Math.min(bound, caps[group] ?? placed)
  }
  return Math.max(0, bound)
}

function projectActiveSet(
  raw: number[],
  active: boolean[],
  placed: number,
  paths: RouterPath[],
  freeByAccount: Record<string, number>,
  caps: Record<string, number>
): number[] | null {
  const split = raw.map((amount, index) => (active[index] ? Math.max(0, amount) : 0))
  for (let i = 0; i < paths.length; i++) {
    if (!active[i]) continue
    split[i] = Math.min(split[i]!, pathUpperBound(paths[i]!, placed, freeByAccount, caps))
  }
  let sum = split.reduce((total, amount) => total + amount, 0)
  if (sum > placed + 1e-9) {
    const scale = placed / sum
    for (let i = 0; i < split.length; i++) split[i]! *= scale
    sum = placed
  }
  let left = placed - sum
  let guard = 0
  while (left > 1e-8 && guard++ < 32) {
    let moved = 0
    for (let i = 0; i < paths.length && left > 1e-8; i++) {
      if (!active[i]) continue
      const room = Math.min(left, pathSlack(paths[i]!, split[i]!, split, paths, freeByAccount, caps))
      if (!(room > 1e-9)) continue
      split[i]! += room
      left -= room
      moved += room
    }
    if (!(moved > 1e-9)) break
  }
  if (left > 1e-6) return null
  if (!feasible(split, paths, freeByAccount, caps)) return null
  if (split.some((amount, index) => active[index] && !(amount > 1e-9))) return null
  return split
}

function refineActiveSet(
  start: number[],
  active: boolean[],
  placed: number,
  paths: RouterPath[],
  freeByAccount: Record<string, number>,
  caps: Record<string, number>,
  score: (split: number[]) => number,
  grid: number
): number[] {
  let current = start
  let best = score(current)
  const steps = [Math.max(grid, placed / 8), Math.max(1, grid / 2), 1, 0.25]
  for (const step of steps) {
    let improved = true
    let guard = 0
    while (improved && guard++ < 80) {
      improved = false
      for (let donor = 0; donor < paths.length; donor++) {
        if (!active[donor] || !(current[donor]! > step + 1e-9)) continue
        for (let target = 0; target < paths.length; target++) {
          if (donor === target || !active[target]) continue
          const next = current.slice()
          next[donor]! -= step
          next[target]! += step
          const projected = projectActiveSet(next, active, placed, paths, freeByAccount, caps)
          if (!projected) continue
          const value = score(projected)
          if (value > best + 1e-12) {
            current = projected
            best = value
            improved = true
          }
        }
      }
    }
  }
  return current
}

/**
 * Experimental active-set search.
 * Enumerates supports, seeds cap-aware fills, then refines the actual
 * regime-aware objective. Live routing does not use this.
 */
export function searchActiveSetAllocations(input: {
  placed: number
  paths: RouterPath[]
  freeByAccount: Record<string, number>
  caps: Record<string, number>
  belief: BeliefView
  pathSpecs: PathSpec[]
  grid: number
}): number[][] {
  const { placed, paths } = input
  if (!(placed > 0) || !paths.length) return []
  const cache = new Map<string, number>()
  const score = (split: number[]) => {
    const key = split.map((amount) => amount.toFixed(6)).join('|')
    const hit = cache.get(key)
    if (hit != null) return hit
    const value = deliveryOf(input.belief, input.pathSpecs, amountsOf(paths, split))
    cache.set(key, value)
    return value
  }
  const seen = new Set<string>()
  const out: number[][] = []
  const consider = (split: number[] | null) => {
    if (!split) return
    const key = split.map((amount) => amount.toFixed(6)).join('|')
    if (seen.has(key)) return
    seen.add(key)
    out.push(split)
  }
  const limit = 1 << paths.length
  for (let mask = 1; mask < limit; mask++) {
    const active = paths.map((_, index) => Boolean(mask & (1 << index)))
    const subset = paths.filter((_, index) => active[index])
    if (smallestResidual(placed, subset, input.freeByAccount, input.caps) > 1e-6) continue
    const seeds: number[][] = []
    for (let start = 0; start < paths.length; start++) {
      if (!active[start]) continue
      const filled = rotateFill(placed, paths, input.freeByAccount, input.caps, start).map((amount, index) =>
        active[index] ? amount : 0
      )
      const projected = projectActiveSet(filled, active, placed, paths, input.freeByAccount, input.caps)
      if (projected) seeds.push(projected)
    }
    const equal = paths.map((_, index) => (active[index] ? placed / subset.length : 0))
    const equalProjected = projectActiveSet(equal, active, placed, paths, input.freeByAccount, input.caps)
    if (equalProjected) seeds.push(equalProjected)
    for (let i = 0; i < paths.length; i++) {
      if (!active[i]) continue
      const capSeed = paths.map(() => 0)
      capSeed[i] = Math.min(placed, pathUpperBound(paths[i]!, placed, input.freeByAccount, input.caps))
      const projected = projectActiveSet(capSeed, active, placed, paths, input.freeByAccount, input.caps)
      if (projected) seeds.push(projected)
    }
    for (const seed of seeds) {
      consider(seed)
      consider(refineActiveSet(seed, active, placed, paths, input.freeByAccount, input.caps, score, input.grid))
    }
  }
  return out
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
  /** Experimental. Default last-path remainder preserves live routing. */
  residualMode?: ResidualMode
  /** Experimental recovery-aware score. Live routing does not pass this. */
  recoveryHoursByPath?: Record<string, number>
  recoveryWeight?: number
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
  const mode: ResidualMode = input.residualMode || 'last'
  const enumerated =
    mode === 'hybrid'
      ? searchActiveSetAllocations({
          placed,
          paths: input.paths,
          freeByAccount: input.freeByAccount,
          caps: input.caps,
          belief: input.belief,
          pathSpecs: input.pathSpecs,
          grid: input.grid,
        })
      : mode === 'split'
        ? enumerateRemainderSplits(input.paths.length, placed, input.grid)
        : mode === 'symmetric'
          ? enumerateSymmetricSplits(input.paths.length, placed, input.grid)
          : enumerateSplits(input.paths.length, placed, input.grid)
  if ((mode === 'split' || mode === 'hybrid') && placed > 0) {
    if (input.paths.length <= 3) {
      const snapped: number[][] = []
      for (const split of enumerated) {
        for (const next of snapSplitToCaps(split, input.paths, input.freeByAccount, input.caps)) snapped.push(next)
      }
      for (const next of snapped) enumerated.push(next)
    }
    for (let start = 0; start < input.paths.length; start++) {
      enumerated.push(rotateFill(placed, input.paths, input.freeByAccount, input.caps, start))
    }
  }
  let splits = enumerated.filter((split) =>
    feasible(split, input.paths, input.freeByAccount, input.caps)
  )
  if (mode === 'split' && input.paths.length > 3 && placed > 0) {
    const precision = remainderPrecision(placed, input.grid)
    const ranked = splits
      .map((split) => {
        const amounts: Record<string, number> = {}
        input.paths.forEach((path, index) => {
          amounts[path.id] = split[index]!
        })
        return { split, value: deliveryOf(input.belief, input.pathSpecs, amounts) }
      })
      .sort((a, b) => b.value - a.value)
      .slice(0, 64)
    const extra: number[][] = []
    for (const row of ranked) {
      for (const next of expandRemainderNeighbors(row.split, input.grid, precision)) extra.push(next)
      for (const next of snapSplitToCaps(row.split, input.paths, input.freeByAccount, input.caps)) extra.push(next)
    }
    splits = [...splits, ...extra.filter((split) => feasible(split, input.paths, input.freeByAccount, input.caps))]
  }
  let bestSplit = input.paths.map(() => 0)
  let bestValue = -1
  for (const split of splits) {
    const amounts: Record<string, number> = {}
    input.paths.forEach((path, index) => {
      amounts[path.id] = split[index]
    })
    if (input.paths.some((path, index) => split[index] > 0 && onTime(path.id) <= 0)) continue
    const speedWeight = input.paths.reduce((product, path, index) => (split[index] > 0 ? product * onTime(path.id) : product), 1)
    const recoveryHours = input.paths.reduce((sum, path, index) => {
      if (!(split[index] > 0)) return sum
      return sum + (input.recoveryHoursByPath?.[path.id] ?? 12) * split[index]
    }, 0)
    const placedAmount = split.reduce((sum, amount) => sum + amount, 0)
    const meanRecovery = placedAmount > 0 ? recoveryHours / placedAmount : 12
    const recoveryFactor =
      input.recoveryWeight && input.recoveryWeight > 0 ? 1 / (1 + input.recoveryWeight * (meanRecovery / 18)) : 1
    const value = deliveryOf(input.belief, input.pathSpecs, amounts) * speedWeight * recoveryFactor
    const betterTie =
      (mode === 'symmetric' || mode === 'split' || mode === 'hybrid') &&
      Math.abs(value - bestValue) <= 1e-12 &&
      splitSignature(input.paths, split) < splitSignature(input.paths, bestSplit)
    if (value > bestValue + 1e-12 || betterTie) {
      bestValue = value
      bestSplit = split
    }
  }
  let allocationSource: 'enumeration' | 'fallback' = 'enumeration'
  if (bestValue < 0 && placed > 0) {
    allocationSource = 'fallback'
    const blocked = input.paths.map((path, index) =>
      onTime(path.id) > 0 ? path : { ...path, id: `${path.id}-blocked-${index}` }
    )
    const fills =
      mode === 'split' || mode === 'hybrid'
        ? blocked.map((_, start) => rotateFill(placed, blocked, input.freeByAccount, input.caps, start))
        : [capAwareFill(placed, blocked, input.freeByAccount, input.caps)]
    for (const filled of fills) {
      const amounts: Record<string, number> = {}
      input.paths.forEach((path, index) => {
        amounts[path.id] = onTime(path.id) > 0 ? filled[index] : 0
      })
      const value = deliveryOf(input.belief, input.pathSpecs, amounts)
      const split = input.paths.map((path, index) => amounts[path.id] || 0)
      const betterTie =
        (mode === 'split' || mode === 'hybrid') &&
        Math.abs(value - bestValue) <= 1e-12 &&
        splitSignature(input.paths, split) < splitSignature(input.paths, bestSplit)
      if (value > bestValue + 1e-12 || betterTie) {
        bestValue = value
        bestSplit = split
      }
    }
  }
  const amounts = input.paths
    .map((path, index) => ({ pathId: path.id, amount: bestSplit[index] }))
    .filter((row) => row.amount > 0)
  const chosenLog = Math.log(Math.max(1e-12, bestValue))
  const certificateAvailable = splits.length > 0
  const gap = certificateAvailable ? certificate(input.belief, input.pathSpecs, input.paths, splits, chosenLog) : 0
  const reportedOptimalityGap = certificateAvailable ? gap : null
  const certificateKind: CertificateKind = certificateAvailable ? 'restricted-candidate-set' : 'unavailable'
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
    certificateScope: !certificateAvailable
      ? 'fallback-only'
      : mode === 'hybrid'
        ? 'enumerated-hybrid'
        : mode === 'split'
          ? 'enumerated-split'
          : mode === 'symmetric'
            ? 'enumerated-symmetric'
            : 'enumerated-last',
    certificateAvailable,
    reportedOptimalityGap,
    certificateKind,
    fullFeasibleUpperGap: fullFeasibleUpperGap(
      input.belief,
      input.paths,
      input.freeByAccount,
      input.caps,
      placed,
      chosenLog
    ),
    certificate: {
      version: 1,
      kind: certificateKind,
      scope: !certificateAvailable
        ? 'fallback-only'
        : mode === 'hybrid'
          ? 'enumerated-hybrid'
          : mode === 'split'
            ? 'enumerated-split'
            : mode === 'symmetric'
              ? 'enumerated-symmetric'
              : 'enumerated-last',
      available: certificateAvailable,
      gap: reportedOptimalityGap,
      restrictedGap: reportedOptimalityGap,
      fullFeasibleUpperGap: fullFeasibleUpperGap(
        input.belief,
        input.paths,
        input.freeByAccount,
        input.caps,
        placed,
        chosenLog
      ),
    },
    allocationSource,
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
