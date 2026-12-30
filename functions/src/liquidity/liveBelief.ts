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
import {
  CORRIDOR_BANKS,
  MZ_SETTLEMENT_ACCOUNTS,
  PATH_UNIVERSE_SIZE,
  SCORED_PATH_FLOOR,
  ZA_SETTLEMENT_ACCOUNTS,
  observedMaskedAccounts,
  receiveMaskedRail,
  resetMaskedRailRegister,
  type MaskedRailObservation,
} from '../engine/allocation/pathUniverse'
import { LIVE_ENGINE_VERSION } from '../engine/liveEngine'

export const CAPACITY_BELIEFS_COLLECTION = 'capacityBeliefs'
export const MASKED_RAILS_COLLECTION = 'maskedRails'

function pathIdFor(row: RouteEvidence): string | null {
  if (row.cardId && row.posTerminalId) return `card${row.cardId}__pos${row.posTerminalId}`
  if ((row.channel || 'card') === 'eft') return row.eftCorridorId || row.issuerAcquirerPairId
  return row.issuerAcquirerPairId
}

export async function refreshCapacityBelief(evidence: RouteEvidence[]): Promise<void> {
  try {
    await loadMaskedRails()
  } catch (error) {
    console.warn('[belief] masked rail load skipped', error)
  }
  const usable = (await attachStatedDeclineReasons(evidence)).filter(
    (row) =>
      row.attemptEligibility === 'eligible_submitted' &&
      row.trainEligible !== false &&
      row.recordOrigin !== 'hand_edit' &&
      row.recordOrigin !== 'planned' &&
      row.recordOrigin !== 'simulation' &&
      row.matchStatus !== 'unmatched' &&
      row.kind !== 'mzn_moved'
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
      mzAccounts: MZ_SETTLEMENT_ACCOUNTS,
      zaAccounts: ZA_SETTLEMENT_ACCOUNTS,
      scoredFloor: SCORED_PATH_FLOOR,
      concurrentSplit: true,
      observedMaskedAccounts: observedMaskedAccounts().length,
      paths: belief.paths,
      updatedAt: asOfIso,
    },
    { merge: true }
  )
}

export async function loadMaskedRails(): Promise<number> {
  resetMaskedRailRegister()
  const snap = await admin.firestore().collection(MASKED_RAILS_COLLECTION).limit(5_000).get()
  for (const doc of snap.docs) {
    const row = doc.data() as MaskedRailObservation & { rails?: MaskedRailObservation['rail'][] }
    const rails = row.rails?.length ? row.rails : row.rail ? [row.rail] : []
    for (const rail of rails) {
      try {
        receiveMaskedRail({ ...row, rail })
      } catch (error) {
        console.warn('[belief] masked rail row skipped', error)
      }
    }
  }
  return observedMaskedAccounts().length
}

/** Persist one ongoing masked rail observation. Last four or issuer ref only. */
export async function persistMaskedRail(observation: MaskedRailObservation) {
  const account = receiveMaskedRail(observation)
  await admin.firestore().collection(MASKED_RAILS_COLLECTION).doc(account.id).set(
    {
      country: account.country,
      bankId: account.bankId,
      holderId: account.holderId,
      unitId: account.unitId,
      subAccount: account.subAccount,
      settlementType: account.settlementType,
      last4: account.last4,
      rail: observation.rail,
      rails: account.rails,
      trust: account.trust,
      observedAt: observation.observedAt,
      updatedAt: new Date().toISOString(),
    },
    { merge: true }
  )
  return account
}
