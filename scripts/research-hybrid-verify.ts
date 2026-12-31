/**
 * Hybrid active-set search versus remainder-split and fine-grid references.
 *
 *   pnpm exec tsx scripts/research-hybrid-verify.ts
 */
import { defaultBeliefConfig, filterCapacityBelief, type PathSpec } from '../functions/src/engine/belief/capacityBelief'
import {
  allocateObligation,
  type ResidualMode,
  type RouterPath,
} from '../functions/src/engine/allocation/correlatedRouter'

function write(line: string) {
  process.stdout.write(`${line}\n`)
}

function beliefOf(specs: PathSpec[], particleCount = 200) {
  return filterCapacityBelief(specs, [], 0, { ...defaultBeliefConfig(7), particleCount })
}

function key(amounts: Array<{ pathId: string; amount: number }>) {
  return amounts.map((row) => `${row.pathId}:${Number(row.amount.toFixed(4))}`).sort().join('+') || 'none'
}

const unequalSpecs: PathSpec[] = [
  { id: 'strong', groupId: 'bank-a', mu: Math.log(200), rho: 0.85, sigma: 0.05, zeta: [0, -0.04, -0.08] },
  { id: 'weak', groupId: 'rail', mu: Math.log(18), rho: 0.8, sigma: 0.08, zeta: [0, -0.2, -0.4] },
]

function unequalPaths(order: [string, string]): RouterPath[] {
  return order.map((id) => ({ id, accountId: 'zar', currency: 'ZAR', capGroup: id, fee: 0 }))
}

function alloc(input: {
  order: [string, string]
  obligation: number
  caps: Record<string, number>
  grid: number
  mode: ResidualMode
  free?: number
}) {
  return allocateObligation({
    obligation: input.obligation,
    paths: unequalPaths(input.order),
    freeByAccount: { zar: input.free ?? input.obligation },
    caps: input.caps,
    belief: beliefOf(unequalSpecs),
    pathSpecs: unequalSpecs,
    grid: input.grid,
    residualMode: input.mode,
    rng: () => 0.2,
  })
}

write('=== two-path correctness ===')
const cases: Array<{ name: string; obligation: number; caps: Record<string, number>; free?: number; grid: number }> = [
  { name: 'dual 11/11', obligation: 22, caps: { strong: 11, weak: 11 }, grid: 5 },
  { name: 'unequal 11+20', obligation: 22, caps: { strong: 11, weak: 20 }, grid: 5 },
  { name: '15+15', obligation: 22, caps: { strong: 15, weak: 15 }, grid: 5 },
  { name: 'account 16', obligation: 22, caps: { strong: 11, weak: 11 }, free: 16, grid: 5 },
  { name: 'partial 8+8', obligation: 22, caps: { strong: 8, weak: 8 }, grid: 5 },
]
for (const row of cases) {
  write(`-- ${row.name}`)
  for (const order of [['strong', 'weak'], ['weak', 'strong']] as Array<[string, string]>) {
    const split = alloc({ ...row, order, mode: 'split' })
    const hybrid = alloc({ ...row, order, mode: 'hybrid' })
    const fine = alloc({ ...row, order, mode: 'split', grid: 1 })
    write(
      `${order.join('>')} split ${key(split.amounts)} p=${split.deliveryProbability.toFixed(4)} | hybrid ${key(hybrid.amounts)} p=${hybrid.deliveryProbability.toFixed(4)} gap=${hybrid.reportedOptimalityGap} kind=${hybrid.certificateKind} | fine ${key(fine.amounts)} p=${fine.deliveryProbability.toFixed(4)} | hybrid>=split ${hybrid.deliveryProbability + 1e-9 >= split.deliveryProbability} hybrid~fine ${Math.abs(hybrid.deliveryProbability - fine.deliveryProbability) < 1e-4}`
    )
  }
}

write('\n=== fallback certificate reporting ===')
{
  const last = alloc({ order: ['strong', 'weak'], obligation: 22, caps: { strong: 11, weak: 11 }, grid: 5, mode: 'last' })
  write(
    `last src=${last.allocationSource} available=${last.certificateAvailable} optimalityGap=${last.optimalityGap} reported=${last.reportedOptimalityGap} kind=${last.certificateKind} full=${last.fullFeasibleUpperGap.toFixed(4)}`
  )
}

write('\n=== 8-path hybrid latency ===')
{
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
  const belief = beliefOf(specs, 160)
  for (const [obligation, grid] of [
    [4000, 500],
    [22000, 2500],
    [24000, 2500],
  ] as Array<[number, number]>) {
    for (const mode of ['last', 'split', 'hybrid'] as ResidualMode[]) {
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
      const ms = Number(process.hrtime.bigint() - t0) / 1e6
      const placed = result.amounts.reduce((sum, row) => sum + row.amount, 0)
      write(
        `${mode} ${obligation}/${grid} ${key(result.amounts)} p=${result.deliveryProbability.toFixed(4)} ${ms.toFixed(0)}ms conserved=${Math.abs(placed + result.residual - obligation) < 1e-6}`
      )
    }
  }
}
