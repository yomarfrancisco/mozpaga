/**
 * Live allocator resource safety. Does not change production behaviour.
 *
 *   pnpm exec tsx scripts/research-allocator-safety.ts
 */
import { defaultBeliefConfig, filterCapacityBelief, type PathSpec } from '../functions/src/engine/belief/capacityBelief'
import { allocateObligation, type RouterPath } from '../functions/src/engine/allocation/correlatedRouter'
import { LIVE_ACTIVE_PATHS } from '../functions/src/engine/liveEngine'

function write(line: string) {
  process.stdout.write(`${line}\n`)
}

function binom(n: number, k: number): number {
  if (k < 0 || k > n) return 0
  let out = 1
  for (let i = 1; i <= k; i++) out = (out * (n - k + i)) / i
  return Math.round(out)
}

/** Last-path enumeration walks pathCount-1 free dimensions. Count = C(steps + free, free). */
export function lastPathCandidateCount(pathCount: number, obligation: number, grid: number): number {
  if (pathCount <= 0 || !(grid > 0)) return 0
  const steps = Math.floor(obligation / grid + 1e-9)
  const free = pathCount - 1
  return binom(steps + free, free)
}

function liveGrid(deployable: number, tightestCap: number): number {
  return Math.max(1, Math.min(tightestCap, Math.max(500, Math.round(deployable / 8 / 500) * 500 || 500)))
}

function specsOf(n: number): PathSpec[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `p${i}`,
    groupId: i % 3 === 0 ? 'bank-a' : i % 3 === 1 ? 'bank-b' : 'rail',
    mu: Math.log(80),
    rho: 0.85,
    sigma: 0.06,
    zeta: [0, -0.1, -0.22],
  }))
}

write('Live allocator resource safety. Production behaviour unchanged.')
write(`LIVE_ACTIVE_PATHS=${LIVE_ACTIVE_PATHS}. Live residualMode omitted, so last-path enumeration is used.`)
write('No candidate cap, timeout, or memory guard exists inside allocateObligation.')

write('\nLive grid formula')
write('deployable | tightestCap | grid | 8-path last candidates | reachable')
const scenarios = [
  { deployable: 4000, tightestCap: 4000 },
  { deployable: 6000, tightestCap: 6000 },
  { deployable: 22000, tightestCap: 22000 },
  { deployable: 22000, tightestCap: 500 },
  { deployable: 100000, tightestCap: 500 },
  { deployable: 22000, tightestCap: 3000 },
  { deployable: 22000, tightestCap: 8000 },
]
for (const row of scenarios) {
  const grid = liveGrid(row.deployable, row.tightestCap)
  const count = lastPathCandidateCount(8, row.deployable, grid)
  write(`${row.deployable} | ${row.tightestCap} | ${grid} | ${count} | ${grid === 500 && count > 100000 ? 'yes-oom-risk' : 'bounded-or-smaller'}`)
}

write('\nPath-count sensitivity at grid 500')
write('paths | obligation | candidates')
for (const paths of [2, 3, 4, 5, 6, 7, 8]) {
  write(`${paths} | 22000 | ${lastPathCandidateCount(paths, 22000, 500)}`)
  write(`${paths} | 4000 | ${lastPathCandidateCount(paths, 4000, 500)}`)
}

write('\nSafe last-path probes. Dangerous counts are not allocated.')
const specs = specsOf(8)
const paths: RouterPath[] = specs.map((spec) => ({
  id: spec.id,
  accountId: 'zar',
  currency: 'ZAR',
  capGroup: spec.id,
  fee: 0,
}))
const belief = filterCapacityBelief(specs, [], 0, { ...defaultBeliefConfig(11), particleCount: 40 })
const probes = [
  { obligation: 4000, grid: 500, paths: 4 },
  { obligation: 4000, grid: 500, paths: 8 },
  { obligation: 8000, grid: 1000, paths: 8 },
  { obligation: 22000, grid: 2500, paths: 8 },
]
write('paths | obligation | grid | candidates | ms | placed | certificate')
for (const probe of probes) {
  const usedSpecs = specs.slice(0, probe.paths)
  const usedPaths = paths.slice(0, probe.paths)
  const count = lastPathCandidateCount(probe.paths, probe.obligation, probe.grid)
  if (count > 250000) {
    write(`${probe.paths} | ${probe.obligation} | ${probe.grid} | ${count} | skipped | skipped | skipped`)
    continue
  }
  const t0 = process.hrtime.bigint()
  const result = allocateObligation({
    obligation: probe.obligation,
    paths: usedPaths,
    freeByAccount: { zar: probe.obligation },
    caps: Object.fromEntries(usedSpecs.map((spec) => [spec.id, probe.obligation])),
    belief: filterCapacityBelief(usedSpecs, [], 0, { ...defaultBeliefConfig(11), particleCount: 40 }),
    pathSpecs: usedSpecs,
    grid: probe.grid,
    rng: () => 0.2,
  })
  const ms = Number(process.hrtime.bigint() - t0) / 1e6
  write(`${probe.paths} | ${probe.obligation} | ${probe.grid} | ${count} | ${ms.toFixed(1)} | ${result.placed} | ${result.certificateKind}`)
}

write('\nHybrid at the same live-scale sizes, including grid 500')
write('grid | ms | placed | certificate | candidates-hybrid-supports')
for (const grid of [500, 2500, 3000]) {
  const t0 = process.hrtime.bigint()
  const result = allocateObligation({
    obligation: 22000,
    paths,
    freeByAccount: { zar: 22000 },
    caps: Object.fromEntries(specs.map((spec) => [spec.id, 8000])),
    belief,
    pathSpecs: specs,
    grid,
    residualMode: 'hybrid',
    rng: () => 0.2,
  })
  const ms = Number(process.hrtime.bigint() - t0) / 1e6
  write(`${grid} | ${ms.toFixed(1)} | ${result.placed} | ${result.certificateKind} | 255`)
}

write('\nReachability notes')
write('legalPairs is the cartesian product of unfrozen cards and machines, then prunePaths keeps 8.')
write('Grid 500 is reachable when tightestCap <= 500, or when deployable is about 0-6000.')
write('SAC budgets and shared resource caps can pull tightestCap down while deployable stays large.')
write('Confirm-cycle Cloud Function memory is 512MB. Last-path 8-path grid-500 at obligation 22000 is about 99.6 million splits.')
