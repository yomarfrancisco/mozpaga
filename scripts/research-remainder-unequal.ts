/**
 * Unequal-path remainder diagnostic. Distinguishes enumeration, fallback, and missed optima.
 *
 *   pnpm exec tsx scripts/research-remainder-unequal.ts
 */
import { defaultBeliefConfig, filterCapacityBelief, type PathSpec } from '../functions/src/engine/belief/capacityBelief'
import { allocateObligation, type RouterPath } from '../functions/src/engine/allocation/correlatedRouter'

function write(line: string) {
  process.stdout.write(`${line}\n`)
}

function beliefOf(specs: PathSpec[]) {
  return filterCapacityBelief(specs, [], 0, { ...defaultBeliefConfig(7), particleCount: 200 })
}

function key(amounts: Array<{ pathId: string; amount: number }>) {
  return amounts.map((row) => `${row.pathId}:${Number(row.amount.toFixed(6))}`).sort().join('+') || 'none'
}

const unequalSpecs: PathSpec[] = [
  { id: 'strong', groupId: 'bank-a', mu: Math.log(200), rho: 0.85, sigma: 0.05, zeta: [0, -0.04, -0.08] },
  { id: 'weak', groupId: 'rail', mu: Math.log(18), rho: 0.8, sigma: 0.08, zeta: [0, -0.2, -0.4] },
]

function unequalPaths(order: [string, string]): RouterPath[] {
  return order.map((id) => ({
    id,
    accountId: 'zar',
    currency: 'ZAR' as const,
    capGroup: id,
    fee: 0,
  }))
}

function alloc(
  order: [string, string],
  obligation: number,
  caps: Record<string, number>,
  grid: number,
  residualMode?: 'last' | 'symmetric',
  free = obligation
) {
  const specs = order.map((id) => unequalSpecs.find((row) => row.id === id)!)
  return allocateObligation({
    obligation,
    paths: unequalPaths(order),
    freeByAccount: { zar: free },
    caps,
    belief: beliefOf(specs),
    pathSpecs: specs,
    grid,
    residualMode,
    rng: () => 0.2,
  })
}

write('=== unequal 22 / caps 11+11 / grid 5 ===')
for (const order of [['strong', 'weak'], ['weak', 'strong']] as Array<[string, string]>) {
  for (const mode of ['last', 'symmetric'] as const) {
    const result = alloc(order, 22, { strong: 11, weak: 11 }, 5, mode)
    write(`${mode} ${order.join('>')} -> ${key(result.amounts)} p=${result.deliveryProbability.toFixed(4)} gap=${result.optimalityGap.toFixed(4)}`)
  }
}
write(`fine last strong>weak -> ${key(alloc(['strong', 'weak'], 22, { strong: 11, weak: 11 }, 1).amounts)} p=${alloc(['strong', 'weak'], 22, { strong: 11, weak: 11 }, 1).deliveryProbability.toFixed(4)}`)

write('\n=== unequal 22 / caps 15+15 / grid 5 ===')
for (const order of [['strong', 'weak'], ['weak', 'strong']] as Array<[string, string]>) {
  for (const mode of ['last', 'symmetric'] as const) {
    const result = alloc(order, 22, { strong: 15, weak: 15 }, 5, mode)
    write(`${mode} ${order.join('>')} -> ${key(result.amounts)} p=${result.deliveryProbability.toFixed(4)} gap=${result.optimalityGap.toFixed(4)}`)
  }
  const fine = alloc(order, 22, { strong: 15, weak: 15 }, 1, 'last')
  write(`fine last ${order.join('>')} -> ${key(fine.amounts)} p=${fine.deliveryProbability.toFixed(4)} gap=${fine.optimalityGap.toFixed(4)}`)
}

write('\n=== unequal 22 / caps strong 11 weak 20 / grid 5 ===')
for (const order of [['strong', 'weak'], ['weak', 'strong']] as Array<[string, string]>) {
  for (const mode of ['last', 'symmetric'] as const) {
    const result = alloc(order, 22, { strong: 11, weak: 20 }, 5, mode)
    write(`${mode} ${order.join('>')} -> ${key(result.amounts)} p=${result.deliveryProbability.toFixed(4)} gap=${result.optimalityGap.toFixed(4)}`)
  }
  const fine = alloc(order, 22, { strong: 11, weak: 20 }, 1)
  write(`fine ${order.join('>')} -> ${key(fine.amounts)} p=${fine.deliveryProbability.toFixed(4)}`)
}

write('\n=== unequal 22 / caps strong 20 weak 11 / grid 5 ===')
for (const order of [['strong', 'weak'], ['weak', 'strong']] as Array<[string, string]>) {
  for (const mode of ['last', 'symmetric'] as const) {
    const result = alloc(order, 22, { strong: 20, weak: 11 }, 5, mode)
    write(`${mode} ${order.join('>')} -> ${key(result.amounts)} p=${result.deliveryProbability.toFixed(4)} gap=${result.optimalityGap.toFixed(4)}`)
  }
  const fine = alloc(order, 22, { strong: 20, weak: 11 }, 1)
  write(`fine ${order.join('>')} -> ${key(fine.amounts)} p=${fine.deliveryProbability.toFixed(4)}`)
}

write('\n=== account limit free 16, caps 11+11, unequal ===')
for (const mode of ['last', 'symmetric'] as const) {
  const result = alloc(['strong', 'weak'], 22, { strong: 11, weak: 11 }, 5, mode, 16)
  write(`${mode} -> ${key(result.amounts)} placed=${result.placed} residual=${result.residual} p=${result.deliveryProbability.toFixed(4)}`)
}
{
  const fine = alloc(['strong', 'weak'], 22, { strong: 11, weak: 11 }, 1, 'last', 16)
  write(`fine -> ${key(fine.amounts)} placed=${fine.placed} p=${fine.deliveryProbability.toFixed(4)}`)
}

write('\n=== 8-path production-scale allocateObligation runtime ===')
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
  const belief = beliefOf(specs)
  for (const [obligation, grid] of [
    [4000, 500],
    [22000, 2500],
    [80000, 5000],
  ] as Array<[number, number]>) {
    for (const mode of ['last', 'symmetric'] as const) {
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
      const mem = process.memoryUsage().heapUsed / 1e6
      write(
        `${mode} n=8 obligation=${obligation} grid=${grid} -> ${key(result.amounts)} p=${result.deliveryProbability.toFixed(4)} ${ms.toFixed(0)}ms heap=${mem.toFixed(0)}MB`
      )
    }
  }
}
