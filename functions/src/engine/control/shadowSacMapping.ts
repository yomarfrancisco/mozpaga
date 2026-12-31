/**
 * Shadow SAC mapping. Live payment assignment stays on the current engine.
 *
 * The frozen controller was trained on three named simulator paths: bank-a, bank-b, rail.
 * Those training paths had distinct capacity, speed and squeeze behaviour.
 * Live path IDs are card-POS names, and live priors currently give every path the
 * same capacity and squeeze parameters. This mapper therefore compresses the live
 * set into the three controller slots by current delivery, then capacity, then path ID.
 * That compression is permutation-invariant. It does not recreate the original
 * training roles, so a later live change still needs a representation review.
 */

import type { RouteEvidence } from '../belief/types'
import {
  defaultBeliefConfig,
  evidenceDay,
  filterCapacityBelief,
  observationsFromEvidence,
  regimeAwareDelivery,
  type CapacityBelief,
  type PathBelief,
  type PathSpec,
} from '../belief/capacityBelief'
import { emptyBooks } from './ledgers'
import { AMOUNT_SCALE, controllerAction, type SacWeights } from './sac'
import { LIVE_SAC_WEIGHTS } from './sacLiveWeights'
import type { ObservableCycle, SimAction } from '../simulator/corridorSim'

export const SHADOW_SAC_MAPPING_VERSION = 'sac-shadow-map-1'
export const SHADOW_SLOT_IDS = ['bank-a', 'bank-b', 'rail'] as const
export type ShadowSlotId = (typeof SHADOW_SLOT_IDS)[number]

export type ShadowDeskPair = { cardId: number; machineId: number }

export type RankedLivePath = {
  pathId: string
  cardId: number
  machineId: number
  delivery: number
  meanCapacity: number
  sdCapacity: number
}

export type ShadowSacMapping = {
  version: string
  slots: Record<ShadowSlotId, string[]>
  ranked: RankedLivePath[]
  action: SimAction
  budgets: Record<string, number>
  reserveZar: number
  replenishZar: number
}

function pathIdForPair(cardId: number, machineId: number): string {
  return `card${cardId}__pos${machineId}`
}

function pathIdForEvidence(row: RouteEvidence): string | null {
  if (row.cardId && row.posTerminalId) return `card${row.cardId}__pos${row.posTerminalId}`
  if ((row.channel || 'card') === 'eft') return row.eftCorridorId || row.issuerAcquirerPairId
  return row.issuerAcquirerPairId
}

function specsFor(pathIds: string[]): PathSpec[] {
  return pathIds.map((id) => ({
    id,
    groupId: id.split('__')[0] || id,
    mu: Math.log(80_000),
    rho: 0.85,
    sigma: 0.06,
    zeta: [0, -0.1, -0.24],
  }))
}

function originOf(evidence: RouteEvidence[], nowIso: string): string {
  const dates = evidence
    .map((row) => evidenceDay(row.eventAt))
    .filter((day): day is string => Boolean(day))
    .sort()
  return dates[0] || nowIso.slice(0, 10)
}

function liveBelief(evidence: RouteEvidence[], pathIds: string[], nowIso: string) {
  const origin = originOf(evidence, nowIso)
  const observations = observationsFromEvidence(evidence, pathIdForEvidence, origin)
  const ids = pathIds.length ? pathIds : ['unseen']
  const paths = specsFor(ids)
  const asOf = Math.max(
    0,
    Math.round((Date.parse(nowIso.slice(0, 10) + 'T00:00:00.000Z') - Date.parse(origin + 'T00:00:00.000Z')) / 86_400_000)
  )
  const belief = filterCapacityBelief(paths, observations, asOf, {
    ...defaultBeliefConfig(asOf + 3),
    particleCount: 160,
  })
  return { belief, paths }
}

function emptySlot(slot: ShadowSlotId): PathBelief {
  return {
    pathId: slot,
    groupId: slot,
    meanCapacity: 0,
    sdCapacity: 0,
    meanLogCapacity: 0,
    sdLogCapacity: 0,
    epsilon: 0,
    theta: [0, 0, 0],
    evidenceCount: 0,
    borrowedFromGroup: false,
  }
}

function slotFromPath(slot: ShadowSlotId, path: PathBelief): PathBelief {
  return { ...path, pathId: slot, groupId: slot }
}

function aggregateRail(paths: PathBelief[]): PathBelief {
  if (!paths.length) return emptySlot('rail')
  if (paths.length === 1) return slotFromPath('rail', paths[0]!)
  const meanCapacity = paths.reduce((sum, path) => sum + path.meanCapacity, 0)
  const variance = paths.reduce((sum, path) => sum + path.sdCapacity ** 2, 0)
  const evidenceCount = paths.reduce((sum, path) => sum + path.evidenceCount, 0)
  const theta: [number, number, number] = [0, 1, 2].map(
    (index) => paths.reduce((sum, path) => sum + path.theta[index]!, 0) / paths.length
  ) as [number, number, number]
  return {
    pathId: 'rail',
    groupId: 'rail',
    meanCapacity,
    sdCapacity: Math.sqrt(variance),
    meanLogCapacity: Math.log(Math.max(meanCapacity, 1e-9)),
    sdLogCapacity: paths.reduce((sum, path) => sum + path.sdLogCapacity, 0) / paths.length,
    epsilon: paths.reduce((sum, path) => sum + path.epsilon, 0) / paths.length,
    theta,
    evidenceCount,
    borrowedFromGroup: paths.some((path) => path.borrowedFromGroup),
  }
}

export function rankLivePaths(input: {
  legalPairs: ShadowDeskPair[]
  belief: CapacityBelief & { particles?: Array<{ regime: number; xi: number[]; weight: number }> }
  paths: PathSpec[]
  probe: number
}): RankedLivePath[] {
  const unique = new Map<string, ShadowDeskPair>()
  for (const pair of input.legalPairs) unique.set(pathIdForPair(pair.cardId, pair.machineId), pair)
  return Array.from(unique.values())
    .map((pair) => {
      const pathId = pathIdForPair(pair.cardId, pair.machineId)
      const beliefPath = input.belief.paths.find((path) => path.pathId === pathId)
      return {
        pathId,
        cardId: pair.cardId,
        machineId: pair.machineId,
        delivery: regimeAwareDelivery(input.belief, input.paths, { [pathId]: input.probe }),
        meanCapacity: beliefPath?.meanCapacity || 0,
        sdCapacity: beliefPath?.sdCapacity || 0,
      }
    })
    .sort((a, b) => {
      const deliveryGap = b.delivery - a.delivery
      if (Math.abs(deliveryGap) > 1e-9) return deliveryGap
      const capacityGap = b.meanCapacity - a.meanCapacity
      const noise = Math.max(a.sdCapacity, b.sdCapacity)
      if (Math.abs(capacityGap) > noise) return capacityGap
      return a.pathId.localeCompare(b.pathId)
    })
}

export function assignShadowSlots(ranked: RankedLivePath[]): Record<ShadowSlotId, string[]> {
  return {
    'bank-a': ranked[0] ? [ranked[0].pathId] : [],
    'bank-b': ranked[1] ? [ranked[1].pathId] : [],
    rail: ranked.slice(2).map((row) => row.pathId),
  }
}

function beliefForSlots(
  belief: CapacityBelief,
  slots: Record<ShadowSlotId, string[]>
): CapacityBelief {
  const byId = new Map(belief.paths.map((path) => [path.pathId, path]))
  const bankA = slots['bank-a'][0] ? byId.get(slots['bank-a'][0]) : undefined
  const bankB = slots['bank-b'][0] ? byId.get(slots['bank-b'][0]) : undefined
  const rail = slots.rail.map((id) => byId.get(id)).filter((path): path is PathBelief => Boolean(path))
  return {
    ...belief,
    paths: [
      bankA ? slotFromPath('bank-a', bankA) : emptySlot('bank-a'),
      bankB ? slotFromPath('bank-b', bankB) : emptySlot('bank-b'),
      aggregateRail(rail),
    ],
  }
}

export function runShadowSacMapping(input: {
  obligation: number
  availableCapital: number
  legalPairs: ShadowDeskPair[]
  evidence: RouteEvidence[]
  nowIso: string
  weights?: SacWeights
  rng?: () => number
}): ShadowSacMapping {
  const pathIds = [...new Set(input.legalPairs.map((pair) => pathIdForPair(pair.cardId, pair.machineId)))].sort()
  const { belief, paths } = liveBelief(input.evidence, pathIds, input.nowIso)
  const liveScale = Math.max(1, Math.max(input.availableCapital, input.obligation) / AMOUNT_SCALE)
  const probe = Math.max(500, Math.min(input.obligation, 5_000))
  const ranked = rankLivePaths({ legalPairs: input.legalPairs, belief, paths, probe })
  const slots = assignShadowSlots(ranked)
  const scaledBelief = beliefForSlots(
    {
      ...belief,
      paths: belief.paths.map((path) => ({
        ...path,
        meanCapacity: path.meanCapacity / liveScale,
        sdCapacity: path.sdCapacity / liveScale,
      })),
    },
    slots
  )
  const books = emptyBooks()
  books.assets.push({
    id: 'liquid-zar',
    accountId: 'zar',
    currency: 'ZAR',
    amount: Math.max(0, input.availableCapital) / liveScale,
    stage: 'liquid',
  })
  const view: ObservableCycle = {
    cycle: 0,
    date: input.nowIso.slice(0, 10),
    bankingDay: true,
    weekday: new Date(input.nowIso).getUTCDay(),
    hourSast: 9,
    books,
    belief: scaledBelief,
    observationsKnown: [],
    demand: input.obligation / liveScale,
    obligationsDue: input.obligation / liveScale,
    freeZar: Math.max(0, input.availableCapital) / liveScale,
  }
  const controlled = controllerAction(input.weights || LIVE_SAC_WEIGHTS, view, input.rng || (() => 0.3), true)
  const reserveZar = Math.max(0, (controlled.action.reserve.zar || 0) * liveScale)
  const replenishZar = controlled.action.replenish.reduce((sum, row) => sum + row.amount, 0) * liveScale
  const deployable = Math.max(0, Math.min(input.obligation, input.availableCapital - reserveZar))
  const slotBudget: Record<ShadowSlotId, number> = {
    'bank-a': Math.max(0, Math.min(deployable, (controlled.action.budgets['bank-a'] || 0) * liveScale)),
    'bank-b': Math.max(0, Math.min(deployable, (controlled.action.budgets['bank-b'] || 0) * liveScale)),
    rail: Math.max(0, Math.min(deployable, (controlled.action.budgets.rail || 0) * liveScale)),
  }
  const budgets: Record<string, number> = {}
  for (const slot of SHADOW_SLOT_IDS) {
    for (const pathId of slots[slot]) budgets[pathId] = slotBudget[slot]
  }
  return {
    version: SHADOW_SAC_MAPPING_VERSION,
    slots,
    ranked,
    action: controlled.action,
    budgets,
    reserveZar,
    replenishZar,
  }
}
