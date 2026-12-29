/**
 * Evidence-informed scoring beside the live desk decision.
 * This module never writes assignments, capital commitments or execution instructions.
 * Generated 22,400-path identities stay structural. Unknown room and record stay unknown.
 */

import type { RouteEvidence } from '../belief/types'
import {
  regimeAwareDelivery,
  type CapacityBelief,
  type PathSpec,
} from '../belief/capacityBelief'
import { buyerByDeskCardId, railByMachineId } from '../../settlement/register'
import { allocateObligation, type RouterPath } from './correlatedRouter'
import { enumeratePotentialPaths, type PotentialPath } from './pathUniverse'
import { SHORTLIST_PER_BANK, SHORTLIST_SIZE } from './pathShortlist'

export type DeskPair = { cardId: number; machineId: number; amount?: number }

export type EvidenceClass = 'observed' | 'inferred' | 'configured' | 'unknown'

export type KnownOrUnknown = number | 'unknown'

export type OperationalCandidate = {
  pathId: string
  cardId: number
  machineId: number
  mzBankId: string | 'unknown'
  zaBankId: string | 'unknown'
  rail: 'card_pos'
  evidenceClass: EvidenceClass
  observations: number
  routeChance: KnownOrUnknown
  inferredCap: KnownOrUnknown
  fromRecord: KnownOrUnknown
  toRecord: KnownOrUnknown
  score: KnownOrUnknown
  exclusion: string | null
}

export type GeneratedCandidateSummary = {
  considered: number
  structuralAccounts: true
  operationalBankPair: number
  inferredRouteChance: number
  scorable: number
  unknownRoom: number
  unknownRecord: number
  reason: string
}

export type ParallelRecommendation = {
  assignments: Array<{ cardId: number; machineId: number; amount: number }>
  deployedAmount: number
  deliveryProbability: number
  capitalRequired: number
  concentration: { cards: number; machines: number; mzBanks: number; zaBanks: number }
}

export type ParallelEvaluation = {
  failed: boolean
  failureReason: string | null
  considered: number
  generated: GeneratedCandidateSummary
  operationalConsidered: number
  operationalWithEvidence: number
  operationalScorable: number
  distinctScores: number
  excluded: Record<string, number>
  operationalShortlist: OperationalCandidate[]
  recommendation: ParallelRecommendation | null
  recommendationBlockedReason: string | null
  liveAssignments: Array<{ cardId: number; machineId: number; amount: number }>
  liveDeliveryProbability: number
  samePairsAsLive: boolean | null
  amountDeltaZar: number | null
  modelledDeliveryDelta: number | null
  completeness: {
    maskedRails: number
    generatedRoom: 'unknown'
    generatedRecord: 'unknown'
    operationalRoom: 'inferred_or_unknown'
    operationalRecord: 'observed_or_unknown'
  }
  latencyMs: number
}

function pathIdForPair(cardId: number, machineId: number): string {
  return `card${cardId}__pos${machineId}`
}

export function mzBankIdForDeskCard(cardId: number): string | null {
  const bank = buyerByDeskCardId(cardId)?.issuingBank || ''
  if (bank.includes('FNB')) return 'fnb_mz'
  if (bank.includes('Standard')) return 'standard_mz'
  if (bank.includes('BIM') || bank.includes('Millennium')) return 'bim'
  if (bank === 'BCI') return 'bci'
  if (bank.includes('Moza')) return 'moza'
  return null
}

export function zaBankIdForMachine(machineId: number): string | null {
  const rail = railByMachineId(machineId)
  if (!rail) return null
  if (rail.acquirer === 'fnb') return 'fnb_za'
  if (rail.acquirer === 'capitec') return 'capitec'
  return null
}

function conservativePathCap(belief: CapacityBelief, pathId: string): number {
  const row = belief.paths.find((path) => path.pathId === pathId)
  if (!row) return 0
  return Math.max(0, row.meanCapacity - row.sdCapacity)
}

function pairEvidence(evidence: RouteEvidence[], cardId: number, machineId: number): RouteEvidence[] {
  return evidence.filter(
    (row) =>
      row.attemptEligibility === 'eligible_submitted' &&
      String(row.cardId || '') === String(cardId) &&
      String(row.posTerminalId || '') === String(machineId),
  )
}

function terminalRate(rows: RouteEvidence[]): KnownOrUnknown {
  let success = 0
  let terminal = 0
  for (const row of rows) {
    if (row.kind === 'zar_available' || row.kind === 'settlement_credited') {
      success += 1
      terminal += 1
    } else if (row.kind === 'declined' || row.kind === 'reversed') {
      terminal += 1
    } else if (row.kind === 'captured' && row.settledZar != null && row.settledZar < row.requestedZar) {
      terminal += 1
    }
  }
  if (!(terminal > 0)) return 'unknown'
  return success / terminal
}

function cardRecord(evidence: RouteEvidence[], cardId: number): KnownOrUnknown {
  return terminalRate(
    evidence.filter(
      (row) => row.attemptEligibility === 'eligible_submitted' && String(row.cardId || '') === String(cardId),
    ),
  )
}

function machineRecord(evidence: RouteEvidence[], machineId: number): KnownOrUnknown {
  return terminalRate(
    evidence.filter(
      (row) =>
        row.attemptEligibility === 'eligible_submitted' && String(row.posTerminalId || '') === String(machineId),
    ),
  )
}

function bump(excluded: Record<string, number>, reason: string) {
  excluded[reason] = (excluded[reason] || 0) + 1
}

export function summariseGeneratedCandidates(
  universe: PotentialPath[],
  evidencedBankPairs: Set<string>,
  inferredChanceByBankPair: Map<string, number>,
): GeneratedCandidateSummary {
  let operationalBankPair = 0
  let inferredRouteChance = 0
  for (const path of universe) {
    const key = `${path.mzBankId}__${path.zaBankId}`
    if (evidencedBankPairs.has(key)) operationalBankPair += 1
    if (inferredChanceByBankPair.has(key)) inferredRouteChance += 1
  }
  return {
    considered: universe.length,
    structuralAccounts: true,
    operationalBankPair,
    inferredRouteChance,
    scorable: 0,
    unknownRoom: universe.length,
    unknownRecord: universe.length,
    reason:
      'Generated account identities are structural. Remaining room and account records are unobserved, and masked-rail observations are not treated as verified operational accounts.',
  }
}

function shortlistOperational(rows: OperationalCandidate[]): OperationalCandidate[] {
  const ranked = [...rows]
    .filter((row) => row.score !== 'unknown' && row.score > 0)
    .sort((a, b) => {
      const as = a.score === 'unknown' ? -1 : a.score
      const bs = b.score === 'unknown' ? -1 : b.score
      return bs - as || (a.pathId < b.pathId ? -1 : 1)
    })
  const short: OperationalCandidate[] = []
  const used: Record<string, number> = {}
  for (const row of ranked) {
    if (short.length === SHORTLIST_SIZE) break
    const mz = row.mzBankId
    const za = row.zaBankId
    if (mz === 'unknown' || za === 'unknown') continue
    if ((used[mz] || 0) >= SHORTLIST_PER_BANK || (used[za] || 0) >= SHORTLIST_PER_BANK) continue
    if (short.some((item) => item.mzBankId === mz && item.zaBankId === za && item.cardId === row.cardId)) continue
    short.push(row)
    used[mz] = (used[mz] || 0) + 1
    used[za] = (used[za] || 0) + 1
  }
  return short
}

function sharedCaps(
  pairs: DeskPair[],
  belief: CapacityBelief,
): { caps: Record<string, number>; groupsByPath: Record<string, string[]> } {
  const members = new Map<string, string[]>()
  const add = (group: string, pathId: string) => {
    const list = members.get(group) || []
    if (!list.includes(pathId)) list.push(pathId)
    members.set(group, list)
  }
  for (const pair of pairs) {
    const pathId = pathIdForPair(pair.cardId, pair.machineId)
    const issuer = (buyerByDeskCardId(pair.cardId)?.issuingBank || 'unknown')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
    add(`issuer:${issuer}`, pathId)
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

export function emptyParallelEvaluation(reason: string | null = null): ParallelEvaluation {
  return {
    failed: Boolean(reason),
    failureReason: reason,
    considered: 0,
    generated: {
      considered: 0,
      structuralAccounts: true,
      operationalBankPair: 0,
      inferredRouteChance: 0,
      scorable: 0,
      unknownRoom: 0,
      unknownRecord: 0,
      reason: reason || 'Parallel evaluation did not run.',
    },
    operationalConsidered: 0,
    operationalWithEvidence: 0,
    operationalScorable: 0,
    distinctScores: 0,
    excluded: {},
    operationalShortlist: [],
    recommendation: null,
    recommendationBlockedReason: reason,
    liveAssignments: [],
    liveDeliveryProbability: 0,
    samePairsAsLive: null,
    amountDeltaZar: null,
    modelledDeliveryDelta: null,
    completeness: {
      maskedRails: 0,
      generatedRoom: 'unknown',
      generatedRecord: 'unknown',
      operationalRoom: 'inferred_or_unknown',
      operationalRecord: 'observed_or_unknown',
    },
    latencyMs: 0,
  }
}

export function evaluateParallelRouting(input: {
  universe?: PotentialPath[]
  legalPairs: DeskPair[]
  evidence: RouteEvidence[]
  belief: CapacityBelief
  paths: PathSpec[]
  probe: number
  deployable: number
  liveAssignments: Array<{ cardId: number; machineId: number; amount: number }>
  liveDeliveryProbability: number
  maskedRails?: number
}): ParallelEvaluation {
  const started = Date.now()
  const universe = input.universe || enumeratePotentialPaths()
  const excluded: Record<string, number> = {}
  const evidencedBankPairs = new Set<string>()
  const inferredChanceByBankPair = new Map<string, number>()
  const operational: OperationalCandidate[] = []

  for (const pair of input.legalPairs) {
    const pathId = pathIdForPair(pair.cardId, pair.machineId)
    const mzBankId = mzBankIdForDeskCard(pair.cardId) || 'unknown'
    const zaBankId = zaBankIdForMachine(pair.machineId) || 'unknown'
    const rows = pairEvidence(input.evidence, pair.cardId, pair.machineId)
    const fromRecord = cardRecord(input.evidence, pair.cardId)
    const toRecord = machineRecord(input.evidence, pair.machineId)
    let routeChance: KnownOrUnknown = 'unknown'
    let inferredCap: KnownOrUnknown = 'unknown'
    let score: KnownOrUnknown = 'unknown'
    let exclusion: string | null = null
    let evidenceClass: EvidenceClass = 'unknown'

    if (mzBankId === 'unknown' || zaBankId === 'unknown') {
      exclusion = 'unknown_bank_mapping'
    } else if (!rows.length) {
      exclusion = 'missing_pair_evidence'
    } else {
      evidenceClass = 'observed'
      routeChance = regimeAwareDelivery(input.belief, input.paths, { [pathId]: input.probe })
      inferredCap = conservativePathCap(input.belief, pathId)
      evidencedBankPairs.add(`${mzBankId}__${zaBankId}`)
      const previous = inferredChanceByBankPair.get(`${mzBankId}__${zaBankId}`) || 0
      inferredChanceByBankPair.set(`${mzBankId}__${zaBankId}`, Math.max(previous, routeChance))
      if (fromRecord === 'unknown' || toRecord === 'unknown') {
        exclusion = 'missing_terminal_record'
        evidenceClass = 'inferred'
      } else if (!(inferredCap >= input.probe)) {
        score = 0
        exclusion = 'inferred_cap_below_probe'
      } else {
        // Ranking heuristic: modelled delivery only. Records stay separate to avoid double counting.
        score = routeChance
      }
    }

    if (exclusion) bump(excluded, exclusion)
    operational.push({
      pathId,
      cardId: pair.cardId,
      machineId: pair.machineId,
      mzBankId,
      zaBankId,
      rail: 'card_pos',
      evidenceClass,
      observations: rows.length,
      routeChance,
      inferredCap,
      fromRecord,
      toRecord,
      score,
      exclusion,
    })
  }

  const generated = summariseGeneratedCandidates(universe, evidencedBankPairs, inferredChanceByBankPair)
  bump(excluded, 'generated_unknown_room_or_record')
  excluded.generated_unknown_room_or_record = generated.considered

  const scorable = operational.filter((row) => row.score !== 'unknown' && row.score > 0)
  const short = shortlistOperational(operational)
  let recommendation: ParallelRecommendation | null = null
  let recommendationBlockedReason: string | null = null

  if (!short.length) {
    recommendationBlockedReason = operational.some((row) => row.observations > 0)
      ? 'No operational pair had a usable score after evidence, record and inferred-cap screens.'
      : 'No operational pair had eligible settlement evidence, so a parallel recommendation was not generated.'
  } else if (!(input.deployable > 0)) {
    recommendationBlockedReason = 'Deployable capital is zero, so a parallel allocation was not generated.'
  } else {
    const pairs = short.map((row) => ({ cardId: row.cardId, machineId: row.machineId }))
    const shared = sharedCaps(pairs, input.belief)
    const routerPaths: RouterPath[] = short.map((row) => ({
      id: row.pathId,
      accountId: 'zar',
      currency: 'ZAR',
      capGroup: row.pathId,
      capGroups: shared.groupsByPath[row.pathId] || [],
      fee: 0,
    }))
    const caps: Record<string, number> = { ...shared.caps }
    for (const row of short) {
      caps[row.pathId] = row.inferredCap === 'unknown' ? 0 : row.inferredCap
    }
    const grid = Math.max(500, Math.round(input.deployable / 8 / 500) * 500 || 500)
    const allocated = allocateObligation({
      obligation: input.deployable,
      paths: routerPaths,
      freeByAccount: { zar: input.deployable },
      caps,
      belief: input.belief,
      pathSpecs: input.paths,
      grid,
      rng: () => 0.5,
    })
    const assignments = allocated.amounts
      .map((row) => {
        const pair = short.find((item) => item.pathId === row.pathId)
        if (!pair || !(row.amount > 0)) return null
        return {
          cardId: pair.cardId,
          machineId: pair.machineId,
          amount: Math.floor((row.amount + 1e-9) * 100) / 100,
        }
      })
      .filter((row): row is { cardId: number; machineId: number; amount: number } => Boolean(row))
    recommendation = {
      assignments,
      deployedAmount: assignments.reduce((sum, row) => sum + row.amount, 0),
      deliveryProbability: allocated.deliveryProbability,
      capitalRequired: assignments.reduce((sum, row) => sum + row.amount, 0),
      concentration: {
        cards: new Set(assignments.map((row) => row.cardId)).size,
        machines: new Set(assignments.map((row) => row.machineId)).size,
        mzBanks: new Set(short.map((row) => row.mzBankId)).size,
        zaBanks: new Set(short.map((row) => row.zaBankId)).size,
      },
    }
  }

  const liveKeys = new Set(input.liveAssignments.map((row) => `${row.cardId}:${row.machineId}`))
  const recKeys = new Set((recommendation?.assignments || []).map((row) => `${row.cardId}:${row.machineId}`))
  const samePairsAsLive =
    recommendation == null
      ? null
      : liveKeys.size === recKeys.size && [...liveKeys].every((key) => recKeys.has(key))
  const liveAmount = input.liveAssignments.reduce((sum, row) => sum + row.amount, 0)
  const recAmount = recommendation?.deployedAmount ?? 0

  return {
    failed: false,
    failureReason: null,
    considered: universe.length + input.legalPairs.length,
    generated,
    operationalConsidered: operational.length,
    operationalWithEvidence: operational.filter((row) => row.observations > 0).length,
    operationalScorable: scorable.length,
    distinctScores: new Set(scorable.map((row) => String(row.score))).size,
    excluded,
    operationalShortlist: short,
    recommendation,
    recommendationBlockedReason,
    liveAssignments: input.liveAssignments,
    liveDeliveryProbability: input.liveDeliveryProbability,
    samePairsAsLive,
    amountDeltaZar: recommendation ? recAmount - liveAmount : null,
    modelledDeliveryDelta: recommendation ? recommendation.deliveryProbability - input.liveDeliveryProbability : null,
    completeness: {
      maskedRails: input.maskedRails || 0,
      generatedRoom: 'unknown',
      generatedRecord: 'unknown',
      operationalRoom: 'inferred_or_unknown',
      operationalRecord: 'observed_or_unknown',
    },
    latencyMs: Date.now() - started,
  }
}

export function safeParallelEvaluation(
  input: Parameters<typeof evaluateParallelRouting>[0],
): ParallelEvaluation {
  try {
    return evaluateParallelRouting(input)
  } catch (error) {
    const failed = emptyParallelEvaluation(error instanceof Error ? error.message : 'parallel evaluation failed')
    failed.liveAssignments = input.liveAssignments
    failed.liveDeliveryProbability = input.liveDeliveryProbability
    return failed
  }
}
