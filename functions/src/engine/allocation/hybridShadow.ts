/**
 * Asynchronous hybrid shadow. Reads a frozen decision snapshot and writes
 * only to an in-memory log. Failures never throw into the live path.
 * Production collection and activation stay off.
 */

import { allocateObligation, type AllocationResult, type RouterPath } from './correlatedRouter'
import type { CapacityBelief, PathSpec } from '../belief/capacityBelief'

export const HYBRID_SHADOW_SWITCH = {
  enabled: false,
  kill: true,
  maxPaths: 8,
  maxMs: 750,
  maxParticles: 120,
}

export type HybridShadowSnapshot = {
  capturedAt: string
  obligation: number
  paths: RouterPath[]
  freeByAccount: Record<string, number>
  caps: Record<string, number>
  belief: CapacityBelief & { particles: Array<{ regime: number; xi: number[]; weight: number }> }
  pathSpecs: PathSpec[]
  grid: number
  liveAmounts: Array<{ pathId: string; amount: number }>
}

export type HybridShadowRecord = {
  snapshot: HybridShadowSnapshot
  ok: boolean
  error: string | null
  hybrid: AllocationResult | null
  elapsedMs: number
  certificateKind: AllocationResult['certificateKind'] | 'unavailable'
  restricted: boolean
}

export type HybridShadowStats = {
  attempted: number
  succeeded: number
  failed: number
  killed: number
  timedOut: number
  rejected: number
}

const LOG: HybridShadowRecord[] = []
const STATS: HybridShadowStats = {
  attempted: 0,
  succeeded: 0,
  failed: 0,
  killed: 0,
  timedOut: 0,
  rejected: 0,
}

export function readHybridShadowLog(): HybridShadowRecord[] {
  return LOG.slice()
}

export function readHybridShadowStats(): HybridShadowStats {
  return { ...STATS }
}

export function clearHybridShadowLog(): void {
  LOG.length = 0
  STATS.attempted = 0
  STATS.succeeded = 0
  STATS.failed = 0
  STATS.killed = 0
  STATS.timedOut = 0
  STATS.rejected = 0
}

function minimiseSnapshot(snapshot: HybridShadowSnapshot): HybridShadowSnapshot {
  const paths = Array.isArray(snapshot.paths) ? snapshot.paths : []
  const pathSpecs = Array.isArray(snapshot.pathSpecs) ? snapshot.pathSpecs : []
  const particles = snapshot.belief && Array.isArray(snapshot.belief.particles) ? snapshot.belief.particles : []
  return {
    capturedAt: snapshot.capturedAt,
    obligation: snapshot.obligation,
    paths: paths.map((path) => ({
      id: path.id,
      accountId: path.accountId,
      currency: path.currency,
      capGroup: path.capGroup,
      capGroups: path.capGroups,
      fee: path.fee,
    })),
    freeByAccount: { ...snapshot.freeByAccount },
    caps: { ...snapshot.caps },
    belief: {
      ...(snapshot.belief || ({} as HybridShadowSnapshot['belief'])),
      particles: particles.slice(0, HYBRID_SHADOW_SWITCH.maxParticles).map((particle) => ({
        regime: particle.regime,
        xi: particle.xi.slice(),
        weight: particle.weight,
      })),
    },
    pathSpecs: pathSpecs.map((spec) => ({ ...spec })),
    grid: snapshot.grid,
    liveAmounts: Array.isArray(snapshot.liveAmounts)
      ? snapshot.liveAmounts.map((row) => ({ pathId: row.pathId, amount: row.amount }))
      : [],
  }
}

function rejectReason(snapshot: HybridShadowSnapshot): string | null {
  if (HYBRID_SHADOW_SWITCH.kill || !HYBRID_SHADOW_SWITCH.enabled) return 'shadow-disabled'
  if (!snapshot.paths?.length) return 'empty-paths'
  if (snapshot.paths.length > HYBRID_SHADOW_SWITCH.maxPaths) return 'path-limit'
  if (!(snapshot.grid > 0)) return 'invalid-grid'
  return null
}

export function runHybridShadow(snapshot: HybridShadowSnapshot): HybridShadowRecord {
  const started = Date.now()
  STATS.attempted += 1
  const blocked = rejectReason(snapshot)
  if (blocked) {
    STATS.rejected += 1
    if (blocked === 'shadow-disabled') STATS.killed += 1
    const record: HybridShadowRecord = {
      snapshot: minimiseSnapshot(snapshot),
      ok: false,
      error: blocked,
      hybrid: null,
      elapsedMs: Date.now() - started,
      certificateKind: 'unavailable',
      restricted: false,
    }
    LOG.push(record)
    return record
  }
  try {
    const frozen = minimiseSnapshot(snapshot)
    const hybrid = allocateObligation({
      obligation: frozen.obligation,
      paths: frozen.paths,
      freeByAccount: frozen.freeByAccount,
      caps: frozen.caps,
      belief: frozen.belief,
      pathSpecs: frozen.pathSpecs,
      grid: frozen.grid,
      residualMode: 'hybrid',
      rng: () => 0.3,
    })
    const elapsedMs = Date.now() - started
    if (elapsedMs > HYBRID_SHADOW_SWITCH.maxMs) {
      STATS.timedOut += 1
      STATS.failed += 1
      const record: HybridShadowRecord = {
        snapshot: frozen,
        ok: false,
        error: 'shadow-timeout',
        hybrid: null,
        elapsedMs,
        certificateKind: hybrid.certificateKind,
        restricted: hybrid.certificateKind === 'restricted-candidate-set',
      }
      LOG.push(record)
      return record
    }
    STATS.succeeded += 1
    const record: HybridShadowRecord = {
      snapshot: frozen,
      ok: true,
      error: null,
      hybrid,
      elapsedMs,
      certificateKind: hybrid.certificateKind,
      restricted: hybrid.certificateKind === 'restricted-candidate-set',
    }
    LOG.push(record)
    return record
  } catch (error) {
    STATS.failed += 1
    const record: HybridShadowRecord = {
      snapshot: minimiseSnapshot(snapshot),
      ok: false,
      error: error instanceof Error ? error.message : String(error),
      hybrid: null,
      elapsedMs: Date.now() - started,
      certificateKind: 'unavailable',
      restricted: false,
    }
    LOG.push(record)
    return record
  }
}

/** Live wrapper: compute the live result first, then shadow. Shadow errors stay local. */
export function withHybridShadow<T>(live: () => T, snapshot: HybridShadowSnapshot | null): T {
  const result = live()
  if (!snapshot) return result
  try {
    runHybridShadow(snapshot)
  } catch {
    /* shadow isolation */
  }
  return result
}

/** Research-only override. Production callers must not use this. */
export function setHybridShadowSwitchForResearch(input: Partial<typeof HYBRID_SHADOW_SWITCH>): void {
  Object.assign(HYBRID_SHADOW_SWITCH, input)
}
