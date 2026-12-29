/**
 * Score candidate account-rail paths and keep a short bank-spread list.
 * The sandbox uses this now. Live payments still assign money on the desk's
 * current eligible pairs; the live engine records this shortlist beside each decision.
 */

import type { PotentialPath, RailKind } from './pathUniverse'

export const SHORTLIST_SIZE = 8
export const SHORTLIST_PER_BANK = 2
export const RAIL_SCORE: Record<RailKind, number> = { eft: 1, card_pos: 0.9, card_gateway: 0.9 }

export type KnownNumber = number | 'unknown'

export type PathScoreInput = {
  path: PotentialPath
  routeChance: number | 'unknown'
  room: KnownNumber
  fromRecord: KnownNumber
  toRecord: KnownNumber
  probe: number
}

export type ScoredPath = {
  path: PotentialPath
  route: string
  room: KnownNumber
  score: number | 'unknown'
  chance: number | 'unknown'
  rail: RailKind
  from: string
  to: string
  mzBankId: string
  zaBankId: string | 'unknown'
}

export function scoreCandidatePath(input: PathScoreInput): ScoredPath {
  const zaBankId = input.path.zaBankId || 'unknown'
  const route = `${input.path.mzBankId}-${zaBankId}`
  if (
    input.routeChance === 'unknown' ||
    input.room === 'unknown' ||
    input.fromRecord === 'unknown' ||
    input.toRecord === 'unknown' ||
    zaBankId === 'unknown'
  ) {
    return {
      path: input.path,
      route,
      room: input.room,
      score: 'unknown',
      chance: input.routeChance,
      rail: input.path.rail,
      from: input.path.mzAccountId,
      to: input.path.zaAccountId,
      mzBankId: input.path.mzBankId,
      zaBankId,
    }
  }
  const room = input.room
  const score =
    room >= input.probe ? input.routeChance * RAIL_SCORE[input.path.rail] * input.fromRecord * input.toRecord : 0
  return {
    path: input.path,
    route,
    room,
    score,
    chance: input.routeChance,
    rail: input.path.rail,
    from: input.path.mzAccountId,
    to: input.path.zaAccountId,
    mzBankId: input.path.mzBankId,
    zaBankId,
  }
}

export function sortScoredPaths(rows: ScoredPath[]): ScoredPath[] {
  return [...rows].sort((a, b) => {
    const as = a.score === 'unknown' ? -1 : a.score
    const bs = b.score === 'unknown' ? -1 : b.score
    return bs - as || (a.path.id < b.path.id ? -1 : 1)
  })
}

/** Best first, one path per bank route, at most two paths for any one bank. */
export function shortlistScoredPaths(
  scored: ScoredPath[],
  limit = SHORTLIST_SIZE,
  perBank = SHORTLIST_PER_BANK,
): ScoredPath[] {
  const short: ScoredPath[] = []
  const used: Record<string, number> = {}
  for (const row of sortScoredPaths(scored)) {
    if (short.length === limit) break
    if (row.score === 'unknown' || !(row.score > 0)) continue
    if (row.zaBankId === 'unknown') continue
    if ((used[row.mzBankId] || 0) >= perBank || (used[row.zaBankId] || 0) >= perBank) continue
    if (short.some((item) => item.route === row.route)) continue
    short.push(row)
    used[row.mzBankId] = (used[row.mzBankId] || 0) + 1
    used[row.zaBankId] = (used[row.zaBankId] || 0) + 1
  }
  return short
}
