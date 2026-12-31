/**
 * Profile last-path vs remainder-split search.
 * Live routing is not changed. Untouched evaluation seeds are not used.
 *
 *   pnpm exec tsx scripts/research-allocator-profile.ts
 */
import { defaultBeliefConfig, filterCapacityBelief, regimeAwareDelivery, type PathSpec } from '../functions/src/engine/belief/capacityBelief'
import {
  allocateObligation,
  enumerateRemainderSplits,
  enumerateSymmetricSplits,
  type ResidualMode,
  type RouterPath,
} from '../functions/src/engine/allocation/correlatedRouter'

function write(line: string) {
  process.stdout.write(`${line}\n`)
}

function beliefOf(specs: PathSpec[], particleCount = 160) {
  return filterCapacityBelief(specs, [], 0, { ...defaultBeliefConfig(7), particleCount })
}

function key(split: number[]) {
  return split.map((amount) => amount.toFixed(6)).join('|')
}

function uniqueCount(splits: number[][]) {
  return new Set(splits.map(key)).size
}

function eightPath() {
  const specs: PathSpec[] = Array.from({ length: 8 }, (_, i) => ({
    id: `p${i}`,
    groupId: i < 2 ? 'bank-a' : i < 5 ? 'bank-b' : 'rail',
    mu: Math.log(40_000 - i * 2_000),
    rho: 0.85,
    sigma: 0.06,
    zeta: [0, -0.1, -0.22],
  }))
  const paths: RouterPath[] = specs.map((spec, i) => ({
    id: spec.id,
    accountId: 'zar',
    currency: 'ZAR',
    capGroup: i < 2 ? 'bank-a' : i < 5 ? 'bank-b' : 'rail',
    fee: 0,
  }))
  return { specs, paths, belief: beliefOf(specs, 160) }
}

function lastSplits(pathCount: number, total: number, grid: number): number[][] {
  const out: number[][] = []
  const current = Array(pathCount).fill(0)
  const walk = (index: number, left: number) => {
    if (index === pathCount) {
      if (left >= -1e-9) {
        current[pathCount - 1] = Math.max(0, left)
        out.push(current.slice())
      }
      return
    }
    if (index === pathCount - 1) {
      walk(index + 1, left)
      return
    }
    for (let amount = 0; amount <= left + 1e-9; amount += grid) {
      current[index] = amount
      walk(index + 1, left - amount)
    }
  }
  walk(0, total)
  return out
}

function percentile(values: number[], p: number) {
  const sorted = [...values].sort((a, b) => a - b)
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1))
  return sorted[index] || 0
}

const { specs, paths, belief } = eightPath()

write('=== candidate generation, 8 paths ===')
for (const [obligation, grid] of [
  [4000, 500],
  [22000, 2500],
  [24000, 2500],
] as Array<[number, number]>) {
  const tLast = process.hrtime.bigint()
  const last = lastSplits(8, obligation, grid)
  const lastMs = Number(process.hrtime.bigint() - tLast) / 1e6
  const tSym = process.hrtime.bigint()
  const symmetric = enumerateSymmetricSplits(8, obligation, grid)
  const symMs = Number(process.hrtime.bigint() - tSym) / 1e6
  const tSplit = process.hrtime.bigint()
  const split = enumerateRemainderSplits(8, obligation, grid)
  const splitMs = Number(process.hrtime.bigint() - tSplit) / 1e6
  write(
    `obligation=${obligation} grid=${grid} last=${last.length} unique=${uniqueCount(last)} ${lastMs.toFixed(1)}ms | symmetric generated-unique=${symmetric.length} ${symMs.toFixed(1)}ms | remainder=${split.length} unique=${uniqueCount(split)} ${splitMs.toFixed(1)}ms | remainder/last=${(split.length / Math.max(1, last.length)).toFixed(2)}`
  )
}

write('\n=== delivery evaluation cost ===')
{
  const amounts: Record<string, number> = {}
  paths.forEach((path, index) => {
    amounts[path.id] = index < 2 ? 1000 : 0
  })
  const n = 2000
  const t0 = process.hrtime.bigint()
  for (let i = 0; i < n; i++) regimeAwareDelivery(belief, specs, amounts)
  const ms = Number(process.hrtime.bigint() - t0) / 1e6
  write(`regimeAwareDelivery x${n}: ${ms.toFixed(1)}ms, ${(ms / n).toFixed(3)}ms each, particles=${belief.particles.length}`)
}

write('\n=== allocateObligation latency distribution, 20 repeats ===')
for (const [obligation, grid] of [
  [4000, 500],
  [22000, 2500],
  [24000, 2500],
] as Array<[number, number]>) {
  for (const mode of ['last', 'symmetric', 'split'] as ResidualMode[]) {
    const samples: number[] = []
    let heap = 0
    let lastResult = ''
    for (let i = 0; i < 20; i++) {
      const before = process.memoryUsage().heapUsed
      const t0 = process.hrtime.bigint()
      const result = allocateObligation({
        obligation,
        paths,
        freeByAccount: { zar: obligation },
        caps: { 'bank-a': obligation, 'bank-b': obligation, rail: obligation },
        belief,
        pathSpecs: specs,
        grid,
        residualMode: mode,
        rng: () => 0.2,
      })
      samples.push(Number(process.hrtime.bigint() - t0) / 1e6)
      heap = Math.max(heap, (process.memoryUsage().heapUsed - before) / 1e6)
      lastResult = `${result.amounts.map((row) => `${row.pathId}:${row.amount}`).join('+')} p=${result.deliveryProbability.toFixed(4)} src=${result.allocationSource} gap=${result.optimalityGap.toFixed(4)} avail=${result.certificateAvailable}`
    }
    write(
      `${mode} ${obligation}/${grid} p50=${percentile(samples, 50).toFixed(0)}ms p95=${percentile(samples, 95).toFixed(0)}ms min=${Math.min(...samples).toFixed(0)} max=${Math.max(...samples).toFixed(0)} heapDelta=${heap.toFixed(1)}MB ${lastResult}`
    )
  }
}

write('\n=== phase breakdown estimate for split 4000/500 ===')
{
  const last = lastSplits(8, 4000, 500)
  const symmetric = enumerateSymmetricSplits(8, 4000, 500)
  const tRank = process.hrtime.bigint()
  const ranked = symmetric.map((split) => {
    const amounts: Record<string, number> = {}
    paths.forEach((path, index) => {
      amounts[path.id] = split[index]!
    })
    return regimeAwareDelivery(belief, specs, amounts)
  })
  const rankMs = Number(process.hrtime.bigint() - tRank) / 1e6
  write(`last candidates=${last.length}; symmetric unique=${symmetric.length}; ranking all unique splits once=${rankMs.toFixed(0)}ms; best=${Math.max(...ranked).toFixed(4)}`)
  write('Split allocateObligation ranks every feasible split, then scores them again, then certificates over the same set. Last-path scores once and certificates once.')
}
