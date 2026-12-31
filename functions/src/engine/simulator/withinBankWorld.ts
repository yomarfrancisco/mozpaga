/**
 * Small within-bank research world.
 * Bank liquidity is shared. Paths can differ in access, clocks and queue treatment.
 * Hidden state stays inside the episode runner. Policies see observations only.
 */

export const WITHIN_BANK_START = '2026-12-13'
export const WITHIN_BANK_CYCLES = 8
export const CUSTOMER_DEADLINE_HOURS = 18
export const DRAIN_HOURS = 48
export const DEVELOPMENT_SEEDS = Array.from({ length: 40 }, (_, index) => 1000 + index)

export type WithinBankCondition =
  | 'homogeneous'
  | 'weak-heterogeneity'
  | 'strong-heterogeneity'
  | 'congestion-divergence'
  | 'bank-contraction'
  | 'favouritism-switch'
  | 'sparse-observations'
  | 'stochastic-clocks'
  | 'path-diversity-3'
  | 'path-diversity-4'
  | 'path-clone-3'
  | 'bank-diversity-3'
  | 'gradual-deterioration'
  | 'sibling-switch'
  | 'bank-shock'
  | 'shock-recovery'

export type ResourceKind = 'bank' | 'path' | 'origin' | 'receivingBank' | 'receivingAccount' | 'rail'

export type WithinBankPath = {
  id: string
  bankId: string
  originAccountId: string
  receivingBankId: string
  receivingAccountId: string
  railId: string
  accessNominal: number
  accessKeepOnContraction: number
  customerHours: number
  recoveryHours: number
  queueNormal: number
  queueCongested: number
  spreadHours: number
}

export type WithinBankBank = {
  id: string
  poolNominal: number
  contractionScale: number
}

export type ResourceCap = {
  id: string
  kind: ResourceKind
  dailyCap: number
}

export type WorldSpec = {
  condition: WithinBankCondition
  banks: WithinBankBank[]
  paths: WithinBankPath[]
  resources: ResourceCap[]
  observationKeep: number
  stochasticClocks: boolean
  contractionFromCycle: number | null
  contractionUntilCycle: number | null
  favouritismSwitchAt: number | null
  gradualFromCycle: number | null
  siblingSwitchAt: number | null
  bankShockAt: number | null
}

export function mulberry32(seed: number) {
  let t = seed >>> 0
  return () => {
    t += 0x6d2b79f5
    let r = Math.imul(t ^ (t >>> 15), 1 | t)
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r)
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}

export function mixSeed(seed: number, cycle: number, channel: number, extra = 0) {
  return (Math.imul(seed ^ (cycle + 1) * 0x9e3779b1, 0x85ebca6b) ^ Math.imul(channel + 1, 0xc2b2ae35) ^ extra) >>> 0
}

function path(partial: WithinBankPath): WithinBankPath {
  return partial
}

function resourcesFor(paths: WithinBankPath[], banks: WithinBankBank[]): ResourceCap[] {
  const caps = new Map<string, ResourceCap>()
  const add = (id: string, kind: ResourceKind, dailyCap: number) => {
    const prev = caps.get(id)
    caps.set(id, { id, kind, dailyCap: prev ? Math.max(prev.dailyCap, dailyCap) : dailyCap })
  }
  for (const bank of banks) add(`bank:${bank.id}`, 'bank', bank.poolNominal)
  for (const row of paths) {
    add(`path:${row.id}`, 'path', row.accessNominal)
    add(`origin:${row.originAccountId}`, 'origin', row.accessNominal + 10)
    add(`recvBank:${row.receivingBankId}`, 'receivingBank', 90)
    add(`recvAcct:${row.receivingAccountId}`, 'receivingAccount', 70)
    add(`rail:${row.railId}`, 'rail', 100)
  }
  return Array.from(caps.values())
}

function twoByTwo(overrides?: {
  access?: [number, number, number, number]
  customer?: [number, number, number, number]
  recovery?: [number, number, number, number]
  queueCongested?: [number, number, number, number]
  accessKeep?: [number, number, number, number]
}): { banks: WithinBankBank[]; paths: WithinBankPath[] } {
  const access = overrides?.access ?? [50, 50, 50, 50]
  const customer = overrides?.customer ?? [8, 8, 10, 10]
  const recovery = overrides?.recovery ?? [10, 10, 8, 8]
  const queueCongested = overrides?.queueCongested ?? [2, 2, 2, 2]
  const accessKeep = overrides?.accessKeep ?? [1, 1, 1, 1]
  const banks: WithinBankBank[] = [
    { id: 'bank-a', poolNominal: 80, contractionScale: 0.55 },
    { id: 'bank-b', poolNominal: 70, contractionScale: 0.55 },
  ]
  const paths = [
    path({
      id: 'a1',
      bankId: 'bank-a',
      originAccountId: 'a-orig-1',
      receivingBankId: 'za-1',
      receivingAccountId: 'za-acct-shared',
      railId: 'eft',
      accessNominal: access[0],
      accessKeepOnContraction: accessKeep[0],
      customerHours: customer[0],
      recoveryHours: recovery[0],
      queueNormal: 0.5,
      queueCongested: queueCongested[0],
      spreadHours: 1.2,
    }),
    path({
      id: 'a2',
      bankId: 'bank-a',
      originAccountId: 'a-orig-2',
      receivingBankId: 'za-2',
      receivingAccountId: 'za-acct-2',
      railId: 'eft',
      accessNominal: access[1],
      accessKeepOnContraction: accessKeep[1],
      customerHours: customer[1],
      recoveryHours: recovery[1],
      queueNormal: 0.5,
      queueCongested: queueCongested[1],
      spreadHours: 1.2,
    }),
    path({
      id: 'b1',
      bankId: 'bank-b',
      originAccountId: 'b-orig-1',
      receivingBankId: 'za-1',
      receivingAccountId: 'za-acct-shared',
      railId: 'card',
      accessNominal: access[2],
      accessKeepOnContraction: accessKeep[2],
      customerHours: customer[2],
      recoveryHours: recovery[2],
      queueNormal: 0.5,
      queueCongested: queueCongested[2],
      spreadHours: 1.5,
    }),
    path({
      id: 'b2',
      bankId: 'bank-b',
      originAccountId: 'b-orig-2',
      receivingBankId: 'za-2',
      receivingAccountId: 'za-acct-4',
      railId: 'eft',
      accessNominal: access[3],
      accessKeepOnContraction: accessKeep[3],
      customerHours: customer[3],
      recoveryHours: recovery[3],
      queueNormal: 0.5,
      queueCongested: queueCongested[3],
      spreadHours: 1.5,
    }),
  ]
  return { banks, paths }
}

export function worldFor(condition: WithinBankCondition): WorldSpec {
  let built = twoByTwo()
  let observationKeep = 1
  let stochasticClocks = false
  let contractionFromCycle: number | null = null
  let contractionUntilCycle: number | null = null
  let favouritismSwitchAt: number | null = null
  let gradualFromCycle: number | null = null
  let siblingSwitchAt: number | null = null
  let bankShockAt: number | null = null

  if (condition === 'weak-heterogeneity') {
    built = twoByTwo({
      access: [52, 46, 50, 44],
      customer: [8, 10, 9, 11],
      recovery: [9, 11, 8, 10],
      queueCongested: [2, 3, 2, 3],
    })
  }
  if (condition === 'strong-heterogeneity') {
    built = twoByTwo({
      access: [55, 35, 50, 30],
      customer: [6, 16, 7, 15],
      recovery: [14, 6, 13, 7],
      queueCongested: [2, 6, 2, 6],
      accessKeep: [1, 0.7, 1, 0.7],
    })
  }
  if (condition === 'congestion-divergence') {
    built = twoByTwo({
      customer: [8, 8, 9, 9],
      recovery: [9, 9, 8, 8],
      queueCongested: [1.5, 8, 1.5, 8],
      accessKeep: [1, 0.45, 1, 0.45],
    })
    contractionFromCycle = 3
  }
  if (condition === 'bank-contraction') {
    built = twoByTwo({
      customer: [7, 11, 8, 12],
      recovery: [10, 8, 9, 7],
    })
    contractionFromCycle = 3
  }
  if (condition === 'favouritism-switch') {
    built = twoByTwo({
      customer: [6, 14, 7, 13],
      recovery: [12, 7, 11, 8],
      queueCongested: [2, 6, 2, 6],
      accessKeep: [1, 0.6, 1, 0.6],
    })
    favouritismSwitchAt = 4
  }
  if (condition === 'sparse-observations') {
    built = twoByTwo({
      customer: [6, 15, 7, 14],
      recovery: [13, 6, 12, 7],
      queueCongested: [2, 6, 2, 6],
    })
    observationKeep = 0.45
  }
  if (condition === 'stochastic-clocks') {
    built = twoByTwo({
      customer: [6, 15, 7, 14],
      recovery: [13, 6, 12, 7],
    })
    stochasticClocks = true
  }
  if (condition === 'path-diversity-3') {
    const base = twoByTwo({
      access: [55, 35, 50, 30],
      customer: [6, 16, 7, 15],
      recovery: [14, 6, 13, 7],
      queueCongested: [2, 6, 2, 6],
      accessKeep: [1, 0.7, 1, 0.7],
    })
    built = {
      banks: base.banks,
      paths: [
        ...base.paths,
        path({
          id: 'a3',
          bankId: 'bank-a',
          originAccountId: 'a-orig-3',
          receivingBankId: 'za-1',
          receivingAccountId: 'za-acct-5',
          railId: 'eft',
          accessNominal: 40,
          accessKeepOnContraction: 0.8,
          customerHours: 9,
          recoveryHours: 9,
          queueNormal: 0.5,
          queueCongested: 3,
          spreadHours: 1.2,
        }),
        path({
          id: 'b3',
          bankId: 'bank-b',
          originAccountId: 'b-orig-3',
          receivingBankId: 'za-2',
          receivingAccountId: 'za-acct-6',
          railId: 'eft',
          accessNominal: 40,
          accessKeepOnContraction: 0.8,
          customerHours: 10,
          recoveryHours: 8,
          queueNormal: 0.5,
          queueCongested: 3,
          spreadHours: 1.5,
        }),
      ],
    }
  }
  if (condition === 'path-diversity-4' || condition === 'path-clone-3') {
    const base = twoByTwo({
      access: [55, 35, 50, 30],
      customer: [6, 16, 7, 15],
      recovery: [14, 6, 13, 7],
      queueCongested: [2, 6, 2, 6],
      accessKeep: [1, 0.7, 1, 0.7],
    })
    const extra = condition === 'path-clone-3'
      ? [
          path({
            id: 'a3',
            bankId: 'bank-a',
            originAccountId: 'a-orig-3',
            receivingBankId: 'za-1',
            receivingAccountId: 'za-acct-5',
            railId: 'eft',
            accessNominal: 40,
            accessKeepOnContraction: 1,
            customerHours: 6,
            recoveryHours: 14,
            queueNormal: 0.5,
            queueCongested: 2,
            spreadHours: 1.2,
          }),
          path({
            id: 'b3',
            bankId: 'bank-b',
            originAccountId: 'b-orig-3',
            receivingBankId: 'za-2',
            receivingAccountId: 'za-acct-6',
            railId: 'eft',
            accessNominal: 40,
            accessKeepOnContraction: 1,
            customerHours: 7,
            recoveryHours: 13,
            queueNormal: 0.5,
            queueCongested: 2,
            spreadHours: 1.5,
          }),
        ]
      : [
          path({
            id: 'a3',
            bankId: 'bank-a',
            originAccountId: 'a-orig-3',
            receivingBankId: 'za-1',
            receivingAccountId: 'za-acct-5',
            railId: 'eft',
            accessNominal: 40,
            accessKeepOnContraction: 0.8,
            customerHours: 9,
            recoveryHours: 9,
            queueNormal: 0.5,
            queueCongested: 3,
            spreadHours: 1.2,
          }),
          path({
            id: 'b3',
            bankId: 'bank-b',
            originAccountId: 'b-orig-3',
            receivingBankId: 'za-2',
            receivingAccountId: 'za-acct-6',
            railId: 'eft',
            accessNominal: 40,
            accessKeepOnContraction: 0.8,
            customerHours: 10,
            recoveryHours: 8,
            queueNormal: 0.5,
            queueCongested: 3,
            spreadHours: 1.5,
          }),
          path({
            id: 'a4',
            bankId: 'bank-a',
            originAccountId: 'a-orig-4',
            receivingBankId: 'za-2',
            receivingAccountId: 'za-acct-9',
            railId: 'eft',
            accessNominal: 30,
            accessKeepOnContraction: 0.8,
            customerHours: 11,
            recoveryHours: 7,
            queueNormal: 0.5,
            queueCongested: 4,
            spreadHours: 1.2,
          }),
          path({
            id: 'b4',
            bankId: 'bank-b',
            originAccountId: 'b-orig-4',
            receivingBankId: 'za-1',
            receivingAccountId: 'za-acct-10',
            railId: 'card',
            accessNominal: 30,
            accessKeepOnContraction: 0.8,
            customerHours: 12,
            recoveryHours: 6,
            queueNormal: 0.5,
            queueCongested: 4,
            spreadHours: 1.5,
          }),
        ]
    built = { banks: base.banks, paths: [...base.paths, ...extra] }
  }
  if (condition === 'gradual-deterioration' || condition === 'sibling-switch' || condition === 'bank-shock' || condition === 'shock-recovery') {
    built = twoByTwo({
      access: [55, 35, 50, 30],
      customer: [6, 16, 7, 15],
      recovery: [14, 6, 13, 7],
      queueCongested: [2, 6, 2, 6],
      accessKeep: [1, 0.7, 1, 0.7],
    })
    if (condition === 'gradual-deterioration') gradualFromCycle = 2
    if (condition === 'sibling-switch') siblingSwitchAt = 4
    if (condition === 'bank-shock') bankShockAt = 3
    if (condition === 'shock-recovery') {
      contractionFromCycle = 3
      contractionUntilCycle = 5
    }
  }
  if (condition === 'bank-diversity-3') {
    const base = twoByTwo({
      access: [55, 35, 50, 30],
      customer: [6, 16, 7, 15],
      recovery: [14, 6, 13, 7],
      queueCongested: [2, 6, 2, 6],
      accessKeep: [1, 0.7, 1, 0.7],
    })
    built = {
      banks: [...base.banks, { id: 'bank-c', poolNominal: 60, contractionScale: 0.55 }],
      paths: [
        ...base.paths,
        path({
          id: 'c1',
          bankId: 'bank-c',
          originAccountId: 'c-orig-1',
          receivingBankId: 'za-1',
          receivingAccountId: 'za-acct-7',
          railId: 'eft',
          accessNominal: 40,
          accessKeepOnContraction: 1,
          customerHours: 8,
          recoveryHours: 9,
          queueNormal: 0.5,
          queueCongested: 2,
          spreadHours: 1.3,
        }),
        path({
          id: 'c2',
          bankId: 'bank-c',
          originAccountId: 'c-orig-2',
          receivingBankId: 'za-2',
          receivingAccountId: 'za-acct-8',
          railId: 'card',
          accessNominal: 35,
          accessKeepOnContraction: 0.8,
          customerHours: 12,
          recoveryHours: 7,
          queueNormal: 0.5,
          queueCongested: 4,
          spreadHours: 1.3,
        }),
      ],
    }
  }

  return {
    condition,
    banks: built.banks,
    paths: built.paths,
    resources: resourcesFor(built.paths, built.banks),
    observationKeep,
    stochasticClocks,
    contractionFromCycle,
    contractionUntilCycle,
    favouritismSwitchAt,
    gradualFromCycle,
    siblingSwitchAt,
    bankShockAt,
  }
}

export type ClockScheduleName = 'equal' | 'customer-only' | 'recovery-only' | 'aligned' | 'opposing'

export const CLOCK_SCHEDULES: Record<ClockScheduleName, { customer: [number, number, number, number]; recovery: [number, number, number, number] }> = {
  equal: { customer: [11, 11, 11, 11], recovery: [10, 10, 10, 10] },
  'customer-only': { customer: [6, 16, 7, 15], recovery: [10, 10, 10, 10] },
  'recovery-only': { customer: [11, 11, 11, 11], recovery: [14, 6, 13, 7] },
  aligned: { customer: [6, 16, 7, 15], recovery: [6, 14, 7, 13] },
  opposing: { customer: [6, 16, 7, 15], recovery: [14, 6, 13, 7] },
}

/** Matched-clock world: equal access, common queue response, declared base clocks. */
export function matchedClockWorld(schedule: ClockScheduleName): WorldSpec {
  const clocks = CLOCK_SCHEDULES[schedule]
  const built = twoByTwo({
    access: [50, 50, 50, 50],
    customer: clocks.customer,
    recovery: clocks.recovery,
    queueCongested: [2, 2, 2, 2],
  })
  return {
    condition: schedule === 'equal' ? 'homogeneous' : 'strong-heterogeneity',
    banks: built.banks,
    paths: built.paths,
    resources: resourcesFor(built.paths, built.banks),
    observationKeep: 1,
    stochasticClocks: false,
    contractionFromCycle: null,
    contractionUntilCycle: null,
    favouritismSwitchAt: null,
    gradualFromCycle: null,
    siblingSwitchAt: null,
    bankShockAt: null,
  }
}

export function applyCycleMutations(world: WorldSpec, cycle: number): WorldSpec {
  let paths = world.paths
  if (world.gradualFromCycle != null && cycle >= world.gradualFromCycle) {
    const step = cycle - world.gradualFromCycle + 1
    paths = paths.map((row) =>
      row.id === 'a1' || row.id === 'b1'
        ? { ...row, customerHours: row.customerHours + 1.5 * step, recoveryHours: row.recoveryHours + 0.5 * step }
        : row
    )
  }
  if (world.siblingSwitchAt != null && cycle >= world.siblingSwitchAt) {
    paths = paths.map((row) => {
      if (row.id === 'a2' || row.id === 'b2') {
        return { ...row, customerHours: Math.max(5, row.customerHours - 8), recoveryHours: row.recoveryHours + 6 }
      }
      return row
    })
  }
  if (world.bankShockAt != null && cycle >= world.bankShockAt) {
    paths = paths.map((row) => (row.bankId === 'bank-a' ? { ...row, customerHours: row.customerHours + 6, queueCongested: row.queueCongested + 3 } : row))
  }
  return paths === world.paths ? world : { ...world, paths }
}

export function contractedBanksFor(world: WorldSpec, cycle: number): Set<string> {
  const contracted = new Set<string>()
  if (world.contractionFromCycle == null || cycle < world.contractionFromCycle) return contracted
  if (world.contractionUntilCycle != null && cycle >= world.contractionUntilCycle) return contracted
  for (const bank of world.banks) contracted.add(bank.id)
  return contracted
}

export function pathResourceIds(row: WithinBankPath): string[] {
  return [
    `bank:${row.bankId}`,
    `path:${row.id}`,
    `origin:${row.originAccountId}`,
    `recvBank:${row.receivingBankId}`,
    `recvAcct:${row.receivingAccountId}`,
    `rail:${row.railId}`,
  ]
}

export function executableAmount(path: WithinBankPath, remaining: Record<string, number>, liquid: number): number {
  return Math.max(
    0,
    Math.min(liquid, ...pathResourceIds(path).map((id) => remaining[id] ?? 0))
  )
}

export function applyFavouritismSwitch(paths: WithinBankPath[]): WithinBankPath[] {
  return paths.map((row) => {
    if (row.id === 'a1' || row.id === 'b1') {
      return { ...row, customerHours: row.customerHours + 8, accessKeepOnContraction: 0.6, queueCongested: row.queueCongested + 4 }
    }
    if (row.id === 'a2' || row.id === 'b2') {
      return { ...row, customerHours: Math.max(5, row.customerHours - 8), accessKeepOnContraction: 1, queueCongested: Math.max(1.5, row.queueCongested - 4) }
    }
    return row
  })
}

export function dayRemaining(input: {
  world: WorldSpec
  cycle: number
  contractedBanks: Set<string>
}): Record<string, number> {
  const remaining: Record<string, number> = {}
  for (const resource of input.world.resources) remaining[resource.id] = resource.dailyCap
  for (const bank of input.world.banks) {
    if (!input.contractedBanks.has(bank.id)) continue
    remaining[`bank:${bank.id}`] = bank.poolNominal * bank.contractionScale
  }
  for (const path of input.world.paths) {
    if (!input.contractedBanks.has(path.bankId)) continue
    remaining[`path:${path.id}`] = path.accessNominal * path.accessKeepOnContraction
  }
  return remaining
}

export function congestionOf(bank: WithinBankBank, remaining: Record<string, number>, contracted: boolean): number {
  const pool = contracted ? bank.poolNominal * bank.contractionScale : bank.poolNominal
  if (!(pool > 0)) return 1
  return Math.max(0, Math.min(1, 1 - (remaining[`bank:${bank.id}`] ?? 0) / pool))
}

export function hashId(id: string): number {
  let hash = 2166136261
  for (let i = 0; i < id.length; i++) hash = Math.imul(hash ^ id.charCodeAt(i), 16777619)
  return hash >>> 0
}

export function realisedClocks(input: {
  path: WithinBankPath
  congestion: number
  seed: number
  invoiceId: string
  stochastic: boolean
}): { customer: number; recovery: number } {
  const queue = input.path.queueNormal + input.congestion * (input.path.queueCongested - input.path.queueNormal)
  let customer = input.path.customerHours + queue
  let recovery = input.path.recoveryHours + queue * 0.5
  if (input.stochastic) {
    const rng = mulberry32(mixSeed(input.seed, hashId(input.invoiceId), 17, hashId(input.path.id)))
    customer += (rng() * 2 - 1) * input.path.spreadHours
    recovery += (rng() * 2 - 1) * input.path.spreadHours
  }
  return {
    customer: Math.max(1, customer),
    recovery: Math.max(1, recovery),
  }
}

/**
 * Expected clocks after a proposed allocation.
 * Congestion is evaluated on the remaining bank pool after `take` is applied,
 * matching the episode realisation rule. Future random draws are not used.
 */
export function expectedClocksAfterTake(input: {
  path: WithinBankPath
  bank: WithinBankBank
  remaining: Record<string, number>
  take: number
  contracted: boolean
  aggregate?: { customerHours: number; recoveryHours: number; queueNormal: number; queueCongested: number }
}): { customer: number; recovery: number; congestion: number } {
  const remaining = { ...input.remaining }
  if (input.take > 0) {
    for (const id of pathResourceIds(input.path)) remaining[id] = Math.max(0, (remaining[id] ?? 0) - input.take)
  }
  const congestion = congestionOf(input.bank, remaining, input.contracted)
  const customerHours = input.aggregate?.customerHours ?? input.path.customerHours
  const recoveryHours = input.aggregate?.recoveryHours ?? input.path.recoveryHours
  const queueNormal = input.aggregate?.queueNormal ?? input.path.queueNormal
  const queueCongested = input.aggregate?.queueCongested ?? input.path.queueCongested
  const queue = queueNormal + congestion * (queueCongested - queueNormal)
  return {
    customer: Math.max(1, customerHours + queue),
    recovery: Math.max(1, recoveryHours + queue * 0.5),
    congestion,
  }
}

export type ExactInvoice = { id: string; amount: number; arriveAt: number; deadlineAt: number }
export type ExactPath = {
  id: string
  bankId: string
  access: number
  customerHours: number
  recoveryHours: number
}

/** Exact on-time amount for a tiny day: each invoice takes one path, capital can reuse after recovery. */
export function solveExactDay(input: {
  invoices: ExactInvoice[]
  paths: ExactPath[]
  bankPool: Record<string, number>
  openingLiquid: number
}): { onTime: number; assignment: Record<string, string | null> } {
  const invoices = [...input.invoices].sort((a, b) => a.arriveAt - b.arriveAt || (a.id < b.id ? -1 : 1))
  let best = { onTime: -1, assignment: {} as Record<string, string | null> }

  const search = (
    index: number,
    liquid: number,
    bankLeft: Record<string, number>,
    pathLeft: Record<string, number>,
    recoveries: Array<{ at: number; amount: number }>,
    onTime: number,
    assignment: Record<string, string | null>
  ) => {
    if (index === invoices.length) {
      if (onTime > best.onTime) best = { onTime, assignment: { ...assignment } }
      return
    }
    const invoice = invoices[index]!
    let cash = liquid
    const due = recoveries.filter((row) => row.at <= invoice.arriveAt + 1e-9)
    for (const row of due) cash += row.amount
    const later = recoveries.filter((row) => row.at > invoice.arriveAt + 1e-9)

    assignment[invoice.id] = null
    search(index + 1, cash, bankLeft, pathLeft, later, onTime, assignment)

    for (const path of input.paths) {
      const take = Math.min(invoice.amount, cash, bankLeft[path.bankId] ?? 0, pathLeft[path.id] ?? 0)
      if (take + 1e-9 < invoice.amount) continue
      if (invoice.arriveAt + path.customerHours > invoice.deadlineAt + 1e-9) continue
      const nextBank = { ...bankLeft, [path.bankId]: (bankLeft[path.bankId] ?? 0) - take }
      const nextPath = { ...pathLeft, [path.id]: (pathLeft[path.id] ?? 0) - take }
      assignment[invoice.id] = path.id
      search(
        index + 1,
        cash - take,
        nextBank,
        nextPath,
        [...later, { at: invoice.arriveAt + path.recoveryHours, amount: take }],
        onTime + take,
        assignment
      )
    }
  }

  search(
    0,
    input.openingLiquid,
    { ...input.bankPool },
    Object.fromEntries(input.paths.map((path) => [path.id, path.access])),
    [],
    0,
    {}
  )
  return best
}

export function physicalDayBound(input: {
  accepted: number
  bankPools: number[]
  pathAccess: number[]
  receivingCaps: number[]
  openingLiquid: number
  reusable: boolean
}): number {
  const bank = input.bankPools.reduce((sum, value) => sum + value, 0)
  const paths = input.pathAccess.reduce((sum, value) => sum + value, 0)
  const receiving = input.receivingCaps.reduce((sum, value) => sum + value, 0)
  const capital = input.reusable ? input.openingLiquid * 2 : input.openingLiquid
  return Math.max(0, Math.min(input.accepted, bank, paths, receiving, capital))
}

export function bankingDayCount(cycles = WITHIN_BANK_CYCLES): number {
  let days = 0
  for (let cycle = 0; cycle < cycles; cycle++) {
    const date = new Date(Date.parse(WITHIN_BANK_START + 'T00:00:00.000Z') + cycle * 86400000)
    const weekday = date.getUTCDay()
    if (weekday !== 0 && weekday !== 6) days += 1
  }
  return days
}

export type OfflineInvoice = { id: string; amount: number; arriveAt: number; deadlineAt: number }

/** Day-ahead reference: knows today's invoices, current remaining, and true clocks. */
export function planOfflineDay(input: {
  invoices: OfflineInvoice[]
  paths: WithinBankPath[]
  remaining: Record<string, number>
  openingLiquid: number
  recoveries: Array<{ at: number; amount: number }>
  clocks: Record<string, { customer: number; recovery: number }>
}): Record<string, string | null> {
  const invoices = [...input.invoices].sort((a, b) => a.arriveAt - b.arriveAt || (a.id < b.id ? -1 : 1))
  let best = { onTime: -1, funded: -1, assignment: {} as Record<string, string | null> }

  const search = (
    index: number,
    liquid: number,
    remaining: Record<string, number>,
    recoveries: Array<{ at: number; amount: number }>,
    onTime: number,
    funded: number,
    assignment: Record<string, string | null>
  ) => {
    const leftover = invoices.slice(index).reduce((sum, invoice) => sum + invoice.amount, 0)
    if (onTime + leftover < best.onTime - 1e-9) return
    if (index === invoices.length) {
      if (onTime > best.onTime + 1e-9 || (Math.abs(onTime - best.onTime) <= 1e-9 && funded > best.funded)) {
        best = { onTime, funded, assignment: { ...assignment } }
      }
      return
    }
    const invoice = invoices[index]!
    let cash = liquid
    const due = recoveries.filter((row) => row.at <= invoice.arriveAt + 1e-9)
    for (const row of due) cash += row.amount
    const later = recoveries.filter((row) => row.at > invoice.arriveAt + 1e-9)

    assignment[invoice.id] = null
    search(index + 1, cash, remaining, later, onTime, funded, assignment)

    for (const path of input.paths) {
      const take = executableAmount(path, remaining, cash)
      if (take + 1e-9 < invoice.amount) continue
      const clocks = input.clocks[path.id] ?? { customer: path.customerHours, recovery: path.recoveryHours }
      const nextRemaining = { ...remaining }
      for (const id of pathResourceIds(path)) nextRemaining[id] = Math.max(0, (nextRemaining[id] ?? 0) - invoice.amount)
      assignment[invoice.id] = path.id
      const settledOnTime = invoice.arriveAt + clocks.customer <= invoice.deadlineAt + 1e-9
      search(
        index + 1,
        cash - invoice.amount,
        nextRemaining,
        [...later, { at: invoice.arriveAt + clocks.recovery, amount: invoice.amount }],
        onTime + (settledOnTime ? invoice.amount : 0),
        funded + invoice.amount,
        assignment
      )
    }
  }

  search(0, input.openingLiquid, { ...input.remaining }, [...input.recoveries], 0, 0, {})
  return best.assignment
}
