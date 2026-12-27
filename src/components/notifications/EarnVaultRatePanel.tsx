'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { getFunctions, httpsCallable } from 'firebase/functions'
import { getFirebaseApp } from '@/lib/firebase'
import {
  buildRatePanelModel,
  formatRatePct,
  type RatePanelModel,
} from '@/lib/vault/ratePanel'
import { bankUsdcFillShares, thirtyDayChartTopPct } from '@/lib/vault/rateChartSeries'
import {
  CYCLE_TARGET_HOURS,
  displayRiskOutcomes,
  formatCycleDuration,
  formatRiskPct,
  type CycleRiskModel,
  type RawCycleHint,
} from '@/lib/vault/cycleRisk'
import {
  mapCapitalMetricsToCycleHints,
  useCycleRisk,
} from '@/hooks/useCycleRisk'
import type { CycleRiskIndicators, ObservedIndicator } from '@/lib/vault/cycleRiskIndicators'
import { useVaultStore } from '@/store/vault'
import { prefersReducedMotion } from '@/lib/deskSnap'
import { deskScrollClearPx } from '@/lib/desk/deskScrollClear'
import styles from './EarnVaultRatePanel.module.css'

type Tab = 'today' | '30d' | 'cycle'

export type PhantomRateCacheDisplay = {
  dailyReturnPct: number
  usdcSharePct: number
  bankSharePct: number
  riskLevelLabel: string
  onTimeLabel: string
  delayed: boolean
}

export type EarnVaultRatePanelProps = {
  numbersReady: boolean
  stale?: boolean
  cached?: PhantomRateCacheDisplay
  onFresh?: (patch: PhantomRateCacheDisplay) => void
  skelPulse?: boolean
}

type MetricsCycle = {
  cycleDay?: string
  status?: string
  atMs?: number
  cycleReturnPct?: number
  id?: string
}

type RawHistoryDay = {
  cycleDay: string
  atMs: number
  cycleReturnPct: number
}

type FloatSample = { atMs: number; usePct: number }

function mapHistory(raw: unknown): {
  history: RawHistoryDay[]
  deskCycles: MetricsCycle[]
  liveUseSamples: FloatSample[]
} {
  const obj = (raw || {}) as {
    rateSnapshots?: MetricsCycle[]
    recentCycles?: MetricsCycle[]
    opportunity?: { cycleDay?: string; status?: string; atMs?: number; cycleReturnPct?: number }
    floatSeries?: Array<{ atMs?: number; vaultInUsePct?: number }>
    floatLatest?: { atMs?: number; vaultInUsePct?: number }
  }
  const snaps = Array.isArray(obj.rateSnapshots) ? obj.rateSnapshots : []
  const recent = Array.isArray(obj.recentCycles) ? obj.recentCycles : []
  const history: RawHistoryDay[] = []
  for (const s of snaps) {
    const pct = Number(s.cycleReturnPct)
    if (!Number.isFinite(pct) || pct <= 0) continue
    const cycleDay = String(s.cycleDay || s.id || '')
    if (!cycleDay) continue
    history.push({
      cycleDay,
      atMs: Number(s.atMs) || 0,
      cycleReturnPct: pct,
    })
  }
  const seen = new Set<string>()
  const deduped: RawHistoryDay[] = []
  for (const h of history.sort((a, b) => b.atMs - a.atMs)) {
    if (seen.has(h.cycleDay)) continue
    seen.add(h.cycleDay)
    deduped.push(h)
    if (deduped.length >= 30) break
  }
  const deskCycles: MetricsCycle[] = [
    ...recent,
    ...(obj.opportunity ? [obj.opportunity] : []),
  ]
  // External USDC fill — used only to lift residual above bank base (never replace it).
  const liveUseSamples: FloatSample[] = []
  for (const s of Array.isArray(obj.floatSeries) ? obj.floatSeries : []) {
    const atMs = Number(s.atMs)
    const usePct = Number(s.vaultInUsePct)
    if (!Number.isFinite(atMs) || !Number.isFinite(usePct)) continue
    liveUseSamples.push({ atMs, usePct })
  }
  if (
    liveUseSamples.length === 0 &&
    obj.floatLatest &&
    Number.isFinite(Number(obj.floatLatest.atMs))
  ) {
    liveUseSamples.push({
      atMs: Number(obj.floatLatest.atMs),
      usePct: Number(obj.floatLatest.vaultInUsePct) || 0,
    })
  }
  return { history: deduped, deskCycles, liveUseSamples }
}

/** Darker warm grey — banks as primary float. */
const BANK_FILL = '#8A8580'
const BANK_FILL_FUTURE = 'rgba(138, 133, 128, 0.38)'
const USDC_FILL = 'rgba(171, 159, 242, 0.58)'
const USDC_FILL_FUTURE = 'rgba(171, 159, 242, 0.2)'
/** Thin tile-background gap between stack layers (SVG viewBox units). */
const STACK_GAP = 3.2

type StackEdge = { x: number; rateY: number; bankTop: number; usdcTop: number; usdcBottom: number }

function stackEdgesAt(
  x: number,
  rateY: number,
  baseY: number,
  bankShare01: number
): StackEdge {
  const share = Math.max(0, Math.min(1, bankShare01))
  const H = Math.max(0, baseY - rateY)
  const usable = Math.max(0, H - 2 * STACK_GAP)
  const bankH = usable * share
  const usdcH = usable * (1 - share)
  const bankTop = baseY - bankH
  const usdcBottom = bankTop - STACK_GAP
  const usdcTop = usdcBottom - usdcH
  return { x, rateY, bankTop, usdcTop, usdcBottom }
}

/** From 1200px the chart fills the card. Phone keeps the 320-wide drawing. */
function useChartWidth(fallback: number) {
  const [width, setWidth] = useState(fallback)
  const observerRef = useRef<ResizeObserver | null>(null)
  const ref = useCallback(
    (el: HTMLDivElement | null) => {
      observerRef.current?.disconnect()
      observerRef.current = null
      if (!el) return
      const sync = () => {
        const desktop = window.matchMedia('(min-width: 1200px)').matches
        const next = desktop ? Math.round(el.clientWidth) : fallback
        if (next > 0) setWidth(next)
      }
      sync()
      const observer = new ResizeObserver(sync)
      observer.observe(el)
      observerRef.current = observer
    },
    [fallback]
  )
  useEffect(() => () => observerRef.current?.disconnect(), [])
  return { ref, width }
}

function areaFromTop(edges: StackEdge[], topKey: 'bankTop' | 'usdcTop', bottomKey: 'base' | 'usdcBottom', baseY: number) {
  if (edges.length < 2) return ''
  let d = `M ${edges[0].x} ${edges[0][topKey]}`
  for (let i = 1; i < edges.length; i++) d += ` L ${edges[i].x} ${edges[i][topKey]}`
  for (let i = edges.length - 1; i >= 0; i--) {
    const y = bottomKey === 'base' ? baseY : edges[i].usdcBottom
    d += ` L ${edges[i].x} ${y}`
  }
  return `${d} Z`
}

function TodayChart({ model, delayed }: { model: RatePanelModel; delayed: boolean }) {
  const { ref, width: w } = useChartWidth(320)
  const h = 160
  const padX = 0
  const padTop = 10
  const padBottom = 4
  const plotH = h - padTop - padBottom
  const chartTop = model.todayChartTopPct || 1.3
  const xAt = (t: number) => padX + t * w
  const yRate = (rate: number) => padTop + (1 - rate / chartTop) * plotH
  const nowT = 0.5
  const rates = model.stepPoints
  const uses = model.usePoints || []
  const baseY = padTop + plotH

  const bankShareAt = (t: number, ratePct: number) => {
    let best = uses[0]
    for (const u of uses) {
      if (!best || Math.abs(u.t - t) < Math.abs(best.t - t)) best = u
    }
    const bankPct = best ? Number(best.bankPct) || 0 : 0
    return bankUsdcFillShares(bankPct, ratePct, chartTop).bankSharePct / 100
  }

  const steppedRatePath = (fromT: number, toT: number) => {
    const seg = rates.filter((p) => p.t >= fromT - 1e-9 && p.t <= toT + 1e-9)
    if (seg.length < 1) return ''
    let d = `M ${xAt(Math.max(seg[0].t, fromT))} ${yRate(seg[0].ratePct)}`
    for (let i = 1; i < seg.length; i++) {
      const prev = seg[i - 1]
      const cur = seg[i]
      d += ` L ${xAt(cur.t)} ${yRate(prev.ratePct)} L ${xAt(cur.t)} ${yRate(cur.ratePct)}`
    }
    return d
  }

  /** Stepped stack edges under the rate (banks + USDC with gaps). */
  const stackEdges = (fromT: number, toT: number): StackEdge[] => {
    const seg = rates.filter((p) => p.t >= fromT - 1e-9 && p.t <= toT + 1e-9)
    if (seg.length < 1) return []
    const edges: StackEdge[] = []
    const push = (t: number, rate: number) => {
      edges.push(
        stackEdgesAt(xAt(t), yRate(rate), baseY, bankShareAt(t, rate))
      )
    }
    push(Math.max(seg[0].t, fromT), seg[0].ratePct)
    for (let i = 1; i < seg.length; i++) {
      const prev = seg[i - 1]
      const cur = seg[i]
      // Horizontal step at prev rate, then vertical to cur.
      push(cur.t, prev.ratePct)
      push(cur.t, cur.ratePct)
    }
    return edges
  }

  const pastEnd = Math.max(0, Math.min(nowT, 1))
  const pastRatePath = steppedRatePath(0, pastEnd)
  const futureRatePath = steppedRatePath(pastEnd, 1)
  const pastEdges = stackEdges(0, pastEnd)
  const futureEdges = stackEdges(pastEnd, 1)
  const bankPastArea = areaFromTop(pastEdges, 'bankTop', 'base', baseY)
  const usdcPastArea = areaFromTop(pastEdges, 'usdcTop', 'usdcBottom', baseY)
  const bankFutureArea = areaFromTop(futureEdges, 'bankTop', 'base', baseY)
  const usdcFutureArea = areaFromTop(futureEdges, 'usdcTop', 'usdcBottom', baseY)

  const nowX = xAt(nowT)
  const nowY = yRate(model.dailyReturnPct)
  const nowFill = delayed ? '#9A5B0C' : '#AB9FF2'

  return (
    <div className={[styles.chartStage, styles.chartStageTight].join(' ')}>
      <div className={styles.chartPlot} ref={ref}>
        <svg
          className={styles.chart}
          viewBox={`0 0 ${w} ${h}`}
          preserveAspectRatio="none"
          role="img"
          aria-hidden
        >
          <defs>
            <pattern
              id="vaultForecastHatch"
              width="6"
              height="6"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(35)"
            >
              <line
                x1="0"
                y1="0"
                x2="0"
                y2="6"
                stroke="rgba(154, 150, 143, 0.55)"
                strokeWidth="1.5"
              />
            </pattern>
          </defs>
          {bankPastArea ? <path d={bankPastArea} fill={BANK_FILL} stroke="none" /> : null}
          {usdcPastArea ? <path d={usdcPastArea} fill={USDC_FILL} stroke="none" /> : null}
          {bankFutureArea ? (
            <>
              <path d={bankFutureArea} fill={BANK_FILL_FUTURE} stroke="none" />
              <path d={bankFutureArea} fill="url(#vaultForecastHatch)" stroke="none" />
            </>
          ) : null}
          {usdcFutureArea ? (
            <>
              <path d={usdcFutureArea} fill={USDC_FILL_FUTURE} stroke="none" />
              <path d={usdcFutureArea} fill="url(#vaultForecastHatch)" stroke="none" />
            </>
          ) : null}
          {pastRatePath ? (
            <path
              d={pastRatePath}
              fill="none"
              stroke="#18181B"
              strokeWidth="2.4"
              strokeLinejoin="miter"
              strokeLinecap="butt"
            />
          ) : null}
          {futureRatePath ? (
            <path
              d={futureRatePath}
              fill="none"
              stroke="#9A968F"
              strokeWidth="2.2"
              strokeDasharray="4 4"
              strokeLinejoin="miter"
              strokeLinecap="butt"
            />
          ) : null}
          <line
            x1={nowX}
            x2={nowX}
            y1={padTop}
            y2={baseY}
            stroke={nowFill}
            strokeWidth="1.25"
            strokeDasharray="3 3"
          />
          <circle
            cx={nowX}
            cy={nowY}
            r="6"
            fill={nowFill}
            stroke="#FFFFFF"
            strokeWidth="2.5"
          />
        </svg>
      </div>
      <div className={styles.axisRow} aria-hidden>
        <span>{model.axisLabels.start}</span>
        <span className={styles.axisNow}>{model.axisLabels.mid}</span>
        <span>{model.axisLabels.end}</span>
      </div>
    </div>
  )
}

function LayersLegend({
  usdcSharePct,
  bankSharePct,
}: {
  usdcSharePct: number
  bankSharePct: number
}) {
  return (
    <div className={styles.chartLegendToday} aria-hidden>
      <span className={styles.legendItem}>
        <span className={styles.legendRateLine} />
        Rate
      </span>
      <span className={styles.legendItem}>
        <span className={styles.legendUsdcSwatch} />
        USDC {Math.round(usdcSharePct)}%
      </span>
      <span className={styles.legendItem}>
        <span className={styles.legendBanksSwatch} />
        Banks {Math.round(bankSharePct)}%
      </span>
    </div>
  )
}

function Days30Chart({ model }: { model: RatePanelModel }) {
  const { ref, width: w } = useChartWidth(320)
  const days = [...model.history].sort((a, b) => a.atMs - b.atMs)
  if (days.length < 2) return null
  const h = 160
  const padX = 0
  const padTop = 10
  const padBottom = 4
  const plotH = h - padTop - padBottom
  const rates = days.map((d) => d.cycleReturnPct)
  const chartTop = thirtyDayChartTopPct(rates)
  const xAt = (i: number) => padX + (i / Math.max(1, days.length - 1)) * w
  const yRate = (rate: number) => padTop + (1 - rate / chartTop) * plotH
  const baseY = padTop + plotH

  const edges: StackEdge[] = days.map((d, i) => {
    const share =
      bankUsdcFillShares(d.usePct, d.cycleReturnPct, chartTop).bankSharePct / 100
    return stackEdgesAt(xAt(i), yRate(d.cycleReturnPct), baseY, share)
  })

  let rateLine = `M ${edges[0].x} ${edges[0].rateY}`
  for (let i = 1; i < edges.length; i++) {
    rateLine += ` L ${edges[i].x} ${edges[i].rateY}`
  }
  const bankArea = areaFromTop(edges, 'bankTop', 'base', baseY)
  const usdcArea = areaFromTop(edges, 'usdcTop', 'usdcBottom', baseY)
  const first = days[0]
  const mid = days[Math.floor(days.length / 2)]
  const last = days[days.length - 1]
  const labelFor = (atMs: number, fallback: string) => {
    if (!atMs) return fallback
    const sast = new Date(atMs + 2 * 3600_000)
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
    return `${sast.getUTCDate()} ${months[sast.getUTCMonth()]}`
  }

  return (
    <div className={[styles.chartStage, styles.chartStageTight].join(' ')}>
      <div className={styles.chartPlot} ref={ref}>
        <svg
          className={styles.chart}
          viewBox={`0 0 ${w} ${h}`}
          preserveAspectRatio="none"
          role="img"
          aria-hidden
        >
          {bankArea ? <path d={bankArea} fill={BANK_FILL} stroke="none" /> : null}
          {usdcArea ? <path d={usdcArea} fill={USDC_FILL} stroke="none" /> : null}
          <path
            d={rateLine}
            fill="none"
            stroke="#18181B"
            strokeWidth="2.2"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          <circle
            cx={xAt(days.length - 1)}
            cy={yRate(last.cycleReturnPct)}
            r="5"
            fill="#AB9FF2"
            stroke="#FFFFFF"
            strokeWidth="2"
          />
        </svg>
      </div>
      <div className={styles.axisRow} aria-hidden>
        <span>{labelFor(first.atMs, first.cycleDay)}</span>
        <span>{labelFor(mid.atMs, mid.cycleDay)}</span>
        <span>Today</span>
      </div>
    </div>
  )
}

function CycleChart({ cycle }: { cycle: CycleRiskModel }) {
  const { ref, width: w } = useChartWidth(320)
  const completed = cycle.cycles
  const n = completed.length
  const h = 136
  const padL = 6
  const padR = 28
  const padY = 10
  const innerW = w - padL - padR
  const innerH = h - padY * 2
  const maxH = Math.max(
    CYCLE_TARGET_HOURS * 1.15,
    ...completed.map((c) => c.hours),
    cycle.live.elapsedHours
  )
  const barCount = n + 1
  const gap = 2
  const barW = Math.max(2.5, (innerW - gap * (barCount - 1)) / barCount)
  const yAt = (hours: number) => padY + innerH - (hours / maxH) * innerH
  const targetY = yAt(CYCLE_TARGET_HOURS)
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  const labelFor = (date: string, atMs: number) => {
    if (atMs > 0) {
      const sast = new Date(atMs + 2 * 3600_000)
      return `${sast.getUTCDate()} ${months[sast.getUTCMonth()]}`
    }
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
    if (!m) return date
    return `${Number(m[3])} ${months[Number(m[2]) - 1]}`
  }
  const first = completed[0]
  const mid = completed[Math.floor(Math.max(0, n - 1) / 2)]
  const liveX = padL + n * (barW + gap)
  const liveFillH = (cycle.live.elapsedHours / maxH) * innerH
  const liveTrackH = (CYCLE_TARGET_HOURS / maxH) * innerH

  return (
    <div className={styles.chartStage}>
      <div className={styles.chartPlot} ref={ref}>
        <svg
          className={styles.chart}
          viewBox={`0 0 ${w} ${h}`}
          preserveAspectRatio="none"
          role="img"
          aria-hidden
        >
          <line
            x1={padL}
            x2={padL + innerW}
            y1={targetY}
            y2={targetY}
            stroke="#C4C4C8"
            strokeWidth="1.25"
            strokeDasharray="4 4"
          />
          <text
            x={w - 4}
            y={targetY + 3}
            textAnchor="end"
            fill="#A1A1AA"
            fontSize="9"
            fontWeight="500"
          >
            24 h
          </text>
          {completed.map((c, i) => {
            const x = padL + i * (barW + gap)
            const bh = Math.max(1, (c.hours / maxH) * innerH)
            const y = padY + innerH - bh
            const isLast = i === n - 1
            const fill = !c.onTime ? '#D98A1F' : isLast ? '#18181B' : '#CFCAD9'
            return (
              <rect
                key={c.date}
                x={x}
                y={y}
                width={barW}
                height={bh}
                rx={1.5}
                fill={fill}
              />
            )
          })}
          {/* Live track up to 24 h */}
          <rect
            x={liveX}
            y={padY + innerH - liveTrackH}
            width={barW}
            height={Math.max(1, liveTrackH)}
            rx={1.5}
            fill="rgba(171, 159, 242, 0.25)"
          />
          <rect
            x={liveX}
            y={padY + innerH - liveFillH}
            width={barW}
            height={Math.max(cycle.live.elapsedHours > 0 ? 2 : 0, liveFillH)}
            rx={1.5}
            fill="#AB9FF2"
          />
        </svg>
      </div>
      <div className={styles.cycleAxis} aria-hidden>
        {first ? (
          <span className={`${styles.cycleAxisLabel} ${styles.cycleAxisLabelStart}`}>
            {labelFor(first.date, first.atMs)}
          </span>
        ) : null}
        {mid ? (
          <span
            className={styles.cycleAxisLabel}
            style={{ left: `${((Math.floor((n - 1) / 2) + 0.5) / barCount) * 100}%` }}
          >
            {labelFor(mid.date, mid.atMs)}
          </span>
        ) : null}
        <span className={`${styles.cycleAxisLabel} ${styles.cycleAxisLabelEnd}`}>Now</span>
      </div>
    </div>
  )
}

function formatBufferUsdc(amount: number): string {
  return `${String(Math.round(Math.max(0, Number(amount) || 0))).replace(
    /\B(?=(\d{3})+(?!\d))/g,
    ' '
  )} USDC`
}

function deskHeaderPx(feed: HTMLElement): number {
  return deskScrollClearPx(feed)
}

function riskScrollTarget(feed: HTMLElement, el: HTMLElement): number {
  const header = deskHeaderPx(feed)
  return Math.max(
    0,
    feed.scrollTop + (el.getBoundingClientRect().top - feed.getBoundingClientRect().top) - header
  )
}

/** cubic-bezier(0.4, 0, 0.2, 1) — same as the card grow. */
function riskEase(t: number): number {
  const x = Math.min(1, Math.max(0, t))
  return x * x * (3 - 2 * x)
}

function animateFeedScroll(feed: HTMLElement, to: number, ms: number) {
  const from = feed.scrollTop
  if (ms <= 0 || from === to) {
    feed.scrollTop = to
    return () => {}
  }
  let raf = 0
  const start = performance.now()
  const step = (now: number) => {
    const t = Math.min(1, (now - start) / ms)
    feed.scrollTop = from + (to - from) * riskEase(t)
    if (t < 1) raf = window.requestAnimationFrame(step)
  }
  raf = window.requestAnimationFrame(step)
  return () => window.cancelAnimationFrame(raf)
}

function ArrowIcon() {
  return (
    <svg
      className={styles.riskArrowSvg}
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden
    >
      <path
        d="M4 6l4 4 4-4"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function formatObservedIndicator(ind: ObservedIndicator): string {
  if (ind.value == null || ind.status === 'unavailable') return 'Unavailable'
  const n = ind.value
  const body =
    ind.unit === 'percent'
      ? `${n}%`
      : ind.unit === 'USDC'
        ? `${n.toLocaleString('en-US')} USDC`
        : ind.unit === 'bps'
          ? `${n} bps`
          : String(n)
  return ind.status === 'stale' ? `${body} · stale` : body
}

const EARN_INDICATOR_ROWS: Array<{
  key: keyof CycleRiskIndicators
  label: string
}> = [
  { key: 'vaultUtilisationPct', label: 'Vault utilisation' },
  { key: 'remainingDemandUsdc', label: 'Remaining demand' },
  { key: 'fillUtilisationPct', label: 'Fill utilisation' },
  { key: 'cyclesWithDeployedCapital', label: 'Deployed-capital cycles' },
  { key: 'eurobondSpreadBps', label: 'Eurobond spread' },
  { key: 'usdcPegDeviationBps', label: 'USDC peg deviation' },
]

function RiskDetailPlaceholder({ pulse }: { pulse: boolean }) {
  return (
    <div className={styles.riskDetail} aria-hidden>
      <p className={styles.riskDetailKicker}>Observed indicators</p>
      <ul className={styles.outcomeList}>
        {[0, 1, 2].map((i) => (
          <li key={i} className={styles.outcomeRow}>
            <span className={skelClass(styles.skelBarDot, pulse)} />
            <span className={skelClass(styles.skelBarName, pulse)} />
            <span className={skelClass(styles.skelBarHint, pulse)} />
            <span className={skelClass(styles.skelBarPct, pulse)} />
          </li>
        ))}
      </ul>
    </div>
  )
}

function DeliveryRiskBlock({
  cycle,
  numbersReady,
  metricsReady,
  onTimeLine,
  skelPulse,
  onExpand,
}: {
  cycle: CycleRiskModel
  numbersReady: boolean
  metricsReady: boolean
  onTimeLine: string
  skelPulse: boolean
  onExpand?: () => void
}) {
  const [open, setOpen] = useState(false)
  const summaryRef = useRef<HTMLDivElement>(null)
  const prevScrollRef = useRef<number | null>(null)
  const stopScrollRef = useRef<(() => void) | null>(null)
  const outcomes = useMemo(() => displayRiskOutcomes(cycle.risk), [cycle.risk])
  const reduced = prefersReducedMotion()

  const toggle = () => {
    const next = !open
    const feed = document.querySelector('[data-desk-feed]') as HTMLElement | null
    stopScrollRef.current?.()
    stopScrollRef.current = null
    if (next) {
      prevScrollRef.current = feed?.scrollTop ?? 0
    }
    const target =
      next && feed && summaryRef.current
        ? riskScrollTarget(feed, summaryRef.current)
        : !next && feed
          ? prevScrollRef.current ?? feed.scrollTop
          : null
    setOpen(next)
    if (next) onExpand?.()
    if (!feed || target == null) return
    const ms = reduced ? 0 : 300
    stopScrollRef.current = animateFeedScroll(feed, target, ms)
  }

  return (
    <div className={styles.riskBlock}>
      <div className={styles.riskSummary} ref={summaryRef}>
        <div className={styles.riskSummaryCopy}>
          <span className={styles.riskKicker}>Delivery risk</span>
          {numbersReady ? (
            <span className={styles.riskLevel}>
              {cycle.assessment.empirical ? cycle.levelLabel : 'Unassessed'}
            </span>
          ) : (
            <span className={skelClass(styles.skelBarRisk, skelPulse)} aria-hidden />
          )}
        </div>
        <button
          type="button"
          className={styles.riskArrow}
          aria-expanded={open}
          aria-label={open ? 'Hide delivery risk detail' : 'Show delivery risk detail'}
          onClick={toggle}
        >
          <ArrowIcon />
        </button>
      </div>
      {cycle.risk ? (
        <div className={styles.riskBar} aria-hidden>
          {displayRiskOutcomes(cycle.risk)
            .filter((p) => p.pct > 0)
            .map((p) => (
              <span
                key={p.key}
                className={styles.riskSeg}
                style={{ flexGrow: p.pct, background: p.color }}
              />
            ))}
        </div>
      ) : null}
      {numbersReady ? (
        <p className={styles.riskOnTime}>{onTimeLine}</p>
      ) : (
        <span className={skelClass(styles.skelBarOnTime, skelPulse)} aria-hidden />
      )}

      <div
        className={[styles.riskReveal, open ? styles.riskRevealOpen : ''].filter(Boolean).join(' ')}
      >
        <div className={styles.riskRevealInner} aria-hidden={!open}>
          <div className={styles.riskOpened}>
            {metricsReady ? (
              <>
                {cycle.risk ? (
                  <div className={styles.riskDetail}>
                    <p className={styles.riskDetailKicker}>When today&apos;s USDC comes back</p>
                    <ul className={styles.outcomeList}>
                      {outcomes.map((o) => (
                        <li key={o.key} className={styles.outcomeRow}>
                          <span
                            className={styles.outcomeDot}
                            style={{ background: o.color }}
                            aria-hidden
                          />
                          <span className={styles.outcomeName}>{o.label}</span>
                          <span className={styles.outcomeHint}>{o.window}</span>
                          <span className={styles.outcomePct}>{formatRiskPct(o.pct)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <div className={styles.riskDetail}>
                    <p className={styles.riskDetailKicker}>Assessment</p>
                    <p className={styles.statSub}>
                      Insufficient data. No calibrated delivery-risk model is published.
                    </p>
                  </div>
                )}

                <div className={styles.bufferNote} role="note">
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden
                  >
                    <path d="M12 3l8 3v6c0 4.5-3.2 7.8-8 9-4.8-1.2-8-4.5-8-9V6z" />
                  </svg>
                  <span>
                    A buffer covers the first{' '}
                    <strong>{formatBufferUsdc(cycle.buffer.amount)}</strong> of any loss.
                  </span>
                </div>

                <div className={styles.riskDetail}>
                  <p className={styles.riskDetailKicker}>Observed indicators</p>
                  <div className={styles.driverList}>
                    {EARN_INDICATOR_ROWS.map((row) => {
                      const ind = cycle.indicators[row.key]
                      return (
                        <div key={row.key} className={styles.driverRow}>
                          <span className={styles.driverName}>{row.label}</span>
                          <span className={styles.driverHint}>{ind.definition}</span>
                          <span className={styles.driverChip}>{formatObservedIndicator(ind)}</span>
                        </div>
                      )
                    })}
                  </div>
                </div>
              </>
            ) : (
              <>
                <RiskDetailPlaceholder pulse={skelPulse} />
                <div className={styles.bufferNote} role="note" aria-busy="true">
                  <span className={skelClass(styles.skelBarBuffer, skelPulse)} />
                </div>
                <div className={styles.riskDetail} aria-hidden>
                  <p className={styles.riskDetailKicker}>What drives it</p>
                  <div className={styles.driverList}>
                    {[0, 1, 2].map((i) => (
                      <div key={i} className={styles.driverRow}>
                        <span className={skelClass(styles.skelBarName, skelPulse)} />
                        <span className={skelClass(styles.skelBarHint, skelPulse)} />
                        <span className={skelClass(styles.skelBarChip, skelPulse)} />
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}

            <p className={styles.riskFoot}>
              Higher risk, higher return. Your agent sees the full detail.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}

function ChartReveal({
  ready,
  children,
}: {
  ready: boolean
  children: ReactNode
}) {
  const reduced = prefersReducedMotion()
  if (!ready) {
    return <div className={styles.chartPlaceholder} aria-hidden />
  }
  return (
    <div
      className={[
        styles.chartReveal,
        reduced ? styles.chartRevealInstant : styles.chartRevealIn,
      ].join(' ')}
    >
      {children}
    </div>
  )
}

function skelClass(extra: string, pulse: boolean) {
  return [styles.skelBar, extra, pulse ? '' : styles.skelPaused].filter(Boolean).join(' ')
}

function StatValueSkeleton({ pulse }: { pulse: boolean }) {
  return <span className={skelClass(styles.skelBarStat, pulse)} aria-hidden />
}

function LegendSkeleton({ pulse }: { pulse: boolean }) {
  return (
    <div className={styles.chartLegendToday} aria-hidden>
      <span className={skelClass(styles.skelBarLegend, pulse)} />
      <span className={skelClass(styles.skelBarLegend, pulse)} />
      <span className={skelClass(styles.skelBarLegend, pulse)} />
    </div>
  )
}

export function EarnVaultRatePanel({
  numbersReady,
  stale = false,
  cached,
  onFresh,
  skelPulse = true,
}: EarnVaultRatePanelProps) {
  const position = useVaultStore((s) => s.position)
  const hydrated = useVaultStore((s) => s.hydrated)
  const [tab, setTab] = useState<Tab>('today')
  const [history, setHistory] = useState<RawHistoryDay[]>([])
  const [deskCycles, setDeskCycles] = useState<MetricsCycle[]>([])
  const [liveUseSamples, setLiveUseSamples] = useState<FloatSample[]>([])
  const [cycleHints, setCycleHints] = useState<RawCycleHint[]>([])
  const [indicators, setIndicators] = useState<CycleRiskIndicators | undefined>()
  const [metricsReady, setMetricsReady] = useState(false)
  const metricsFetchRef = useRef(false)

  const loadCapitalMetrics = useMemo(
    () => async () => {
      if (metricsFetchRef.current) return
      metricsFetchRef.current = true
      try {
        const fn = httpsCallable(
          getFunctions(getFirebaseApp(), 'us-central1'),
          'vault_capitalMetrics'
        )
        const res = await fn({})
        const mapped = mapHistory(res.data)
        setHistory(mapped.history)
        setDeskCycles(mapped.deskCycles)
        setLiveUseSamples(mapped.liveUseSamples)
        setCycleHints(mapCapitalMetricsToCycleHints(res.data))
        const nextIndicators = (res.data as { indicators?: CycleRiskIndicators } | undefined)
          ?.indicators
        if (nextIndicators) setIndicators(nextIndicators)
        setMetricsReady(true)
      } catch {
        metricsFetchRef.current = false
      }
    },
    []
  )

  useEffect(() => {
    if (!numbersReady) return
    const id = window.setTimeout(() => {
      void loadCapitalMetrics()
    }, 1500)
    return () => window.clearTimeout(id)
  }, [numbersReady, loadCapitalMetrics])

  useEffect(() => {
    if (tab === '30d' || tab === 'cycle') void loadCapitalMetrics()
  }, [tab, loadCapitalMetrics])

  const model = useMemo(
    () =>
      buildRatePanelModel({
        position,
        nowMs: Date.now(),
        history,
        deskCycles,
        liveUseSamples,
      }),
    [position, history, deskCycles, liveUseSamples]
  )
  const cycle = useCycleRisk(Date.now(), {
    delayed: model.delayed,
    hoursLate: model.hoursLate,
    cycleHints,
    indicators,
    fetchEnabled: false,
  })
  const lastCycleLabel =
    cycle.assessment.historyStatus === 'insufficient' || cycle.lastCycleHours == null
      ? 'Insufficient history'
      : formatCycleDuration(cycle.lastCycleHours)

  const liveDailyPct = model.dailyReturnPct
  const liveUsdcShare = model.usdcSharePct
  const liveBankShare = model.bankSharePct
  const showCached = numbersReady && stale && cached
  const dailyReturnPct = showCached ? cached.dailyReturnPct : liveDailyPct
  const usdcSharePct = showCached ? cached.usdcSharePct : liveUsdcShare
  const bankSharePct = showCached ? cached.bankSharePct : liveBankShare
  const liveRiskLevelLabel = cycle.assessment.empirical ? cycle.levelLabel : 'Unassessed'
  const riskLevelLabel = showCached ? cached.riskLevelLabel : liveRiskLevelLabel
  const onTimeLine = showCached
    ? cached.onTimeLabel
    : cycle.assessment.historyStatus === 'insufficient'
      ? 'Insufficient data'
      : `On time ${cycle.onTimeCount} of ${cycle.onTimeTotal} days`
  const pillDelayed = showCached ? cached.delayed : model.delayed

  useEffect(() => {
    if (!hydrated || stale || !metricsReady || !onFresh) return
    onFresh({
      dailyReturnPct: liveDailyPct,
      usdcSharePct: liveUsdcShare,
      bankSharePct: liveBankShare,
      riskLevelLabel: liveRiskLevelLabel,
      onTimeLabel:
        cycle.assessment.historyStatus === 'insufficient'
          ? 'Insufficient data'
          : `On time ${cycle.onTimeCount} of ${cycle.onTimeTotal} days`,
      delayed: model.delayed,
    })
  }, [
    hydrated,
    stale,
    metricsReady,
    onFresh,
    liveDailyPct,
    liveUsdcShare,
    liveBankShare,
    liveRiskLevelLabel,
    cycle.onTimeCount,
    cycle.onTimeTotal,
    model.delayed,
  ])

  const pickTab = (next: Tab) => {
    setTab(next)
    if (next === '30d' || next === 'cycle') void loadCapitalMetrics()
  }

  return (
    <div className={styles.wrap}>
      <section className={styles.panel} aria-label="Vault rate">
        <div className={styles.panelTop}>
          <div className={styles.tabs} role="tablist" aria-label="Rate range">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'today'}
              className={[styles.tab, tab === 'today' ? styles.tabActive : ''].filter(Boolean).join(' ')}
              onClick={() => pickTab('today')}
            >
              Today
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === '30d'}
              className={[styles.tab, tab === '30d' ? styles.tabActive : ''].filter(Boolean).join(' ')}
              onClick={() => pickTab('30d')}
            >
              30 days
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'cycle'}
              className={[styles.tab, tab === 'cycle' ? styles.tabActive : ''].filter(Boolean).join(' ')}
              onClick={() => pickTab('cycle')}
            >
              Cycle
            </button>
          </div>
          <button
            type="button"
            className={[styles.pill, pillDelayed ? styles.pillLate : styles.pillOk].join(' ')}
            onClick={() => pickTab('cycle')}
            aria-label={pillDelayed ? 'Delayed — view Cycle' : 'On time — view Cycle'}
          >
            <span className={styles.pillDot} aria-hidden />
            {!numbersReady ? (
              <span className={skelClass(styles.skelBarPill, skelPulse)} aria-hidden />
            ) : pillDelayed ? (
              'Delayed'
            ) : (
              'On time'
            )}
          </button>
        </div>

        <div className={styles.panelBody}>
          {tab === 'today' ? (
            <div className={styles.tabPane}>
              <div className={styles.statBlock}>
                <p className={styles.statLabel}>Daily return</p>
                <div className={styles.statValueRow}>
                  {numbersReady ? (
                    <p className={styles.statValue}>{formatRatePct(dailyReturnPct)}</p>
                  ) : (
                    <StatValueSkeleton pulse={skelPulse} />
                  )}
                </div>
                {numbersReady ? (
                  <LayersLegend usdcSharePct={usdcSharePct} bankSharePct={bankSharePct} />
                ) : (
                  <LegendSkeleton pulse={skelPulse} />
                )}
                {numbersReady && pillDelayed ? (
                  <p className={styles.lateLine}>
                    Up from {formatRatePct(model.onTimeRatePct)}. Deliveries are running late.
                  </p>
                ) : null}
              </div>
              <ChartReveal ready={numbersReady}>
                <TodayChart model={model} delayed={pillDelayed} />
              </ChartReveal>
            </div>
          ) : null}

          {tab === '30d' ? (
            <div className={styles.tabPane}>
              <div className={styles.statBlock}>
                <p className={styles.statLabel}>
                  {model.historyIllustrative ? 'Illustrative 30 days' : 'Last 30 days'}
                </p>
                <div className={styles.statValueRow}>
                  {numbersReady ? (
                    <p className={styles.statValue}>
                      {model.total30dPct != null ? formatRatePct(model.total30dPct) : '—'}
                    </p>
                  ) : (
                    <StatValueSkeleton pulse={skelPulse} />
                  )}
                </div>
                {numbersReady && model.avgUsdcSharePct30d != null && model.avgBankSharePct30d != null ? (
                  <LayersLegend
                    usdcSharePct={model.avgUsdcSharePct30d}
                    bankSharePct={model.avgBankSharePct30d}
                  />
                ) : !numbersReady ? (
                  <LegendSkeleton pulse={skelPulse} />
                ) : null}
              </div>
              {numbersReady && model.historyIllustrative ? (
                <p className={styles.statSub}>
                  Illustrative series. This is not historical vault performance.
                </p>
              ) : null}
              <ChartReveal ready={numbersReady}>
                <Days30Chart model={model} />
              </ChartReveal>
            </div>
          ) : null}

          {tab === 'cycle' ? (
            <div className={styles.tabPane}>
              <div className={styles.statBlock}>
                <p className={styles.statLabel}>Last cycle</p>
                {numbersReady ? (
                  <p className={styles.statValue}>{lastCycleLabel}</p>
                ) : (
                  <StatValueSkeleton pulse={skelPulse} />
                )}
                {numbersReady ? (
                  <p className={styles.statSub}>{cycle.subtitle}</p>
                ) : (
                  <span className={skelClass(styles.skelBarSub, skelPulse)} aria-hidden />
                )}
              </div>
              {numbersReady && cycle.cycles.length === 0 ? (
                <p className={styles.statSub}>
                  Insufficient capital-return history. Cycle bars are not shown.
                </p>
              ) : null}
              <ChartReveal ready={numbersReady}>
                <CycleChart cycle={cycle} />
              </ChartReveal>
            </div>
          ) : null}
        </div>

        <DeliveryRiskBlock
          cycle={{ ...cycle, levelLabel: riskLevelLabel }}
          numbersReady={numbersReady}
          metricsReady={metricsReady}
          onTimeLine={onTimeLine}
          skelPulse={skelPulse}
          onExpand={() => void loadCapitalMetrics()}
        />
      </section>
    </div>
  )
}

