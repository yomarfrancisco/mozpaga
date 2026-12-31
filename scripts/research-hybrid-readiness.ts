/**
 * Hybrid allocator readiness: latency, correctness, regret, scaling.
 *
 *   pnpm exec tsx scripts/research-hybrid-readiness.ts
 */
import { defaultBeliefConfig, filterCapacityBelief, regimeAwareDelivery, type PathSpec } from '../functions/src/engine/belief/capacityBelief'
import {
  allocateObligation,
  type ResidualMode,
  type RouterPath,
} from '../functions/src/engine/allocation/correlatedRouter'

const MODES: ResidualMode[] = ['last', 'symmetric', 'split', 'hybrid']

function write(line: string) {
  process.stdout.write(`${line}\n`)
}
function mulberry32(seed: number) {
  let t = seed >>> 0
  return () => {
    t += 0x6d2b79f5
    let r = Math.imul(t ^ (t >>> 15), 1 | t)
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r)
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}
function percentile(values: number[], p: number) {
  const sorted = [...values].sort((a, b) => a - b)
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1))
  return sorted[index]!
}

function specsOf(n: number, seed: number, scale = 1): PathSpec[] {
  const rng = mulberry32(seed)
  return Array.from({ length: n }, (_, i) => ({
    id: `p${i}`,
    groupId: i % 3 === 0 ? 'bank-a' : i % 3 === 1 ? 'bank-b' : 'rail',
    mu: Math.log((18 + rng() * 70) * scale),
    rho: 0.85,
    sigma: 0.06,
    zeta: [0, -0.1, -0.22],
  }))
}

function pathsOf(specs: PathSpec[], shared = false): RouterPath[] {
  return specs.map((spec, index) => ({
    id: spec.id,
    accountId: 'zar',
    currency: 'ZAR',
    capGroup: spec.id,
    capGroups: shared && index < 3 ? ['shared-fx'] : undefined,
    fee: 0,
  }))
}

function beliefOf(specs: PathSpec[], seed: number) {
  return filterCapacityBelief(specs, [], 0, { ...defaultBeliefConfig(seed), particleCount: 120 })
}

function alloc(input: {
  specs: PathSpec[]
  paths: RouterPath[]
  obligation: number
  caps: Record<string, number>
  free: number
  mode: ResidualMode
  seed: number
  grid?: number
}) {
  return allocateObligation({
    obligation: input.obligation,
    paths: input.paths,
    freeByAccount: { zar: input.free },
    caps: input.caps,
    belief: beliefOf(input.specs, input.seed),
    pathSpecs: input.specs,
    grid: input.grid ?? 5,
    residualMode: input.mode,
    rng: () => 0.2,
  })
}

function feasible(amounts: Array<{ pathId: string; amount: number }>, obligation: number, caps: Record<string, number>, free: number) {
  const placed = amounts.reduce((sum, row) => sum + row.amount, 0)
  if (placed - obligation > 1e-6) return false
  if (placed - free > 1e-6) return false
  return amounts.every((row) => row.amount <= (caps[row.pathId] ?? obligation) + 1e-6)
}

function fineGrid2(specs: PathSpec[], caps: Record<string, number>, placed: number, seed: number) {
  const belief = beliefOf(specs, seed)
  let best = 0
  for (let a = 0; a <= placed + 1e-9; a += 0.25) {
    const b = placed - a
    if (a - (caps[specs[0]!.id] || 0) > 1e-9) continue
    if (b - (caps[specs[1]!.id] || 0) > 1e-9) continue
    const value = regimeAwareDelivery(belief, specs, { [specs[0]!.id]: a, [specs[1]!.id]: b })
    if (value > best) best = value
  }
  return best
}

write('Hybrid readiness. Remainder-split and fine-grid remain research references.')

const representative = { n: 8, obligation: 22000, free: 22000, cap: 8000, seed: 11, grid: 2500 }
const adverse = { n: 8, obligation: 24000, free: 18000, cap: 3500, seed: 29, grid: 2500 }

for (const [name, cfg] of [
  ['representative-8', representative],
  ['adverse-8', adverse],
] as const) {
  write(`\nLatency ${name}`)
  write('mode | p50 ms | p95 ms | p99 ms | max ms | feasible | delivery')
  const specs = specsOf(cfg.n, cfg.seed, 500)
  const paths = pathsOf(specs)
  const caps = Object.fromEntries(specs.map((spec) => [spec.id, cfg.cap]))
  for (const mode of MODES) {
    const times: number[] = []
    let last = alloc({ specs, paths, obligation: cfg.obligation, caps, free: cfg.free, mode, seed: cfg.seed, grid: cfg.grid })
    for (let i = 0; i < 20; i++) {
      const t0 = process.hrtime.bigint()
      last = alloc({ specs, paths, obligation: cfg.obligation, caps, free: cfg.free, mode, seed: cfg.seed, grid: cfg.grid })
      times.push(Number(process.hrtime.bigint() - t0) / 1e6)
    }
    write(
      `${mode} | ${percentile(times, 50).toFixed(1)} | ${percentile(times, 95).toFixed(1)} | ${percentile(times, 99).toFixed(1)} | ${Math.max(...times).toFixed(1)} | ${feasible(last.amounts, cfg.obligation, caps, cfg.free)} | ${last.deliveryProbability.toExponential(3)} | placed=${last.placed}`
    )
  }
}

write('\nTwo-path independent fine-grid comparison')
write('case | hybrid | fine-grid | regret | feasible')
const twoSpecs = specsOf(2, 5)
const twoCases = [
  { obligation: 22, caps: { p0: 11, p1: 11 }, free: 22 },
  { obligation: 22, caps: { p0: 11, p1: 20 }, free: 22 },
  { obligation: 22.5, caps: { p0: 15, p1: 15 }, free: 22.5 },
  { obligation: 22, caps: { p0: 8, p1: 8 }, free: 16 },
]
for (const row of twoCases) {
  const hybrid = alloc({
    specs: twoSpecs,
    paths: pathsOf(twoSpecs),
    obligation: row.obligation,
    caps: row.caps,
    free: row.free,
    mode: 'hybrid',
    seed: 5,
  })
  const exact = fineGrid2(twoSpecs, row.caps, hybrid.placed, 5)
  write(
    `${JSON.stringify(row)} | ${hybrid.amounts.map((item) => `${item.pathId}:${item.amount}`).join('+')} p=${hybrid.deliveryProbability.toFixed(4)} | ${exact.toFixed(4)} | ${(exact - hybrid.deliveryProbability).toFixed(4)} | ${feasible(hybrid.amounts, row.obligation, row.caps, row.free)}`
  )
}

write('\nIndependently generated constrained instances')
write('n | seed | hybrid | best-found | regret | feasible | perm-stable | shared | fractional')
let violations = 0
let worstRegret = 0
let permFails = 0
for (let seed = 1; seed <= 24; seed++) {
  const n = seed % 3 === 0 ? 8 : seed % 2 === 0 ? 3 : 2
  const specs = specsOf(n, 100 + seed)
  const rng = mulberry32(200 + seed)
  const obligation = 10 + rng() * 20
  const free = obligation * (0.6 + rng() * 0.4)
  const caps = Object.fromEntries(specs.map((spec) => [spec.id, 3 + rng() * 12]))
  const shared = seed % 4 === 0
  const paths = pathsOf(specs, shared)
  if (shared) caps['shared-fx'] = 8 + rng() * 6
  const hybrid = alloc({ specs, paths, obligation, caps, free, mode: 'hybrid', seed: 100 + seed })
  const others = MODES.map((mode) => alloc({ specs, paths, obligation, caps, free, mode, seed: 100 + seed }))
  const best = Math.max(...others.map((row) => row.deliveryProbability))
  const regret = Math.max(0, best - hybrid.deliveryProbability)
  worstRegret = Math.max(worstRegret, regret)
  const ok = feasible(hybrid.amounts, obligation, caps, free)
  if (!ok) violations += 1
  const reversed = alloc({
    specs,
    paths: [...paths].reverse(),
    obligation,
    caps,
    free,
    mode: 'hybrid',
    seed: 100 + seed,
  })
  const permStable = Math.abs(reversed.deliveryProbability - hybrid.deliveryProbability) < 1e-9
  if (!permStable) permFails += 1
  write(
    `${n} | ${seed} | ${hybrid.deliveryProbability.toFixed(4)} | ${best.toFixed(4)} | ${regret.toFixed(4)} | ${ok} | ${permStable} | ${shared} | ${Math.abs(obligation - Math.round(obligation)) > 1e-9}`
  )
}

write(`\nfeasibility violations=${violations} permutation fails=${permFails} worst hybrid regret vs best found=${worstRegret.toFixed(4)}`)
write('Active-set enumeration scales as 2^n - 1 supports: 8 paths = 255, 12 paths = 4095, 16 paths = 65535.')
write('Each support seeds several fills and a local refine. Beyond 8 paths, exhaustive support enumeration is the bottleneck.')
write('Remainder-split is exact only for pathCount <= 3; at 8 paths it falls back to symmetric remainders.')
