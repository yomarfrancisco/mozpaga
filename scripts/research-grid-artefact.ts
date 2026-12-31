/**
 * Grid-artefact diagnostic for the paper allocator.
 * Production liveEngine is not called. The live grid formula is reproduced.
 *
 *   pnpm exec tsx scripts/research-grid-artefact.ts
 */
import { defaultBeliefConfig, filterCapacityBelief, type PathSpec } from '../functions/src/engine/belief/capacityBelief'
import { allocateObligation, type RouterPath } from '../functions/src/engine/allocation/correlatedRouter'

function liveGrid(deployable: number, tightestCap: number): number {
  return Math.max(1, Math.min(tightestCap, Math.max(500, Math.round(deployable / 8 / 500) * 500 || 500)))
}

const pathSpecs: PathSpec[] = [
  { id: 'bank-a', groupId: 'bank-a', mu: Math.log(80_000), rho: 0.85, sigma: 0.06, zeta: [0, -0.1, -0.24] },
  { id: 'bank-b', groupId: 'bank-b', mu: Math.log(70_000), rho: 0.85, sigma: 0.06, zeta: [0, -0.1, -0.22] },
  { id: 'rail', groupId: 'rail', mu: Math.log(55_000), rho: 0.8, sigma: 0.07, zeta: [0, -0.03, -0.08] },
]

function pathsOf(order: string[], shared = false, railCap = false): RouterPath[] {
  return order.map((id) => ({
    id,
    accountId: 'zar',
    currency: 'ZAR',
    capGroup: id === 'bank-b' ? 'bank-b' : railCap && id === 'rail' ? 'rail' : null,
    capGroups: shared ? ['issuer:shared'] : [],
    fee: 0,
  }))
}

function beliefOf(specs: PathSpec[]) {
  return filterCapacityBelief(specs, [], 0, { ...defaultBeliefConfig(3), particleCount: 120 })
}

function chosen(
  order: string[],
  obligation: number,
  grid: number,
  residualMode: 'last' | 'symmetric',
  caps: Record<string, number>,
  railCap = false
) {
  const specs = order.map((id) => pathSpecs.find((path) => path.id === id)!)
  const result = allocateObligation({
    obligation,
    paths: pathsOf(order, Boolean(caps['issuer:shared']), railCap || caps.rail != null),
    freeByAccount: { zar: obligation },
    caps,
    belief: beliefOf(specs),
    pathSpecs: specs,
    grid,
    residualMode,
    rng: () => 0.2,
  })
  return {
    path: result.amounts.map((row) => `${row.pathId}:${row.amount}`).join('+') || 'none',
    p: result.deliveryProbability,
    gap: result.optimalityGap,
    residual: result.residual,
  }
}

process.stdout.write('Production grid formula\n')
for (const deployable of [4000, 12000, 15000, 22000, 37500, 80000]) {
  const grid = liveGrid(deployable, 100_000)
  process.stdout.write(
    `deployable ${deployable} grid ${grid} multiple ${deployable % grid === 0 ? 'yes' : 'no'} remainder ${deployable % grid}\n`
  )
}

const orders = [
  ['bank-a', 'bank-b', 'rail'],
  ['rail', 'bank-b', 'bank-a'],
  ['bank-b', 'rail', 'bank-a'],
]

process.stdout.write('\nSimulator-scale non-multiple obligation 22, grid 5\n')
for (const order of orders) {
  for (const mode of ['last', 'symmetric'] as const) {
    const row = chosen(order, 22, 5, mode, { 'bank-b': 60 })
    process.stdout.write(`${mode} ${order.join('>')} -> ${row.path} p=${row.p.toFixed(4)} gap=${row.gap.toFixed(4)}\n`)
  }
}

process.stdout.write('\nProduction-scale non-multiple obligation 22000\n')
const prodGrid = liveGrid(22000, 100_000)
process.stdout.write(`live grid ${prodGrid}\n`)
for (const order of orders) {
  for (const mode of ['last', 'symmetric'] as const) {
    const row = chosen(order, 22000, prodGrid, mode, { 'bank-b': 60_000 })
    process.stdout.write(`${mode} ${order.join('>')} -> ${row.path} p=${row.p.toFixed(4)} gap=${row.gap.toFixed(4)}\n`)
  }
}

process.stdout.write('\nMultiple of grid: obligation 20, grid 5\n')
for (const order of orders) {
  const row = chosen(order, 20, 5, 'last', { 'bank-b': 60 })
  process.stdout.write(`last ${order.join('>')} -> ${row.path} p=${row.p.toFixed(4)}\n`)
}

process.stdout.write('\nShared issuer cap 15 on every path, obligation 22, grid 5\n')
for (const order of orders) {
  for (const mode of ['last', 'symmetric'] as const) {
    const row = chosen(order, 22, 5, mode, { 'bank-b': 60, 'issuer:shared': 15 })
    process.stdout.write(`${mode} ${order.join('>')} -> ${row.path} residual=${row.residual} p=${row.p.toFixed(4)}\n`)
  }
}

process.stdout.write('\nSingle-path boundary: bank-b and rail caps are 0\n')
for (const order of orders) {
  for (const mode of ['last', 'symmetric'] as const) {
    const specs = order.map((id) => pathSpecs.find((path) => path.id === id)!)
    const result = allocateObligation({
      obligation: 22,
      paths: pathsOf(order, false, true),
      freeByAccount: { zar: 22 },
      caps: { 'bank-b': 0, rail: 0 },
      belief: beliefOf(specs),
      pathSpecs: specs,
      grid: 5,
      residualMode: mode,
      rng: () => 0.2,
    })
    process.stdout.write(
      `${mode} ${order.join('>')} -> ${result.amounts.map((row) => `${row.pathId}:${row.amount}`).join('+') || 'none'} residual=${result.residual} gap=${result.optimalityGap.toFixed(4)}\n`
    )
  }
}

process.stdout.write('\nCertificate versus omitted feasible splits, obligation 22, grid 5\n')
for (const mode of ['last', 'symmetric'] as const) {
  const specs = pathSpecs
  const result = allocateObligation({
    obligation: 22,
    paths: pathsOf(['bank-a', 'bank-b', 'rail']),
    freeByAccount: { zar: 22 },
    caps: { 'bank-b': 60 },
    belief: beliefOf(specs),
    pathSpecs: specs,
    grid: 5,
    residualMode: mode,
    rng: () => 0.2,
  })
  process.stdout.write(
    `${mode} chosen ${result.amounts.map((row) => `${row.pathId}:${row.amount}`).join('+')} reportedGap=${result.optimalityGap.toFixed(4)} p=${result.deliveryProbability.toFixed(4)}\n`
  )
}
