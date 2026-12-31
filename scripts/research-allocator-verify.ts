/**
 * Remainder, certificate, conservation and runtime checks for last / symmetric / split.
 *
 *   pnpm exec tsx scripts/research-allocator-verify.ts
 */
import { defaultBeliefConfig, filterCapacityBelief, type PathSpec } from '../functions/src/engine/belief/capacityBelief'
import {
  allocateObligation,
  enumerateRemainderSplits,
  smallestResidual,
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
  return amounts.map((row) => `${row.pathId}:${Number(row.amount.toFixed(6))}`).sort().join('+') || 'none'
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
  mode?: ResidualMode
  free?: number
}) {
  const specs = unequalSpecs
  const paths = unequalPaths(input.order)
  return allocateObligation({
    obligation: input.obligation,
    paths,
    freeByAccount: { zar: input.free ?? input.obligation },
    caps: input.caps,
    belief: beliefOf(specs),
    pathSpecs: specs,
    grid: input.grid,
    residualMode: input.mode,
    rng: () => 0.2,
  })
}

function conservation(result: ReturnType<typeof allocateObligation>, obligation: number) {
  const placed = result.amounts.reduce((sum, row) => sum + row.amount, 0)
  return Math.abs(placed + result.residual - obligation) < 1e-6 && Math.abs(placed - result.placed) < 1e-6
}

write('=== dual cap 11/11, obligation 22, grid 5 ===')
write(`remainder splits contain 11/11: ${enumerateRemainderSplits(2, 22, 5).some((split) => split[0] === 11 && split[1] === 11)}`)
for (const order of [['strong', 'weak'], ['weak', 'strong']] as Array<[string, string]>) {
  for (const mode of ['last', 'symmetric', 'split'] as const) {
    const result = alloc({ order, obligation: 22, caps: { strong: 11, weak: 11 }, grid: 5, mode })
    write(
      `${mode} ${order.join('>')} -> ${key(result.amounts)} src=${result.allocationSource} p=${result.deliveryProbability.toFixed(4)} gap=${result.optimalityGap.toFixed(4)} fullBound=${result.fullFeasibleUpperGap.toFixed(4)} conserved=${conservation(result, 22)}`
    )
  }
}

write('\n=== unequal caps strong 11 weak 20: last/symmetric miss 11/11 ===')
for (const order of [['strong', 'weak'], ['weak', 'strong']] as Array<[string, string]>) {
  for (const mode of ['last', 'symmetric', 'split'] as const) {
    const result = alloc({ order, obligation: 22, caps: { strong: 11, weak: 20 }, grid: 5, mode })
    write(
      `${mode} ${order.join('>')} -> ${key(result.amounts)} src=${result.allocationSource} p=${result.deliveryProbability.toFixed(4)} gap=${result.optimalityGap.toFixed(4)} scope=${result.certificateScope}`
    )
  }
  const fine = alloc({ order, obligation: 22, caps: { strong: 11, weak: 20 }, grid: 1, mode: 'split' })
  write(`fine-split ${order.join('>')} -> ${key(fine.amounts)} p=${fine.deliveryProbability.toFixed(4)}`)
}

write('\n=== caps 15+15, account limit, fractional, partial, ties ===')
{
  const cases: Array<{ name: string; obligation: number; caps: Record<string, number>; free?: number; grid: number }> = [
    { name: '15+15', obligation: 22, caps: { strong: 15, weak: 15 }, grid: 5 },
    { name: 'account 16', obligation: 22, caps: { strong: 11, weak: 11 }, free: 16, grid: 5 },
    { name: 'fractional 22.5', obligation: 22.5, caps: { strong: 20, weak: 20 }, grid: 5 },
    { name: 'partial 8+8', obligation: 22, caps: { strong: 8, weak: 8 }, grid: 5 },
    { name: 'tied 20', obligation: 20, caps: { strong: 20, weak: 20 }, grid: 5 },
  ]
  for (const row of cases) {
    write(`-- ${row.name} residual=${smallestResidual(row.obligation, unequalPaths(['strong', 'weak']), { zar: row.free ?? row.obligation }, row.caps)}`)
    for (const order of [['strong', 'weak'], ['weak', 'strong']] as Array<[string, string]>) {
      for (const mode of ['last', 'symmetric', 'split'] as const) {
        const result = alloc({
          order,
          obligation: row.obligation,
          caps: row.caps,
          grid: row.grid,
          mode,
          free: row.free,
        })
        write(
          `${mode} ${order.join('>')} -> ${key(result.amounts)} p=${result.deliveryProbability.toFixed(4)} residual=${result.residual} conserved=${conservation(result, row.obligation)}`
        )
      }
    }
  }
}

write('\n=== certificate omitted superior split ===')
{
  const last = alloc({ order: ['strong', 'weak'], obligation: 22, caps: { strong: 11, weak: 20 }, grid: 5, mode: 'last' })
  const split = alloc({ order: ['strong', 'weak'], obligation: 22, caps: { strong: 11, weak: 20 }, grid: 5, mode: 'split' })
  const fine = alloc({ order: ['strong', 'weak'], obligation: 22, caps: { strong: 11, weak: 20 }, grid: 1, mode: 'split' })
  write(`last ${key(last.amounts)} p=${last.deliveryProbability.toFixed(4)} enumeratedGap=${last.optimalityGap.toFixed(4)} fullBound=${last.fullFeasibleUpperGap.toFixed(4)}`)
  write(`split ${key(split.amounts)} p=${split.deliveryProbability.toFixed(4)} enumeratedGap=${split.optimalityGap.toFixed(4)} fullBound=${split.fullFeasibleUpperGap.toFixed(4)}`)
  write(`fine ${key(fine.amounts)} p=${fine.deliveryProbability.toFixed(4)} enumeratedGap=${fine.optimalityGap.toFixed(4)}`)
  write(`omitted superior exists: ${fine.deliveryProbability > last.deliveryProbability + 1e-6}`)
  write(`last reported zero gap: ${last.optimalityGap <= 1e-12}`)
}

write('\n=== 8-path runtime ===')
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
    for (const mode of ['last', 'symmetric', 'split'] as const) {
      const t0 = process.hrtime.bigint()
      const before = process.memoryUsage().heapUsed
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
      const mem = (process.memoryUsage().heapUsed - before) / 1e6
      write(
        `${mode} obligation=${obligation} grid=${grid} -> ${key(result.amounts)} p=${result.deliveryProbability.toFixed(4)} src=${result.allocationSource} ${ms.toFixed(0)}ms heapDelta=${mem.toFixed(1)}MB conserved=${conservation(result, obligation)}`
      )
    }
  }
}
