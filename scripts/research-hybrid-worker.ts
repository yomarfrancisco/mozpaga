import { defaultBeliefConfig, filterCapacityBelief, type PathSpec } from '../functions/src/engine/belief/capacityBelief'
import { allocateObligation, type RouterPath } from '../functions/src/engine/allocation/correlatedRouter'

function mulberry32(seed: number) {
  let t = seed >>> 0
  return () => {
    t += 0x6d2b79f5
    let r = Math.imul(t ^ (t >>> 15), 1 | t)
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r)
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}

const rng = mulberry32(11)
const specs: PathSpec[] = Array.from({ length: 8 }, (_, i) => ({
  id: `p${i}`,
  groupId: i % 3 === 0 ? 'bank-a' : i % 3 === 1 ? 'bank-b' : 'rail',
  mu: Math.log(18 + rng() * 70),
  rho: 0.85,
  sigma: 0.06,
  zeta: [0, -0.1, -0.22],
}))
const paths: RouterPath[] = specs.map((spec) => ({
  id: spec.id,
  accountId: 'zar',
  currency: 'ZAR',
  capGroup: spec.id,
  fee: 0,
}))
const belief = filterCapacityBelief(specs, [], 0, { ...defaultBeliefConfig(11), particleCount: 120 })
const t0 = Date.now()
const result = allocateObligation({
  obligation: 22000,
  paths,
  freeByAccount: { zar: 22000 },
  caps: Object.fromEntries(specs.map((spec) => [spec.id, 8000])),
  belief,
  pathSpecs: specs,
  grid: 2500,
  residualMode: 'hybrid',
  rng: () => 0.2,
})
process.stdout.write(JSON.stringify({ ms: Date.now() - t0, placed: result.placed, certificate: result.certificateKind }))
