/**
 * Remainder-correctness diagnostic for the paper allocator.
 * Live routing is not called. Distinguishes enumeration from capAwareFill fallback.
 *
 *   pnpm exec tsx scripts/research-remainder-diagnostic.ts
 */
import { defaultBeliefConfig, filterCapacityBelief, type PathSpec } from '../functions/src/engine/belief/capacityBelief'
import {
  allocateObligation,
  enumerateSymmetricSplits,
  smallestResidual,
  type RouterPath,
} from '../functions/src/engine/allocation/correlatedRouter'

function write(line: string) {
  process.stdout.write(`${line}\n`)
}

function beliefOf(specs: PathSpec[], particleCount = 160) {
  return filterCapacityBelief(specs, [], 0, { ...defaultBeliefConfig(7), particleCount })
}

function twoPathSpecs(): PathSpec[] {
  return [
    { id: 'p0', groupId: 'bank-a', mu: Math.log(80), rho: 0.85, sigma: 0.06, zeta: [0, -0.1, -0.24] },
    { id: 'p1', groupId: 'rail', mu: Math.log(80), rho: 0.85, sigma: 0.06, zeta: [0, -0.1, -0.24] },
  ]
}

function twoPaths(order: [string, string] = ['p0', 'p1']): RouterPath[] {
  return order.map((id) => ({
    id,
    accountId: 'zar',
    currency: 'ZAR' as const,
    capGroup: id,
    fee: 0,
  }))
}

function threeSpecs(): PathSpec[] {
  return [
    { id: 'bank-a', groupId: 'bank-a', mu: Math.log(80), rho: 0.85, sigma: 0.06, zeta: [0, -0.1, -0.24] },
    { id: 'bank-b', groupId: 'bank-b', mu: Math.log(70), rho: 0.85, sigma: 0.06, zeta: [0, -0.1, -0.22] },
    { id: 'rail', groupId: 'rail', mu: Math.log(55), rho: 0.8, sigma: 0.07, zeta: [0, -0.03, -0.08] },
  ]
}

function threePaths(order: string[]): RouterPath[] {
  return order.map((id) => ({
    id,
    accountId: 'zar',
    currency: 'ZAR' as const,
    capGroup: id === 'bank-b' ? 'bank-b' : null,
    fee: 0,
  }))
}

function amountsKey(amounts: Array<{ pathId: string; amount: number }>): string {
  return amounts
    .map((row) => `${row.pathId}:${Number(row.amount.toFixed(6))}`)
    .sort()
    .join('+') || 'none'
}

function nonGridCount(amounts: Array<{ amount: number }>, grid: number): number {
  return amounts.filter((row) => row.amount > 1e-9 && Math.abs(row.amount / grid - Math.round(row.amount / grid)) > 1e-9).length
}

function runAlloc(input: {
  obligation: number
  paths: RouterPath[]
  specs: PathSpec[]
  free: number
  caps: Record<string, number>
  grid: number
  residualMode?: 'last' | 'symmetric'
}) {
  const t0 = process.hrtime.bigint()
  const result = allocateObligation({
    obligation: input.obligation,
    paths: input.paths,
    freeByAccount: { zar: input.free },
    caps: input.caps,
    belief: beliefOf(input.specs),
    pathSpecs: input.specs,
    grid: input.grid,
    residualMode: input.residualMode,
    rng: () => 0.2,
  })
  const ms = Number(process.hrtime.bigint() - t0) / 1e6
  return { result, ms }
}

write('=== 22 / caps 11+11 / grid 5 ===')
{
  const specs = twoPathSpecs()
  const paths = twoPaths()
  const caps = { p0: 11, p1: 11 }
  const residual = smallestResidual(22, paths, { zar: 22 }, caps)
  write(`smallestResidual ${residual} (0 means 11/11 is capacity-feasible)`)
  const lastEnumFeasible = false
  void lastEnumFeasible
  for (const mode of ['last', 'symmetric'] as const) {
    for (const order of [['p0', 'p1'], ['p1', 'p0']] as Array<[string, string]>) {
      const { result, ms } = runAlloc({
        obligation: 22,
        paths: twoPaths(order),
        specs: order.map((id) => specs.find((row) => row.id === id)!),
        free: 22,
        caps,
        grid: 5,
        residualMode: mode,
      })
      const bothNonGrid = nonGridCount(result.amounts, 5) >= 2
      write(
        `${mode} ${order.join('>')} -> ${amountsKey(result.amounts)} residual=${result.residual} placed=${result.placed} p=${result.deliveryProbability.toFixed(4)} gap=${result.optimalityGap.toFixed(4)} bothNonGrid=${bothNonGrid} ${ms.toFixed(1)}ms`
      )
    }
  }
  const fine = runAlloc({
    obligation: 22,
    paths,
    specs,
    free: 22,
    caps,
    grid: 1,
    residualMode: 'last',
  })
  write(`fine-grid 1 last -> ${amountsKey(fine.result.amounts)} p=${fine.result.deliveryProbability.toFixed(4)} gap=${fine.result.optimalityGap.toFixed(4)}`)
}

write('\n=== 22 / caps 15+15 / grid 5: enumerated feasible splits exist, 11/11 may still be better ===')
{
  const specs = twoPathSpecs()
  const paths = twoPaths()
  const caps = { p0: 15, p1: 15 }
  for (const mode of ['last', 'symmetric'] as const) {
    const { result } = runAlloc({
      obligation: 22,
      paths,
      specs,
      free: 22,
      caps,
      grid: 5,
      residualMode: mode,
    })
    write(`${mode} -> ${amountsKey(result.amounts)} p=${result.deliveryProbability.toFixed(4)} gap=${result.optimalityGap.toFixed(4)}`)
  }
  const fine = runAlloc({ obligation: 22, paths, specs, free: 22, caps, grid: 1 })
  write(`fine-grid 1 -> ${amountsKey(fine.result.amounts)} p=${fine.result.deliveryProbability.toFixed(4)}`)
}

write('\n=== unequal caps 11+20, obligation 22, grid 5 ===')
{
  const specs = twoPathSpecs()
  for (const order of [['p0', 'p1'], ['p1', 'p0']] as Array<[string, string]>) {
    const caps = { p0: 11, p1: 20 }
    for (const mode of ['last', 'symmetric'] as const) {
      const { result } = runAlloc({
        obligation: 22,
        paths: twoPaths(order),
        specs: order.map((id) => specs.find((row) => row.id === id)!),
        free: 22,
        caps,
        grid: 5,
        residualMode: mode,
      })
      write(`${mode} ${order.join('>')} caps p0=11 p1=20 -> ${amountsKey(result.amounts)} p=${result.deliveryProbability.toFixed(4)}`)
    }
  }
}

write('\n=== fractional obligation 22.5, grid 5, unconstrained ===')
{
  const specs = threeSpecs()
  for (const order of [
    ['bank-a', 'bank-b', 'rail'],
    ['rail', 'bank-b', 'bank-a'],
  ]) {
    for (const mode of ['last', 'symmetric'] as const) {
      const { result } = runAlloc({
        obligation: 22.5,
        paths: threePaths(order),
        specs: order.map((id) => specs.find((row) => row.id === id)!),
        free: 22.5,
        caps: { 'bank-b': 60 },
        grid: 5,
        residualMode: mode,
      })
      write(`${mode} ${order.join('>')} -> ${amountsKey(result.amounts)} p=${result.deliveryProbability.toFixed(4)}`)
    }
  }
}

write('\n=== binding account limit: free 16, obligation 22, grid 5 ===')
{
  const specs = twoPathSpecs()
  const paths = twoPaths()
  for (const mode of ['last', 'symmetric'] as const) {
    const { result } = runAlloc({
      obligation: 22,
      paths,
      specs,
      free: 16,
      caps: { p0: 11, p1: 11 },
      grid: 5,
      residualMode: mode,
    })
    write(`${mode} -> ${amountsKey(result.amounts)} residual=${result.residual} placed=${result.placed}`)
  }
}

write('\n=== partial allocation: caps 8+8, obligation 22, grid 5 ===')
{
  const specs = twoPathSpecs()
  const paths = twoPaths()
  write(`smallestResidual ${smallestResidual(22, paths, { zar: 22 }, { p0: 8, p1: 8 })}`)
  for (const mode of ['last', 'symmetric'] as const) {
    const { result } = runAlloc({
      obligation: 22,
      paths,
      specs,
      free: 22,
      caps: { p0: 8, p1: 8 },
      grid: 5,
      residualMode: mode,
    })
    write(`${mode} -> ${amountsKey(result.amounts)} residual=${result.residual} placed=${result.placed}`)
  }
}

write('\n=== tied probabilities, reverse order, obligation 20, grid 5 ===')
{
  const specs = twoPathSpecs()
  for (const mode of ['last', 'symmetric'] as const) {
    const a = runAlloc({
      obligation: 20,
      paths: twoPaths(['p0', 'p1']),
      specs,
      free: 20,
      caps: { p0: 20, p1: 20 },
      grid: 5,
      residualMode: mode,
    })
    const b = runAlloc({
      obligation: 20,
      paths: twoPaths(['p1', 'p0']),
      specs: [...specs].reverse(),
      free: 20,
      caps: { p0: 20, p1: 20 },
      grid: 5,
      residualMode: mode,
    })
    write(`${mode} p0>p1 ${amountsKey(a.result.amounts)} | p1>p0 ${amountsKey(b.result.amounts)} same=${amountsKey(a.result.amounts) === amountsKey(b.result.amounts)}`)
  }
}

write('\n=== certificate: omitted 11/11 vs reported gap, obligation 22 caps 15+15 grid 5 ===')
{
  const specs = twoPathSpecs()
  const paths = twoPaths()
  const belief = beliefOf(specs)
  const last = allocateObligation({
    obligation: 22,
    paths,
    freeByAccount: { zar: 22 },
    caps: { p0: 15, p1: 15 },
    belief,
    pathSpecs: specs,
    grid: 5,
    rng: () => 0.2,
  })
  const eleven = allocateObligation({
    obligation: 22,
    paths,
    freeByAccount: { zar: 22 },
    caps: { p0: 15, p1: 15 },
    belief,
    pathSpecs: specs,
    grid: 1,
    rng: () => 0.2,
  })
  write(`last chosen ${amountsKey(last.amounts)} p=${last.deliveryProbability.toFixed(4)} reportedGap=${last.optimalityGap.toFixed(4)}`)
  write(`fine chosen ${amountsKey(eleven.amounts)} p=${eleven.deliveryProbability.toFixed(4)} reportedGap=${eleven.optimalityGap.toFixed(4)}`)
}

write('\n=== enumeration counts ===')
for (const [n, total, grid] of [
  [2, 22, 5],
  [3, 22, 5],
  [3, 40, 5],
  [8, 20, 5],
  [8, 22000, 2500],
  [8, 4000, 500],
] as Array<[number, number, number]>) {
  const t0 = process.hrtime.bigint()
  const symmetric = enumerateSymmetricSplits(n, total, grid)
  const ms = Number(process.hrtime.bigint() - t0) / 1e6
  write(`symmetric n=${n} total=${total} grid=${grid} splits=${symmetric.length} ${ms.toFixed(1)}ms`)
}

write('\n=== 3-path simulator obligation 22 grid 5, last vs symmetric vs fine ===')
{
  const specs = threeSpecs()
  for (const order of [
    ['bank-a', 'bank-b', 'rail'],
    ['rail', 'bank-a', 'bank-b'],
  ]) {
    const paths = threePaths(order)
    const orderedSpecs = order.map((id) => specs.find((row) => row.id === id)!)
    for (const mode of ['last', 'symmetric'] as const) {
      const { result } = runAlloc({
        obligation: 22,
        paths,
        specs: orderedSpecs,
        free: 22,
        caps: { 'bank-b': 60 },
        grid: 5,
        residualMode: mode,
      })
      write(`${mode} ${order.join('>')} -> ${amountsKey(result.amounts)} p=${result.deliveryProbability.toFixed(4)} gap=${result.optimalityGap.toFixed(4)}`)
    }
    const fine = runAlloc({
      obligation: 22,
      paths,
      specs: orderedSpecs,
      free: 22,
      caps: { 'bank-b': 60 },
      grid: 1,
    })
    write(`fine ${order.join('>')} -> ${amountsKey(fine.result.amounts)} p=${fine.result.deliveryProbability.toFixed(4)}`)
  }
}
