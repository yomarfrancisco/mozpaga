/**
 * Rebuild publication figures from machine-readable recorded results.
 * Numbers are not adjusted.
 *
 *   pnpm research:figures
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const results = join(root, 'results')
const figures = join(root, 'figures')
mkdirSync(figures, { recursive: true })

type Interval = { mean: number; lo: number; hi: number }
type RecyclingRow = {
  label: string
  onTime: number
  accepted: number
  aggregateAmount: number
  aggregateCount: number
  aggregateAmountLcb: number
  aggregateCountLcb: number
  meanAmount: number
  zeroFailureAmount: boolean
  episodeFailureUpper: number
}
type WithinBankRecord = {
  customerFirst: Record<string, { bank: number; path: number }>
  diversity: Record<string, { bank: number; path: number; pathMinusBank: Interval }>
  interaction: Record<
    string,
    {
      bankCustomerFirst: number
      pathCustomerFirst: number
      bankRecoveryNoExplore: number
      pathRecoveryNoExplore: number
      bankRecoveryExplore: number
      pathRecoveryExplore: number
      pathMinusBankCustomerFirst: Interval
      pathMinusBankRecoveryNoExplore: Interval
      pathMinusBankRecoveryExplore: Interval
      differenceInDifferencesNoExplore: Interval
      differenceInDifferencesExplore: Interval
    }
  >
}
type CorridorRecord = {
  historical: { policyB: number; sac: number; sequential: number }
  paired: Array<{ name: string; perWorkingCapital: number; vsB: Interval }>
}

function readJson<T>(name: string): T {
  return JSON.parse(readFileSync(join(results, name), 'utf8')) as T
}

function escape(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;')
}

function svgWrap(width: number, height: number, body: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="Georgia, serif">
  <rect width="100%" height="100%" fill="#fff"/>
  ${body}
</svg>
`
}

function axisTicks(max: number, count = 5): number[] {
  const step = max / count
  return Array.from({ length: count + 1 }, (_, index) => step * index)
}

function groupedBars(input: {
  title: string
  caption: string
  labels: string[]
  series: Array<{ name: string; values: number[]; errors?: Array<Interval | null>; color: string }>
  ylabel: string
  width?: number
  height?: number
}): string {
  const width = input.width ?? 980
  const height = input.height ?? 520
  const left = 78
  const right = 28
  const top = 56
  const bottom = 128
  const plotW = width - left - right
  const plotH = height - top - bottom
  const maxValue = Math.max(
    ...input.series.flatMap((row) => row.values.map((value, index) => value + (row.errors?.[index]?.hi ?? value) - value)),
    1
  )
  const max = maxValue * 1.12
  const groupW = plotW / input.labels.length
  const barW = Math.min(26, (groupW - 16) / input.series.length)
  const y = (value: number) => top + plotH - (value / max) * plotH
  const ticks = axisTicks(max)
    .map((tick) => {
      const yy = y(tick)
      return `<line x1="${left}" y1="${yy.toFixed(1)}" x2="${left + plotW}" y2="${yy.toFixed(1)}" stroke="#eee"/><text x="${left - 8}" y="${(yy + 4).toFixed(1)}" text-anchor="end" font-size="11">${tick.toFixed(tick >= 10 ? 0 : 2)}</text>`
    })
    .join('')
  const bars = input.labels
    .map((label, index) => {
      const group = input.series
        .map((row, seriesIndex) => {
          const value = row.values[index] || 0
          const x = left + index * groupW + (groupW - input.series.length * (barW + 4)) / 2 + seriesIndex * (barW + 4)
          const yy = y(value)
          const err = row.errors?.[index]
          const error = err
            ? `<line x1="${(x + barW / 2).toFixed(1)}" y1="${y(err.hi).toFixed(1)}" x2="${(x + barW / 2).toFixed(1)}" y2="${y(Math.max(0, err.lo)).toFixed(1)}" stroke="#222"/><line x1="${(x + barW / 2 - 4).toFixed(1)}" y1="${y(err.hi).toFixed(1)}" x2="${(x + barW / 2 + 4).toFixed(1)}" y2="${y(err.hi).toFixed(1)}" stroke="#222"/><line x1="${(x + barW / 2 - 4).toFixed(1)}" y1="${y(Math.max(0, err.lo)).toFixed(1)}" x2="${(x + barW / 2 + 4).toFixed(1)}" y2="${y(Math.max(0, err.lo)).toFixed(1)}" stroke="#222"/>`
            : ''
          return `<rect x="${x.toFixed(1)}" y="${yy.toFixed(1)}" width="${barW}" height="${(top + plotH - yy).toFixed(1)}" fill="${row.color}" />${error}<text x="${(x + barW / 2).toFixed(1)}" y="${(yy - 6).toFixed(1)}" text-anchor="middle" font-size="10">${value.toFixed(value >= 10 ? 1 : 3)}</text>`
        })
        .join('')
      return `${group}<text x="${(left + index * groupW + groupW / 2).toFixed(1)}" y="${height - 86}" text-anchor="middle" font-size="11">${escape(label)}</text>`
    })
    .join('')
  const legend = input.series
    .map((row, index) => `<rect x="${left + index * 170}" y="${height - 58}" width="12" height="12" fill="${row.color}" /><text x="${left + 18 + index * 170}" y="${height - 48}" font-size="12">${escape(row.name)}</text>`)
    .join('')
  return svgWrap(
    width,
    height,
    `<text x="${left}" y="28" font-size="16">${escape(input.title)}</text>
     <text x="18" y="${top + plotH / 2}" font-size="12" transform="rotate(-90 18 ${top + plotH / 2})">${escape(input.ylabel)}</text>
     ${ticks}
     <line x1="${left}" y1="${top}" x2="${left}" y2="${top + plotH}" stroke="#222"/>
     <line x1="${left}" y1="${top + plotH}" x2="${left + plotW}" y2="${top + plotH}" stroke="#222"/>
     ${bars}
     ${legend}
     <text x="${left}" y="${height - 22}" font-size="11">${escape(input.caption)}</text>`
  )
}

function qualifies(row: RecyclingRow, rule: 'observed' | 'confidence'): boolean {
  const observed = row.aggregateAmount + 1e-12 >= 0.99 && row.aggregateCount + 1e-12 >= 0.99
  if (!observed) return false
  if (rule === 'observed') return true
  if (row.zeroFailureAmount) return false
  return row.aggregateAmountLcb + 1e-12 >= 0.99 && row.aggregateCountLcb + 1e-12 >= 0.99
}

function bestBook(rows: RecyclingRow[], prefix: string, rule: 'observed' | 'confidence'): RecyclingRow | null {
  const candidates = rows.filter((row) => row.label.startsWith(prefix) && qualifies(row, rule))
  if (!candidates.length) return null
  return candidates.reduce((best, row) => (row.onTime > best.onTime ? row : best))
}

const within = readJson<WithinBankRecord>('within-bank.json')
const recycling = readJson<{ rows: RecyclingRow[] }>('recycling.json')
const corridor = readJson<CorridorRecord>('corridor.json')

writeFileSync(
  join(figures, '01-shared-liquidity-architecture.svg'),
  svgWrap(
    920,
    380,
    `<text x="24" y="32" font-size="16">Shared liquidity and heterogeneous path architecture</text>
     <rect x="40" y="70" width="180" height="70" fill="#e8eef7" stroke="#234"/>
     <text x="130" y="110" text-anchor="middle" font-size="13">Bank A pool 80</text>
     <rect x="40" y="180" width="180" height="70" fill="#e8eef7" stroke="#234"/>
     <text x="130" y="220" text-anchor="middle" font-size="13">Bank B pool 70</text>
     <rect x="280" y="60" width="160" height="50" fill="#f4efe4" stroke="#234"/>
     <text x="360" y="90" text-anchor="middle" font-size="12">a1 access 55</text>
     <rect x="280" y="120" width="160" height="50" fill="#f4efe4" stroke="#234"/>
     <text x="360" y="150" text-anchor="middle" font-size="12">a2 access 35</text>
     <rect x="280" y="190" width="160" height="50" fill="#f4efe4" stroke="#234"/>
     <text x="360" y="220" text-anchor="middle" font-size="12">b1 access 50</text>
     <rect x="280" y="250" width="160" height="50" fill="#f4efe4" stroke="#234"/>
     <text x="360" y="280" text-anchor="middle" font-size="12">b2 access 30</text>
     <rect x="520" y="90" width="160" height="50" fill="#eaf4ea" stroke="#234"/>
     <text x="600" y="120" text-anchor="middle" font-size="12">Receiving accounts</text>
     <rect x="720" y="90" width="150" height="50" fill="#eaf4ea" stroke="#234"/>
     <text x="795" y="120" text-anchor="middle" font-size="12">EFT rail</text>
     <rect x="520" y="200" width="350" height="70" fill="#f7eaea" stroke="#234"/>
     <text x="695" y="230" text-anchor="middle" font-size="12">Working capital is separate from bank liquidity</text>
     <text x="695" y="250" text-anchor="middle" font-size="12">Customer payment and capital recovery are separate clocks</text>
     <line x1="220" y1="105" x2="280" y2="85" stroke="#234"/>
     <line x1="220" y1="105" x2="280" y2="145" stroke="#234"/>
     <line x1="220" y1="215" x2="280" y2="215" stroke="#234"/>
     <line x1="220" y1="215" x2="280" y2="275" stroke="#234"/>
     <text x="24" y="350" font-size="12">Figure 1. Default within-bank world. Two banks share liquidity across their own paths.</text>`
  )
)

writeFileSync(
  join(figures, '02-customer-recovery-timelines.svg'),
  svgWrap(
    920,
    300,
    `<text x="24" y="32" font-size="16">Customer payment and capital recovery timelines</text>
     <text x="24" y="70" font-size="13">Strong heterogeneity, nominal hours before queue</text>
     <text x="24" y="110" font-size="12">a1 customer 6h</text>
     <rect x="160" y="96" width="180" height="18" fill="#2a6"/>
     <text x="24" y="140" font-size="12">a1 recovery 14h</text>
     <rect x="160" y="126" width="420" height="18" fill="#c63"/>
     <text x="24" y="180" font-size="12">a2 customer 16h</text>
     <rect x="160" y="166" width="480" height="18" fill="#2a6"/>
     <text x="24" y="210" font-size="12">a2 recovery 6h</text>
     <rect x="160" y="196" width="180" height="18" fill="#c63"/>
     <text x="160" y="250" font-size="12">Customer deadline: acceptance + 18h. Recovery can finish before or after payment.</text>
     <text x="24" y="280" font-size="12">Figure 2. Fast customer paths can recover capital slowly.</text>`
  )
)

const interaction = within.interaction
writeFileSync(
  join(figures, '03-information-allocation-interaction.svg'),
  groupedBars({
    title: 'Information granularity and allocation objective',
    caption: 'Figure 3. Mean on-time amount, development seeds 1000-1039. Recovery-aware ranking is shown without exploration. Homogeneous and favouritism-switch controls are included.',
    labels: ['Homogeneous CF', 'Homogeneous RA', 'Strong CF', 'Strong RA', 'Switch CF', 'Switch RA'],
    series: [
      {
        name: 'Bank learning',
        color: '#789',
        values: [
          interaction.homogeneous!.bankCustomerFirst,
          interaction.homogeneous!.bankRecoveryNoExplore,
          interaction['strong-heterogeneity']!.bankCustomerFirst,
          interaction['strong-heterogeneity']!.bankRecoveryNoExplore,
          interaction['favouritism-switch']!.bankCustomerFirst,
          interaction['favouritism-switch']!.bankRecoveryNoExplore,
        ],
      },
      {
        name: 'Path learning',
        color: '#246',
        values: [
          interaction.homogeneous!.pathCustomerFirst,
          interaction.homogeneous!.pathRecoveryNoExplore,
          interaction['strong-heterogeneity']!.pathCustomerFirst,
          interaction['strong-heterogeneity']!.pathRecoveryNoExplore,
          interaction['favouritism-switch']!.pathCustomerFirst,
          interaction['favouritism-switch']!.pathRecoveryNoExplore,
        ],
      },
    ],
    ylabel: 'On-time amount',
  })
)

const diversity = within.diversity
writeFileSync(
  join(figures, '04-identical-versus-diverse-paths.svg'),
  groupedBars({
    title: 'Cloned paths, diverse paths, and an added bank',
    caption: 'Figure 4. Recovery-aware path learning. Clone and diversity keep the original bank pools. Bank diversity adds a pool and is a separate comparison.',
    labels: ['Strong 2x2', 'Path clone 3', 'Path diversity 3', 'Bank diversity 3'],
    series: [
      {
        name: 'No exploration',
        color: '#789',
        values: [
          diversity['strong-heterogeneity|noexplore']!.path,
          diversity['path-clone-3|noexplore']!.path,
          diversity['path-diversity-3|noexplore']!.path,
          diversity['bank-diversity-3|noexplore']!.path,
        ],
      },
      {
        name: 'Exploration',
        color: '#246',
        values: [
          diversity['strong-heterogeneity|explore']!.path,
          diversity['path-clone-3|explore']!.path,
          diversity['path-diversity-3|explore']!.path,
          diversity['bank-diversity-3|explore']!.path,
        ],
      },
    ],
    ylabel: 'On-time amount',
  })
)

const capitals = [30, 45, 70, 90]
const learnedObserved = capitals.map((capital) => bestBook(recycling.rows, `k${capital} path CF cap `, 'observed'))
const informedObserved = capitals.map((capital) => bestBook(recycling.rows, `k${capital} clair CF cap `, 'observed'))
const learnedConfidence = capitals.map((capital) => bestBook(recycling.rows, `k${capital} path CF cap `, 'confidence'))
const informedConfidence = capitals.map((capital) => bestBook(recycling.rows, `k${capital} clair CF cap `, 'confidence'))
writeFileSync(
  join(figures, '05-reliable-capital-throughput-frontier.svg'),
  groupedBars({
    title: 'Best observed 99% book on the tested cap grid',
    caption: 'Figure 5. Best tested cap with unrounded aggregate amount and count at least 0.99. Confidence-bound series require aggregate lower bounds and exclude zero-failure samples.',
    labels: capitals.map((capital) => `k${capital}`),
    series: [
      { name: 'Learned observed 99%', color: '#246', values: learnedObserved.map((row) => row?.onTime ?? 0) },
      { name: 'Informed observed 99%', color: '#2a6', values: informedObserved.map((row) => row?.onTime ?? 0) },
      { name: 'Learned LCB 99%', color: '#89a', values: learnedConfidence.map((row) => row?.onTime ?? 0) },
      { name: 'Informed LCB 99%', color: '#6a6', values: informedConfidence.map((row) => row?.onTime ?? 0) },
    ],
    ylabel: 'On-time amount',
    width: 1040,
  })
)

function recyclingRow(label: string): RecyclingRow {
  const row = recycling.rows.find((item) => item.label === label)
  if (!row) throw new Error(`missing recycling row ${label}`)
  return row
}

writeFileSync(
  join(figures, '06-learned-versus-informed-productivity.svg'),
  groupedBars({
    title: 'Learned versus informed settlement at matched caps',
    caption: 'Figure 6. Matched exposure caps. These points are not all 99% books.',
    labels: ['k30 cap 30', 'k70 cap 30', 'k70 cap 60'],
    series: [
      {
        name: 'Learned customer-first',
        color: '#246',
        values: [recyclingRow('k30 path CF cap 30').onTime, recyclingRow('k70 path CF cap 30').onTime, recyclingRow('k70 path CF cap 60').onTime],
      },
      {
        name: 'Informed customer-first',
        color: '#2a6',
        values: [recyclingRow('k30 clair CF cap 30').onTime, recyclingRow('k70 clair CF cap 30').onTime, recyclingRow('k70 clair CF cap 60').onTime],
      },
    ],
    ylabel: 'On-time amount',
  })
)

const admission = [
  { label: 'Cap 26', row: recyclingRow('strong cap26 CF') },
  { label: 'Cap 30', row: recyclingRow('strong cap30 CF') },
  { label: 'Defer 6h', row: recyclingRow('cap30 CF defer6') },
  { label: 'Recycle-safe', row: recyclingRow('recycle CF margin2') },
]
const scatterW = 920
const scatterH = 520
const sLeft = 78
const sTop = 56
const sPlotW = 780
const sPlotH = 320
const xMax = Math.max(...admission.map((item) => item.row.onTime), 1) * 1.15
const yMin = 0.55
const yMax = 1.02
const sx = (value: number) => sLeft + (value / xMax) * sPlotW
const sy = (value: number) => sTop + sPlotH - ((value - yMin) / (yMax - yMin)) * sPlotH
writeFileSync(
  join(figures, '07-admission-volume-versus-reliability.svg'),
  svgWrap(
    scatterW,
    scatterH,
    `<text x="${sLeft}" y="28" font-size="16">Reliability versus on-time settlement, strong capital 30</text>
     <text x="18" y="${sTop + sPlotH / 2}" font-size="12" transform="rotate(-90 18 ${sTop + sPlotH / 2})">Aggregate amount reliability</text>
     <text x="${sLeft + sPlotW / 2}" y="${sTop + sPlotH + 36}" text-anchor="middle" font-size="12">On-time amount</text>
     <line x1="${sLeft}" y1="${sTop}" x2="${sLeft}" y2="${sTop + sPlotH}" stroke="#222"/>
     <line x1="${sLeft}" y1="${sTop + sPlotH}" x2="${sLeft + sPlotW}" y2="${sTop + sPlotH}" stroke="#222"/>
     <line x1="${sLeft}" y1="${sy(0.99).toFixed(1)}" x2="${sLeft + sPlotW}" y2="${sy(0.99).toFixed(1)}" stroke="#c63" stroke-dasharray="4 3"/>
     <text x="${sLeft + sPlotW - 4}" y="${(sy(0.99) - 6).toFixed(1)}" text-anchor="end" font-size="11">99% amount requirement</text>
     ${[0.6, 0.7, 0.8, 0.9, 1.0]
       .map((tick) => `<text x="${sLeft - 8}" y="${(sy(tick) + 4).toFixed(1)}" text-anchor="end" font-size="11">${tick.toFixed(2)}</text>`)
       .join('')}
     ${admission
       .map((item) => {
         const x = sx(item.row.onTime)
         const y = sy(item.row.aggregateAmount)
         const dy = item.label === 'Cap 30' ? 14 : item.label === 'Cap 26' ? -10 : -8
         return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="6" fill="#246"/><text x="${(x + 10).toFixed(1)}" y="${(y + dy).toFixed(1)}" font-size="12">${escape(item.label)} ${item.row.onTime.toFixed(1)}, ${item.row.aggregateAmount.toFixed(3)}</text>`
       })
       .join('')}
     <text x="${sLeft}" y="${scatterH - 22}" font-size="11">Figure 7. Each point is one admission rule. Reliability and settlement use separate axes.</text>`
  )
)

function panelBars(
  originX: number,
  originY: number,
  width: number,
  height: number,
  title: string,
  labels: string[],
  values: number[],
  color: string,
  ylabel: string
): string {
  const left = originX + 54
  const top = originY + 36
  const plotW = width - 74
  const plotH = height - 90
  const max = Math.max(...values, 0.1) * 1.2
  const groupW = plotW / labels.length
  const barW = Math.min(36, groupW - 18)
  const y = (value: number) => top + plotH - (value / max) * plotH
  const bars = labels
    .map((label, index) => {
      const value = values[index] || 0
      const x = left + index * groupW + (groupW - barW) / 2
      const yy = y(value)
      return `<rect x="${x.toFixed(1)}" y="${yy.toFixed(1)}" width="${barW}" height="${(top + plotH - yy).toFixed(1)}" fill="${color}" /><text x="${(x + barW / 2).toFixed(1)}" y="${(yy - 6).toFixed(1)}" text-anchor="middle" font-size="11">${value.toFixed(3)}</text><text x="${(left + index * groupW + groupW / 2).toFixed(1)}" y="${(top + plotH + 18).toFixed(1)}" text-anchor="middle" font-size="11">${escape(label)}</text>`
    })
    .join('')
  return `<text x="${originX + 8}" y="${originY + 18}" font-size="13">${escape(title)}</text>
    <text x="${originX + 14}" y="${top + plotH / 2}" font-size="11" transform="rotate(-90 ${originX + 14} ${top + plotH / 2})">${escape(ylabel)}</text>
    <line x1="${left}" y1="${top}" x2="${left}" y2="${top + plotH}" stroke="#222"/>
    <line x1="${left}" y1="${top + plotH}" x2="${left + plotW}" y2="${top + plotH}" stroke="#222"/>
    ${bars}`
}

writeFileSync(
  join(figures, '08-comparative-policy-performance.svg'),
  svgWrap(
    1040,
    500,
    `<text x="40" y="28" font-size="16">Historical and paired corridor comparisons, separate denominators</text>
     ${panelBars(20, 48, 460, 380, 'Historical unpaired: settled / mixed capital', ['Policy B', 'SAC'], [corridor.historical.policyB, corridor.historical.sac], '#789', 'Score')}
     ${panelBars(520, 48, 500, 380, 'Paired: on-time per working capital', corridor.paired.map((row) => row.name), corridor.paired.map((row) => row.perWorkingCapital), '#246', 'Per working capital')}
     <text x="40" y="478" font-size="11">Figure 8. Left: historical unpaired comparison. Right: paired working-capital comparison, including sequential Policy 0.</text>`
  )
)

const headlines = {
  generatedFrom: ['within-bank.json', 'recycling.json', 'corridor.json'],
  historical: corridor.historical,
  paired: Object.fromEntries(corridor.paired.map((row) => [row.name, row.perWorkingCapital])),
  withinBankStrongCustomerFirst: within.customerFirst['strong-heterogeneity'],
  interactionStrong: interaction['strong-heterogeneity'],
  diversityNoExplore: {
    strong: diversity['strong-heterogeneity|noexplore'],
    clone: diversity['path-clone-3|noexplore'],
    pathDiversity: diversity['path-diversity-3|noexplore'],
    bankDiversity: diversity['bank-diversity-3|noexplore'],
  },
  diversityExplore: {
    strong: diversity['strong-heterogeneity|explore'],
    clone: diversity['path-clone-3|explore'],
    pathDiversity: diversity['path-diversity-3|explore'],
    bankDiversity: diversity['bank-diversity-3|explore'],
  },
  recycling: {
    cap26: recyclingRow('strong cap26 CF'),
    cap30: recyclingRow('strong cap30 CF'),
    k70ClairCap60: recyclingRow('k70 clair CF cap 60'),
    learnedObserved99: Object.fromEntries(capitals.map((capital, index) => [`k${capital}`, learnedObserved[index]])),
    informedObserved99: Object.fromEntries(capitals.map((capital, index) => [`k${capital}`, informedObserved[index]])),
    learnedConfidence99: Object.fromEntries(capitals.map((capital, index) => [`k${capital}`, learnedConfidence[index]])),
    informedConfidence99: Object.fromEntries(capitals.map((capital, index) => [`k${capital}`, informedConfidence[index]])),
  },
}
writeFileSync(join(results, 'headlines.json'), JSON.stringify(headlines, null, 2))
writeFileSync(
  join(results, 'figure-selection.json'),
  JSON.stringify(
    {
      figure5: {
        observedRule: 'unrounded aggregate amount and count >= 0.99',
        confidenceRule: 'aggregate bootstrap LCB >= 0.99 for amount and count, excluding zero-failure samples',
        learnedObserved,
        informedObserved,
        learnedConfidence,
        informedConfidence,
      },
    },
    null,
    2
  )
)

process.stdout.write(`Wrote figures to ${figures}\n`)
