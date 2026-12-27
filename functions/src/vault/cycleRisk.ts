/**
 * Cycle clock + unassessed delivery-risk payload.
 * risk, level and drivers are unavailable until a calibrated model lands.
 * Cycle rows are accounting records, not capital-return performance.
 */

import {
  buildCycleRiskIndicators,
  MIN_DEPLOYED_USDC,
  type CycleRiskIndicators,
} from './cycleRiskIndicators'

export const CYCLE_TARGET_HOURS = 24

export type CycleRiskLevel = 'unassessed'

export type CompletedCycle = {
  date: string
  filledUsdc: number | null
  demandUsdc: number | null
  accountingIntervalHours: number | null
  durationDefinition: 'committedAtMs_to_settledAtMs'
  capitalDeployed: boolean
  /** @deprecated Accounting interval only. Not capital-return time. */
  hours: number | null
  /** Always null. Schedule duration is not an on-time capital return. */
  onTime: null
}

export type CycleRiskAssessment = {
  status: 'unassessed' | 'empirical' | 'unavailable'
  empirical: boolean
  model: string | null
  asOfMs: number
  sources: {
    live: 'clock'
    cycles: 'accounting' | 'unavailable'
    risk: 'unavailable'
    drivers: 'unavailable'
    buffer: 'config'
  }
  historyStatus: 'insufficient' | 'observed'
  note: string
}

export const CYCLE_RISK_UNASSESSED_NOTE =
  'risk, level and drivers are unassessed. No calibrated delivery-risk model is published. cycles are vault accounting records: accountingIntervalHours is committedAtMs to settledAtMs, not capital-return time. Read indicators for observed operational data.'

type RawCycleHint = {
  cycleDay?: string
  status?: string
  atMs?: number
  committedAtMs?: number
  settledAtMs?: number
  lockHours?: number
  hours?: number
  filledUsdc?: number
  demandUsdc?: number
}

function sastParts(ms: number): {
  year: number
  month: number
  day: number
  hour: number
  minute: number
} {
  const d = new Date(ms + 2 * 3600_000)
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
    hour: d.getUTCHours(),
    minute: d.getUTCMinutes(),
  }
}

function sastToUtcMs(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number
): number {
  return Date.UTC(year, month - 1, day, hour - 2, minute, 0)
}

function cycleWindow(nowMs: number): { openAtMs: number; returnAtMs: number } {
  const p = sastParts(nowMs)
  const afterCutoff = p.hour > 15 || (p.hour === 15 && p.minute >= 0)
  let cy = p.year
  let cm = p.month
  let cd = p.day
  if (afterCutoff) {
    const next = new Date(Date.UTC(cy, cm - 1, cd + 1))
    cy = next.getUTCFullYear()
    cm = next.getUTCMonth() + 1
    cd = next.getUTCDate()
  }
  const openAtMs = sastToUtcMs(cy, cm, cd, 9, 0)
  const ret = new Date(Date.UTC(cy, cm - 1, cd + 1))
  const returnAtMs = sastToUtcMs(
    ret.getUTCFullYear(),
    ret.getUTCMonth() + 1,
    ret.getUTCDate(),
    9,
    0
  )
  return { openAtMs, returnAtMs }
}

function finiteOrNull(value: unknown): number | null {
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

function resolveAccountingCycles(hints: RawCycleHint[]): CompletedCycle[] {
  const mapped: Array<CompletedCycle & { atMs: number }> = []
  for (const h of hints) {
    const date = String(h.cycleDay || '').trim()
    if (!date) continue
    const status = String(h.status || '').trim()
    if (status !== 'settled') continue
    const settled = Number(h.settledAtMs) || 0
    const committed = Number(h.committedAtMs) || 0
    let interval: number | null = null
    if (settled > 0 && committed > 0 && settled > committed) {
      interval = Math.round(((settled - committed) / 3_600_000) * 10_000) / 10_000
    }
    const filled = finiteOrNull(h.filledUsdc)
    mapped.push({
      date,
      filledUsdc: filled,
      demandUsdc: finiteOrNull(h.demandUsdc),
      accountingIntervalHours: interval,
      durationDefinition: 'committedAtMs_to_settledAtMs',
      capitalDeployed: filled != null && filled >= MIN_DEPLOYED_USDC,
      hours: interval,
      onTime: null,
      atMs: settled || Number(h.atMs) || 0,
    })
  }
  mapped.sort((a, b) => a.atMs - b.atMs || a.date.localeCompare(b.date))
  const dedup = new Map<string, CompletedCycle & { atMs: number }>()
  for (const c of mapped) dedup.set(c.date, c)
  return Array.from(dedup.values())
    .slice(-30)
    .map(({ atMs: _atMs, ...row }) => row)
}

function unassessedAssessment(
  nowMs: number,
  cycles: CompletedCycle[]
): CycleRiskAssessment {
  const deployed = cycles.filter((c) => c.capitalDeployed).length
  return {
    status: 'unassessed',
    empirical: false,
    model: null,
    asOfMs: nowMs,
    sources: {
      live: 'clock',
      cycles: cycles.length ? 'accounting' : 'unavailable',
      risk: 'unavailable',
      drivers: 'unavailable',
      buffer: 'config',
    },
    historyStatus: deployed > 0 ? 'observed' : 'insufficient',
    note: CYCLE_RISK_UNASSESSED_NOTE,
  }
}

export function buildCycleRiskWire(params?: {
  nowMs?: number
  cycleHints?: RawCycleHint[]
  indicators?: CycleRiskIndicators
}) {
  const nowMs = params?.nowMs ?? Date.now()
  const cycles = resolveAccountingCycles(params?.cycleHints || [])
  const { openAtMs, returnAtMs } = cycleWindow(nowMs)
  const elapsedMs = Math.max(0, Math.min(returnAtMs - openAtMs, nowMs - openAtMs))
  const elapsedHours = Math.round((elapsedMs / 3_600_000) * 100) / 100
  return {
    cycles,
    live: {
      startedAt: openAtMs,
      elapsedHours,
      dueAt: returnAtMs,
    },
    risk: null,
    level: 'unassessed' as const,
    drivers: [] as Array<{ key: string; status: string; ok: boolean }>,
    buffer: { amount: 250_000 },
    assessment: unassessedAssessment(nowMs, cycles),
    indicators: params?.indicators ?? buildCycleRiskIndicators({ nowMs }),
  }
}
