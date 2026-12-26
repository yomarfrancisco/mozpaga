/**
 * Persist the paper capacity belief beside the live route-belief snapshots.
 * Reads evidence. Writes only the capacity summary. Does not move money.
 */

import * as admin from 'firebase-admin'
import type { RouteEvidence } from '../engine/belief/types'
import { attachStatedDeclineReasons } from '../belief/statedDeclineReasons'
import {
  defaultBeliefConfig,
  evidenceDay,
  filterCapacityBelief,
  observationsFromEvidence,
  type PathSpec,
} from '../engine/belief/capacityBelief'
import { CORRIDOR_BANKS, PATH_UNIVERSE_SIZE } from '../engine/allocation/pathUniverse'
import { LIVE_ENGINE_VERSION } from '../engine/liveEngine'

export const CAPACITY_BELIEFS_COLLECTION = 'capacityBeliefs'

function pathIdFor(row: RouteEvidence): string | null {
  if (row.cardId && row.posTerminalId) return `card${row.cardId}__pos${row.posTerminalId}`
  if ((row.channel || 'card') === 'eft') return row.eftCorridorId || row.issuerAcquirerPairId
  return row.issuerAcquirerPairId
}

export async function refreshCapacityBelief(evidence: RouteEvidence[]): Promise<void> {
  const usable = (await attachStatedDeclineReasons(evidence)).filter(
    (row) => row.attemptEligibility === 'eligible_submitted'
  )
  const origin =
    usable
      .map((row) => evidenceDay(row.eventAt))
      .filter((day): day is string => Boolean(day))
      .sort()[0] || new Date().toISOString().slice(0, 10)
  const observations = observationsFromEvidence(usable, pathIdFor, origin)
  const pathIds = [...new Set(observations.map((row) => row.pathId))].sort()
  const paths: PathSpec[] = (pathIds.length ? pathIds : ['unseen']).map((id) => ({
    id,
    groupId: id.split('__')[0] || id,
    mu: Math.log(80_000),
    rho: 0.85,
    sigma: 0.06,
    zeta: [0, -0.1, -0.24],
  }))
  const asOfIso = new Date().toISOString()
  const asOf = Math.max(
    0,
    Math.round((Date.parse(asOfIso.slice(0, 10) + 'T00:00:00.000Z') - Date.parse(origin + 'T00:00:00.000Z')) / 86_400_000)
  )
  const belief = filterCapacityBelief(paths, observations, asOf, {
    ...defaultBeliefConfig(asOf + 3),
    particleCount: 160,
  })
  await admin.firestore().collection(CAPACITY_BELIEFS_COLLECTION).doc('live').set(
    {
      modelVersion: LIVE_ENGINE_VERSION,
      asOf: asOfIso,
      origin,
      regime: belief.regime,
      pathUniverse: PATH_UNIVERSE_SIZE,
      banks: CORRIDOR_BANKS.length,
      paths: belief.paths,
      updatedAt: asOfIso,
    },
    { merge: true }
  )
}
