/**
 * Hybrid shadow readiness: constrained independent instances, runtime
 * distributions, concurrent and bounded-resource runs.
 *
 *   pnpm exec tsx scripts/research-hybrid-shadow-readiness.ts
 */
import { defaultBeliefConfig, filterCapacityBelief, regimeAwareDelivery, type PathSpec } from '../functions/src/engine/belief/capacityBelief'
import { allocateObligation, type RouterPath } from '../functions/src/engine/allocation/correlatedRouter'
import {
  clearHybridShadowLog,
  readHybridShadowStats,
  runHybridShadow,
  setHybridShadowSwitchForResearch,
} from '../functions/src/engine/allocation/hybridShadow'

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

function specsOf(n: number, seed: number): PathSpec[] {
  const rng = mulberry32(seed)
  return Array.from({ length: n }, (_, i) => ({
    id: `p${i}`,
    groupId: i % 3 === 0 ? 'bank-a' : i % 3 === 1 ? 'bank-b' : 'rail',
    mu: Math.log(18 + rng() * 70),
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
function beliefOf(specs: PathSpec[], seed: number, particles = 80) {
  return filterCapacityBelief(specs, [], 0, { ...defaultBeliefConfig(seed), particleCount: particles })
}

function fineGrid2(specs: PathSpec[], caps: Record<string, number>, placed: number, seed: number) {
  const belief = beliefOf(specs, seed)
  const cap0 = caps[specs[0]!.id] || 0
  const cap1 = caps[specs[1]!.id] || 0
  const lo = Math.max(0, placed - cap1)
  const hi = Math.min(placed, cap0)
  let best = 0
  if (hi + 1e-9 < lo) return 0
  const steps = 80
  for (let i = 0; i <= steps; i++) {
    const a = lo + ((hi - lo) * i) / steps
    const b = placed - a
    best = Math.max(best, regimeAwareDelivery(belief, specs, { [specs[0]!.id]: a, [specs[1]!.id]: b }))
  }
  return best
}

function fineGrid3(specs: PathSpec[], caps: Record<string, number>, placed: number, seed: number) {
  const belief = beliefOf(specs, seed)
  const cap0 = caps[specs[0]!.id] || 0
  const cap1 = caps[specs[1]!.id] || 0
  const cap2 = caps[specs[2]!.id] || 0
  let best = 0
  const steps = 40
  for (let i = 0; i <= steps; i++) {
    const a = Math.min(placed, cap0) * (i / steps)
    for (let j = 0; j <= steps; j++) {
      const b = Math.min(placed - a, cap1) * (j / steps)
      const c = placed - a - b
      if (c < -1e-9 || c - cap2 > 1e-9) continue
      best = Math.max(
        best,
        regimeAwareDelivery(belief, specs, { [specs[0]!.id]: a, [specs[1]!.id]: b, [specs[2]!.id]: Math.max(0, c) })
      )
    }
  }
  return best
}

function feasible(amounts: Array<{ pathId: string; amount: number }>, obligation: number, caps: Record<string, number>, free: number) {
  const placed = amounts.reduce((sum, row) => sum + row.amount, 0)
  if (placed - obligation > 1e-6) return false
  if (placed - free > 1e-6) return false
  return amounts.every((row) => row.amount <= (caps[row.pathId] ?? obligation) + 1e-6)
}

async function main() {
write('Hybrid shadow readiness. Kill switch remains closed outside this research process.')
setHybridShadowSwitchForResearch({ enabled: true, kill: false })
clearHybridShadowLog()

write('\nIndependently solved constrained instances')
write('n | seed | hybrid | reference | regret | feasible | certificate')
let violations = 0
let worst = 0
for (let seed = 1; seed <= 24; seed++) {
  const n = seed % 3 === 0 ? 3 : 2
  const specs = specsOf(n, 300 + seed)
  const rng = mulberry32(400 + seed)
  const obligation = 12 + rng() * 16
  const free = Math.max(6, obligation * (0.55 + rng() * 0.35))
  const caps = Object.fromEntries(specs.map((spec, index) => [spec.id, 4 + rng() * (6 + index)]))
  const hybrid = allocateObligation({
    obligation,
    paths: pathsOf(specs),
    freeByAccount: { zar: free },
    caps,
    belief: beliefOf(specs, 300 + seed),
    pathSpecs: specs,
    grid: 1,
    residualMode: 'hybrid',
    rng: () => 0.2,
  })
  const reference = n === 2 ? fineGrid2(specs, caps, hybrid.placed, 300 + seed) : fineGrid3(specs, caps, hybrid.placed, 300 + seed)
  const regret = Math.max(0, reference - hybrid.deliveryProbability)
  worst = Math.max(worst, regret)
  const ok = feasible(hybrid.amounts, obligation, caps, free)
  if (!ok) violations += 1
  write(
    `${n} | ${seed} | ${hybrid.deliveryProbability.toFixed(4)} | ${reference.toFixed(4)} | ${regret.toFixed(4)} | ${ok} | ${hybrid.certificateKind}`
  )
}
write(`feasibility violations=${violations} worst hybrid regret vs independent grid=${worst.toFixed(4)}`)

write('\nRuntime distribution, 60 repeats, 8-path representative')
const specs = specsOf(8, 11)
const paths = pathsOf(specs)
const belief = beliefOf(specs, 11, 120)
const caps = Object.fromEntries(specs.map((spec) => [spec.id, 8000]))
const times: number[] = []
for (let i = 0; i < 60; i++) {
  const t0 = process.hrtime.bigint()
  allocateObligation({
    obligation: 22000,
    paths,
    freeByAccount: { zar: 22000 },
    caps,
    belief,
    pathSpecs: specs,
    grid: 2500,
    residualMode: 'hybrid',
    rng: () => 0.2,
  })
  times.push(Number(process.hrtime.bigint() - t0) / 1e6)
}
write(`p50=${percentile(times, 50).toFixed(1)} p95=${percentile(times, 95).toFixed(1)} p99=${percentile(times, 99).toFixed(1)} max=${Math.max(...times).toFixed(1)}`)

write('\nConcurrent shadow workloads')
const { spawn } = await import('node:child_process')
const started = Date.now()
const concurrent = await Promise.all(
  Array.from({ length: 4 }, () => {
    return new Promise<{ ok: boolean; ms: number; certificate: string }>((resolve, reject) => {
      const child = spawn('pnpm', ['exec', 'tsx', 'scripts/research-hybrid-worker.ts'], {
        cwd: process.cwd(),
        stdio: ['ignore', 'pipe', 'pipe'],
      })
      let out = ''
      child.stdout.on('data', (chunk) => {
        out += String(chunk)
      })
      child.on('error', reject)
      child.on('close', (code) => {
        if (code !== 0) {
          reject(new Error(`worker exit ${code}`))
          return
        }
        const parsed = JSON.parse(out) as { ms: number; certificate: string }
        resolve({ ok: true, ms: parsed.ms, certificate: parsed.certificate })
      })
    })
  })
)
write(
  `concurrent 4 processes | wall ${Date.now() - started} ms | ok ${concurrent.filter((row) => row.ok).length} | each-ms ${concurrent.map((row) => row.ms).join(',')} | certificates ${concurrent.map((row) => row.certificate).join(',')}`
)

write('\nBounded resources: particle cap and path limit')
setHybridShadowSwitchForResearch({ maxPaths: 4 })
const rejected = runHybridShadow({
  capturedAt: '2026-12-13T09:00:00.000Z',
  obligation: 22000,
  paths,
  freeByAccount: { zar: 22000 },
  caps,
  belief,
  pathSpecs: specs,
  grid: 2500,
  liveAmounts: [],
})
write(`path-limit reject | ok=${rejected.ok} error=${rejected.error} certificate=${rejected.certificateKind}`)
setHybridShadowSwitchForResearch({ maxPaths: 8, kill: true, enabled: false })
const killed = runHybridShadow({
  capturedAt: '2026-12-13T09:00:00.000Z',
  obligation: 22,
  paths: paths.slice(0, 2),
  freeByAccount: { zar: 22 },
  caps: { p0: 22, p1: 22 },
  belief: beliefOf(specs.slice(0, 2), 3, 20),
  pathSpecs: specs.slice(0, 2),
  grid: 5,
  liveAmounts: [],
})
write(`kill switch | ok=${killed.ok} error=${killed.error} certificate=${killed.certificateKind}`)
write(`stats ${JSON.stringify(readHybridShadowStats())}`)
write('Restricted and unavailable certificates stay explicit. No production collection.')
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
