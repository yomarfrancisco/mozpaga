/**
 * Replay past evidence through the capacity belief and policy B.
 * Reads only. Never writes a balance or marks settlement.
 */

import type { RouteEvidence } from '../belief/types'
import {
  cycleIndex,
  defaultBeliefConfig,
  filterCapacityBelief,
  observationsFromEvidence,
  type PathSpec,
} from './capacityBelief'
import { policyB } from './policies'
import { CONTROLLER_SWITCH, shadowRecord, type ShadowRecord } from './shadowLog'
import type { ObservableCycle } from './corridorSim'
import { emptyBooks } from './ledgers'

export type ReplayDecision = ShadowRecord & {
  executionDate: string
  knownObservationCount: number
  lateMessagesHeldBack: number
}

function pathIdFor(row: RouteEvidence): string | null {
  if ((row.channel || 'card') === 'eft') return row.eftCorridorId || row.issuerAcquirerPairId
  return row.issuerAcquirerPairId || row.cardIssuerBankId
}

function specsFor(pathIds: string[]): PathSpec[] {
  return pathIds.map((id) => ({
    id,
    groupId: id.split('__')[0] || id,
    mu: Math.log(80),
    rho: 0.85,
    sigma: 0.06,
    zeta: [0, -0.1, -0.24],
  }))
}

function datesOf(evidence: RouteEvidence[]): string[] {
  const dates = new Set<string>()
  for (const row of evidence) {
    dates.add(row.eventAt.slice(0, 10))
    dates.add((row.ingestedAt || row.eventAt).slice(0, 10))
  }
  return [...dates].sort()
}

export function replayEvidence(evidence: RouteEvidence[], originIso: string): {
  decisions: ReplayDecision[]
  wroteBalance: false
  markedSettled: false
} {
  if (CONTROLLER_SWITCH.enabled) {
    throw new Error('Replay refuses to run while the controller switch is on')
  }

  const usable = evidence.filter((row) => row.attemptEligibility === 'eligible_submitted')
  const observations = observationsFromEvidence(usable, pathIdFor, originIso)
  const pathIds = [...new Set(observations.map((row) => row.pathId))].sort()
  const paths = specsFor(pathIds.length ? pathIds : ['unseen'])
  const decisions: ReplayDecision[] = []

  for (const date of datesOf(usable)) {
    const cycle = cycleIndex(date, originIso)
    const known = observations.filter((observation) => observation.arrivedCycle <= cycle)
    const heldBack = observations.filter(
      (observation) => observation.executionCycle <= cycle && observation.arrivedCycle > cycle
    )
    const belief = filterCapacityBelief(paths, known, cycle, {
      ...defaultBeliefConfig(cycle + 1),
      particleCount: 120,
    })
    const demand = usable
      .filter((row) => row.eventAt.slice(0, 10) === date)
      .reduce((sum, row) => sum + Math.max(0, row.requestedZar), 0)
    const view: ObservableCycle = {
      cycle,
      date,
      bankingDay: true,
      weekday: new Date(date + 'T00:00:00.000Z').getUTCDay(),
      hourSast: 9,
      books: emptyBooks(),
      belief,
      observationsKnown: known,
      demand,
      obligationsDue: demand,
      freeZar: demand,
    }
    const proposed = policyB(view)
    const record = shadowRecord({
      view,
      proposed,
      corrected: proposed,
      propensity: 1,
      modelVersion: 'policy-b-replay-0',
      reasonIfFallback: 'replay ledger uses that day’s requested value; live balances are not read',
    })
    decisions.push({
      ...record,
      executionDate: date,
      knownObservationCount: known.length,
      lateMessagesHeldBack: heldBack.length,
    })
  }

  return { decisions, wroteBalance: false, markedSettled: false }
}
