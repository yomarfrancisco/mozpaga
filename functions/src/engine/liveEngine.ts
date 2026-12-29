/**
 * Live settlement engine: capacity belief, account-rail path universe, SAC budgets, paper allocator.
 * Every corridor path is live and addressable. Desk execution still assigns
 * amounts to the current legal settlement pairs. The engine does not mark settlement.
 */

import type { RouteEvidence } from './belief/types'
import {
  defaultBeliefConfig,
  evidenceDay,
  filterCapacityBelief,
  observationsFromEvidence,
  regimeAwareDelivery,
  type CapacityBelief,
  type PathSpec,
} from './belief/capacityBelief'
import { buyerByDeskCardId, railByMachineId } from '../settlement/register'
import { allocateObligation, type PathAmount, type RouterPath } from './allocation/correlatedRouter'
import { emptyBooks } from './control/ledgers'
import {
  CORRIDOR_BANKS,
  MZ_SETTLEMENT_ACCOUNTS,
  PATH_UNIVERSE_SIZE,
  SCORED_PATH_FLOOR,
  ZA_SETTLEMENT_ACCOUNTS,
  enumeratePotentialPaths,
  scoreLivePath,
  scorePotentialPaths,
  splitObligationAcrossUniverse,
} from './allocation/pathUniverse'
import { scoreCandidatePath, shortlistScoredPaths, type KnownNumber, type ScoredPath } from './allocation/pathShortlist'
import {
  emptyParallelEvaluation,
  safeParallelEvaluation,
  type ParallelEvaluation,
} from './allocation/parallelEvaluation'
import { AMOUNT_SCALE, controllerAction, type SacWeights } from './control/sac'
import { LIVE_SAC_WEIGHTS } from './control/sacLiveWeights'
import { CONTROLLER_SWITCH } from './control/shadowLog'
import { fitIfrTails, surrogateJt } from './allocation/surrogate'
import type { ObservableCycle } from './simulator/corridorSim'

export const LIVE_ENGINE_VERSION = 'settlement-engine-8'
export const LIVE_ACTIVE_PATHS = 8

export type DeskPair = { cardId: number; machineId: number; amount?: number }

export type LiveEngineDecision = {
  modelVersion: string
  enabled: boolean
  pathUniverse: number
  banks: number
  mzAccounts: number
  zaAccounts: number
  scoredFloor: number
  scoredPaths: number
  livePaths: number
  universePathsUsed: number
  universePlaced: number
  universeSplitFactored: boolean
  regime: [number, number, number]
  deliveryProbability: number
  optimalityGap: number
  surrogate: number
  reserveZar: number
  replenishZar: number
  budgets: Record<string, number>
  budgetGroups: Record<string, number>
  pathGroups: Record<string, string>
  assignments: Array<{ cardId: number; machineId: number; amount: number }>
  deployedAmount: number
  amounts: PathAmount[]
  pathShortlist: {
    scored: number
    distinct: number
    unknownRoom: boolean
    unknownRecord: boolean
    unknownZaBank: boolean
    short: Array<{
      pathId: string
      mzBankId: string
      zaBankId: string | 'unknown'
      rail: string
      room: KnownNumber
      score: number | 'unknown'
    }>
  }
  parallelEvaluation: ParallelEvaluation
}

function pathIdForPair(cardId: number, machineId: number): string {
  return `card${cardId}__pos${machineId}`
}

function emptyPathShortlist(): LiveEngineDecision['pathShortlist'] {
  return {
    scored: 0,
    distinct: 0,
    unknownRoom: true,
    unknownRecord: true,
    unknownZaBank: true,
    short: [],
  }
}

/** Record the sandbox shortlist beside a live decision. Unknown desk fields stay unknown. */
function recordLivePathShortlist(
  universe: ReturnType<typeof enumeratePotentialPaths>,
  probe: number,
): LiveEngineDecision['pathShortlist'] {
  try {
    const scored: ScoredPath[] = universe.map((path) =>
      scoreCandidatePath({
        path,
        routeChance: 'unknown',
        room: 'unknown',
        fromRecord: 'unknown',
        toRecord: 'unknown',
        probe,
      }),
    )
    const short = shortlistScoredPaths(scored)
    return {
      scored: scored.length,
      distinct: new Set(scored.map((row) => String(row.score))).size,
      unknownRoom: true,
      unknownRecord: true,
      unknownZaBank: false,
      short: short.map((row) => ({
        pathId: row.path.id,
        mzBankId: row.mzBankId,
        zaBankId: row.zaBankId,
        rail: row.rail,
        room: row.room,
        score: row.score,
      })),
    }
  } catch {
    return emptyPathShortlist()
  }
}

function issuerSlug(cardId: number): string {
  const bank = buyerByDeskCardId(cardId)?.issuingBank || 'unknown'
  return bank.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}

function mzBankIdForDeskCard(cardId: number): string | null {
  const bank = buyerByDeskCardId(cardId)?.issuingBank || ''
  if (bank.includes('FNB')) return 'fnb_mz'
  if (bank.includes('Standard')) return 'standard_mz'
  if (bank.includes('BIM') || bank.includes('Millennium')) return 'bim'
  if (bank === 'BCI') return 'bci'
  if (bank.includes('Moza')) return 'moza'
  return null
}

function conservativePathCap(
  belief: CapacityBelief,
  pathId: string
): number {
  const row = belief.paths.find((path) => path.pathId === pathId)
  if (!row) return 0
  return Math.max(0, row.meanCapacity - row.sdCapacity)
}

/** Paper eq. (5): paths that share a bank, card, acquirer or POS cannot count that liquidity twice. */
export function sharedResourceCaps(
  pairs: DeskPair[],
  belief: CapacityBelief
): { caps: Record<string, number>; groupsByPath: Record<string, string[]> } {
  const members = new Map<string, string[]>()
  const add = (group: string, pathId: string) => {
    const list = members.get(group) || []
    if (!list.includes(pathId)) list.push(pathId)
    members.set(group, list)
  }
  for (const pair of pairs) {
    const pathId = pathIdForPair(pair.cardId, pair.machineId)
    add(`issuer:${issuerSlug(pair.cardId)}`, pathId)
    add(`card:${pair.cardId}`, pathId)
    const rail = railByMachineId(pair.machineId)
    if (rail) add(`acquirer:${rail.acquirer}`, pathId)
    add(`pos:${pair.machineId}`, pathId)
  }
  const caps: Record<string, number> = {}
  const groupsByPath: Record<string, string[]> = {}
  for (const pair of pairs) groupsByPath[pathIdForPair(pair.cardId, pair.machineId)] = []
  for (const [group, pathIds] of members) {
    if (pathIds.length < 2) continue
    caps[group] = Math.max(...pathIds.map((pathId) => conservativePathCap(belief, pathId)))
    for (const pathId of pathIds) groupsByPath[pathId].push(group)
  }
  return { caps, groupsByPath }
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
  return { belief, paths, origin }
}

function prunePaths(
  pairs: DeskPair[],
  belief: CapacityBelief & { particles: Array<{ regime: number; xi: number[]; mu?: number[]; weight: number }> },
  pathSpecs: PathSpec[],
  probe: number
): DeskPair[] {
  return pairs
    .map((pair) => {
      const id = pathIdForPair(pair.cardId, pair.machineId)
      const delivery = regimeAwareDelivery(belief, pathSpecs, { [id]: probe })
      return { pair, delivery }
    })
    .sort((a, b) => b.delivery - a.delivery)
    .slice(0, LIVE_ACTIVE_PATHS)
    .map((row) => row.pair)
}

export function liveEngineEnabled(): boolean {
  return CONTROLLER_SWITCH.enabled && CONTROLLER_SWITCH.mode === 'live'
}

export function runLiveDeskEngine(input: {
  obligation: number
  availableCapital: number
  legalPairs: DeskPair[]
  evidence: RouteEvidence[]
  nowIso: string
  weights?: SacWeights
  rng?: () => number
}): LiveEngineDecision {
  const universe = enumeratePotentialPaths()
  const empty: LiveEngineDecision = {
    modelVersion: LIVE_ENGINE_VERSION,
    enabled: liveEngineEnabled(),
    pathUniverse: PATH_UNIVERSE_SIZE,
    banks: CORRIDOR_BANKS.length,
    mzAccounts: MZ_SETTLEMENT_ACCOUNTS,
    zaAccounts: ZA_SETTLEMENT_ACCOUNTS,
    scoredFloor: SCORED_PATH_FLOOR,
    scoredPaths: universe.length,
    livePaths: PATH_UNIVERSE_SIZE,
    universePathsUsed: 0,
    universePlaced: 0,
    universeSplitFactored: false,
    regime: [1, 0, 0],
    deliveryProbability: 0,
    optimalityGap: 0,
    surrogate: 0,
    reserveZar: 0,
    replenishZar: 0,
    budgets: {},
    budgetGroups: {},
    pathGroups: {},
    assignments: [],
    deployedAmount: 0,
    amounts: [],
    pathShortlist: emptyPathShortlist(),
    parallelEvaluation: emptyParallelEvaluation('Live engine did not run.'),
  }
  if (!liveEngineEnabled() || !(input.obligation > 0) || !input.legalPairs.length) return empty

  const pathIds = [...new Set(input.legalPairs.map((pair) => pathIdForPair(pair.cardId, pair.machineId)))]
  const { belief, paths } = liveBelief(input.evidence, pathIds, input.nowIso)
  const probeZar = Math.max(500, Math.min(input.obligation, 5_000))
  const deliveryByMzBank = new Map<string, number>()
  for (const pair of input.legalPairs) {
    const bankId = mzBankIdForDeskCard(pair.cardId)
    if (!bankId) continue
    const id = pathIdForPair(pair.cardId, pair.machineId)
    const delivery = regimeAwareDelivery(belief, paths, { [id]: probeZar })
    deliveryByMzBank.set(bankId, Math.max(deliveryByMzBank.get(bankId) || 0, delivery))
  }
  const bankDeliveries = [...deliveryByMzBank.values()]
  const corridorPrior = bankDeliveries.length
    ? bankDeliveries.reduce((sum, value) => sum + value, 0) / bankDeliveries.length
    : 0
  const deliveryOf = (path: { mzBankId: string; rail: string }) => {
    const delivery = deliveryByMzBank.get(path.mzBankId) ?? corridorPrior
    return path.rail === 'eft' ? delivery : delivery * 0.9
  }
  const scored = scorePotentialPaths(universe, deliveryOf)
  const liveOutsideSlice = [
    scoreLivePath(0, deliveryOf),
    scoreLivePath(Math.floor(PATH_UNIVERSE_SIZE / 2), deliveryOf),
    scoreLivePath(PATH_UNIVERSE_SIZE - 1, deliveryOf),
  ]
  if (liveOutsideSlice.some((path) => path.live !== true || !Number.isFinite(path.delivery))) {
    throw new Error('live corridor path could not be scored')
  }

  const liveScale = Math.max(1, Math.max(input.availableCapital, input.obligation) / AMOUNT_SCALE)
  const scaledBelief = {
    ...belief,
    paths: belief.paths.map((path) => ({
      ...path,
      meanCapacity: path.meanCapacity / liveScale,
      sdCapacity: path.sdCapacity / liveScale,
    })),
    particles: belief.particles.map((particle) => ({
      ...particle,
      xi: particle.xi.map((value) => value - Math.log(liveScale)),
      mu: particle.mu?.map((value) => value - Math.log(liveScale)),
    })),
  }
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
  const weights = input.weights || LIVE_SAC_WEIGHTS
  const controlled = controllerAction(weights, view, input.rng || Math.random, true)
  const reserveZar = Math.max(0, (controlled.action.reserve.zar || 0) * liveScale)
  const replenishZar = controlled.action.replenish.reduce((sum, row) => sum + row.amount, 0) * liveScale
  const deployable = Math.max(0, Math.min(input.obligation, input.availableCapital - reserveZar))
  const probe = Math.max(500, Math.min(deployable || input.obligation, 5_000))
  const active = prunePaths(input.legalPairs, belief, paths, probe)
  const budgetSlots = [
    (controlled.action.budgets['bank-a'] || 0) * liveScale,
    (controlled.action.budgets['bank-b'] || 0) * liveScale,
    (controlled.action.budgets.rail || 0) * liveScale,
  ]
  const groupNames = ['bank-a', 'bank-b', 'rail'] as const
  const budgetGroups: Record<string, number> = {
    'bank-a': Math.max(0, Math.min(deployable, budgetSlots[0] || 0)),
    'bank-b': Math.max(0, Math.min(deployable, budgetSlots[1] || 0)),
    rail: Math.max(0, Math.min(deployable, budgetSlots[2] || 0)),
  }
  const shared = sharedResourceCaps(active, belief)
  const routerPaths: RouterPath[] = active.map((pair, index) => {
    const id = pathIdForPair(pair.cardId, pair.machineId)
    return {
      id,
      accountId: 'zar',
      currency: 'ZAR',
      capGroup: groupNames[index < 2 ? index : 2],
      capGroups: shared.groupsByPath[id] || [],
      fee: 0,
    }
  })
  const caps: Record<string, number> = { ...budgetGroups, ...shared.caps }
  const budgets: Record<string, number> = {}
  const pathGroups: Record<string, string> = {}
  routerPaths.forEach((path) => {
    budgets[path.id] = budgetGroups[path.capGroup!] || 0
    pathGroups[path.id] = path.capGroup || 'rail'
  })
  const positiveCaps = Object.values(caps).filter((value) => value > 0)
  const tightestCap = positiveCaps.length ? Math.min(...positiveCaps) : deployable
  const grid = Math.max(1, Math.min(tightestCap, Math.max(500, Math.round(deployable / 8 / 500) * 500 || 500)))
  const allocated = allocateObligation({
    obligation: deployable,
    paths: routerPaths,
    freeByAccount: { zar: deployable },
    caps,
    belief,
    pathSpecs: paths,
    grid,
    rng: input.rng || Math.random,
  })
  const fitted = fitIfrTails(belief, paths)
  const amountMap: Record<string, number> = {}
  for (const row of allocated.amounts) amountMap[row.pathId] = row.amount
  const assignments = allocated.amounts
    .map((row) => {
      const pair = active.find((item) => pathIdForPair(item.cardId, item.machineId) === row.pathId)
      if (!pair || !(row.amount > 0)) return null
      return { cardId: pair.cardId, machineId: pair.machineId, amount: Math.floor((row.amount + 1e-9) * 100) / 100 }
    })
    .filter((row): row is { cardId: number; machineId: number; amount: number } => Boolean(row))
  const deployedAmount = assignments.reduce((sum, row) => sum + row.amount, 0)
  const universeSplit = splitObligationAcrossUniverse({ obligation: deployable || input.obligation })
  const pathShortlist = recordLivePathShortlist(universe, probe)
  const parallelEvaluation = safeParallelEvaluation({
    universe,
    legalPairs: input.legalPairs,
    evidence: input.evidence,
    belief,
    paths,
    probe,
    deployable,
    liveAssignments: assignments,
    liveDeliveryProbability: allocated.deliveryProbability,
  })

  return {
    modelVersion: LIVE_ENGINE_VERSION,
    enabled: true,
    pathUniverse: PATH_UNIVERSE_SIZE,
    banks: CORRIDOR_BANKS.length,
    mzAccounts: MZ_SETTLEMENT_ACCOUNTS,
    zaAccounts: ZA_SETTLEMENT_ACCOUNTS,
    scoredFloor: SCORED_PATH_FLOOR,
    scoredPaths: scored.length,
    livePaths: PATH_UNIVERSE_SIZE,
    universePathsUsed: universeSplit.pathsUsed,
    universePlaced: universeSplit.placed,
    universeSplitFactored: universeSplit.factored,
    regime: belief.regime,
    deliveryProbability: allocated.deliveryProbability,
    optimalityGap: allocated.optimalityGap,
    surrogate: surrogateJt(belief, fitted, amountMap),
    reserveZar,
    replenishZar,
    budgets,
    budgetGroups,
    pathGroups,
    assignments,
    deployedAmount,
    amounts: allocated.amounts,
    pathShortlist,
    parallelEvaluation,
  }
}
