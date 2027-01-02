/**
 * Durable, paginated reconciliation of settled cycle commitments.
 * Processing is idempotent. A cycle that is already published is skipped.
 * Historical statements are never rebuilt from later capital movements.
 */

export const RECONCILE_PAGE_SIZE = 40
export const STALE_PENDING_MS = 60 * 60 * 1000

export type ReconcileIntentStatus =
  | 'awaiting_close'
  | 'needs_reconciliation'
  | 'closed'
  | 'snapshotted'
  | 'publication_failed'
  | 'published'
  | 'unrecoverable'

export type ReconcileCycle = {
  cycleDay: string
  settled: boolean
  intentStatus: ReconcileIntentStatus | null
  hasClose: boolean
  hasSnapshot: boolean
  publication: 'none' | 'pending' | 'failed' | 'finalized'
  recoverable: boolean
  unrecoverableReason: string | null
  pendingSinceMs: number | null
}

export type ReconcileCursor = {
  afterCycleDay: string | null
  claimedAtMs: number | null
  workerId: string | null
}

export type ReconcileMonitor = {
  considered: number
  published: number
  missingSnapshots: string[]
  unresolvedAccounting: string[]
  failedPublications: string[]
  stalePending: string[]
  unrecoverable: Array<{ cycleDay: string; reason: string }>
}

export function emptyMonitor(): ReconcileMonitor {
  return {
    considered: 0,
    published: 0,
    missingSnapshots: [],
    unresolvedAccounting: [],
    failedPublications: [],
    stalePending: [],
    unrecoverable: [],
  }
}

export function cycleNeedsReconcile(cycle: ReconcileCycle): boolean {
  if (!cycle.settled) return false
  if (cycle.intentStatus === 'unrecoverable') return false
  if (cycle.publication === 'finalized' && cycle.hasSnapshot) return false
  return true
}

export function classifyCycle(cycle: ReconcileCycle, nowMs: number): Partial<ReconcileMonitor> {
  const out: Partial<ReconcileMonitor> = {}
  if (cycle.intentStatus === 'unrecoverable' || (!cycle.recoverable && cycle.unrecoverableReason)) {
    out.unrecoverable = [
      { cycleDay: cycle.cycleDay, reason: cycle.unrecoverableReason || 'unrecoverable' },
    ]
    return out
  }
  if (!cycle.hasSnapshot) out.missingSnapshots = [cycle.cycleDay]
  if (cycle.intentStatus === 'needs_reconciliation' || cycle.intentStatus === 'awaiting_close') {
    out.unresolvedAccounting = [cycle.cycleDay]
  }
  if (cycle.publication === 'failed' || cycle.intentStatus === 'publication_failed') {
    out.failedPublications = [cycle.cycleDay]
  }
  if (
    cycle.publication !== 'finalized' &&
    cycle.pendingSinceMs != null &&
    nowMs - cycle.pendingSinceMs >= STALE_PENDING_MS
  ) {
    out.stalePending = [cycle.cycleDay]
  }
  return out
}

export function mergeMonitor(into: ReconcileMonitor, part: Partial<ReconcileMonitor>): void {
  if (part.missingSnapshots) into.missingSnapshots.push(...part.missingSnapshots)
  if (part.unresolvedAccounting) into.unresolvedAccounting.push(...part.unresolvedAccounting)
  if (part.failedPublications) into.failedPublications.push(...part.failedPublications)
  if (part.stalePending) into.stalePending.push(...part.stalePending)
  if (part.unrecoverable) into.unrecoverable.push(...part.unrecoverable)
}

export function selectReconcilePage(
  cycles: ReconcileCycle[],
  afterCycleDay: string | null,
  limit = RECONCILE_PAGE_SIZE
): { page: ReconcileCycle[]; nextAfterCycleDay: string | null; wrapped: boolean } {
  const ordered = cycles
    .filter((cycle) => cycle.settled)
    .slice()
    .sort((a, b) => a.cycleDay.localeCompare(b.cycleDay))
  if (ordered.length === 0) {
    return { page: [], nextAfterCycleDay: null, wrapped: false }
  }
  const start = afterCycleDay
    ? ordered.findIndex((cycle) => cycle.cycleDay > afterCycleDay)
    : 0
  const from = start < 0 ? 0 : start
  const wrapped = Boolean(afterCycleDay) && start < 0
  const sliceStart = wrapped ? 0 : from
  const page = ordered.slice(sliceStart, sliceStart + limit)
  const last = page[page.length - 1]
  const nextAfterCycleDay =
    last && ordered[ordered.length - 1]!.cycleDay !== last.cycleDay ? last.cycleDay : null
  return { page, nextAfterCycleDay, wrapped }
}

export function claimCursor(
  cursor: ReconcileCursor,
  workerId: string,
  nowMs: number,
  leaseMs = 4 * 60 * 1000
): ReconcileCursor | null {
  if (
    cursor.workerId &&
    cursor.workerId !== workerId &&
    cursor.claimedAtMs != null &&
    nowMs - cursor.claimedAtMs < leaseMs
  ) {
    return null
  }
  return { ...cursor, workerId, claimedAtMs: nowMs }
}

export async function runReconcilePass(params: {
  cycles: ReconcileCycle[]
  cursor: ReconcileCursor
  workerId: string
  nowMs: number
  process: (cycle: ReconcileCycle) => Promise<ReconcileCycle>
  pageSize?: number
}): Promise<{
  cursor: ReconcileCursor
  monitor: ReconcileMonitor
  processed: string[]
  skippedClaim: boolean
}> {
  const claimed = claimCursor(params.cursor, params.workerId, params.nowMs)
  if (!claimed) {
    return {
      cursor: params.cursor,
      monitor: emptyMonitor(),
      processed: [],
      skippedClaim: true,
    }
  }
  const { page, nextAfterCycleDay } = selectReconcilePage(
    params.cycles,
    claimed.afterCycleDay,
    params.pageSize
  )
  const monitor = emptyMonitor()
  const processed: string[] = []
  const byDay = new Map(params.cycles.map((cycle) => [cycle.cycleDay, cycle]))
  for (const cycle of page) {
    monitor.considered += 1
    mergeMonitor(monitor, classifyCycle(cycle, params.nowMs))
    if (!cycleNeedsReconcile(cycle)) continue
    const next = await params.process(cycle)
    byDay.set(cycle.cycleDay, next)
    processed.push(cycle.cycleDay)
    if (next.publication === 'finalized' && next.hasSnapshot) monitor.published += 1
    mergeMonitor(monitor, classifyCycle(next, params.nowMs))
  }
  return {
    cursor: {
      afterCycleDay: nextAfterCycleDay,
      claimedAtMs: null,
      workerId: null,
    },
    monitor,
    processed,
    skippedClaim: false,
  }
}
