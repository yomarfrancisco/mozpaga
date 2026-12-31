/**
 * Rebuild publication figures from recorded experimental output.
 * Numbers are read from research/results/raw. They are not adjusted.
 *
 *   pnpm research:figures
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const raw = join(root, 'results', 'raw')
const figures = join(root, 'figures')
mkdirSync(figures, { recursive: true })

function read(name: string): string {
  return readFileSync(join(raw, name), 'utf8')
}

function svgBar(title: string, labels: string[], series: Array<{ name: string; values: number[]; color: string }>, ylabel: string): string {
  const width = 920
  const height = 420
  const left = 70
  const bottom = 90
  const top = 50
  const plotW = width - left - 30
  const plotH = height - top - bottom
  const max = Math.max(...series.flatMap((row) => row.values), 1)
  const groupW = plotW / labels.length
  const barW = Math.min(28, (groupW - 12) / series.length)
  const bars = labels
    .map((label, index) => {
      const group = series
        .map((row, seriesIndex) => {
          const value = row.values[index] || 0
          const h = (value / max) * plotH
          const x = left + index * groupW + 8 + seriesIndex * (barW + 4)
          const y = top + plotH - h
          return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW}" height="${h.toFixed(1)}" fill="${row.color}" /><text x="${(x + barW / 2).toFixed(1)}" y="${(y - 4).toFixed(1)}" text-anchor="middle" font-size="10">${value.toFixed(value >= 10 ? 1 : 3)}</text>`
        })
        .join('')
      return `${group}<text x="${(left + index * groupW + groupW / 2).toFixed(1)}" y="${height - 48}" text-anchor="middle" font-size="11">${label}</text>`
    })
    .join('')
  const legend = series
    .map((row, index) => `<rect x="${left + index * 180}" y="${height - 28}" width="12" height="12" fill="${row.color}" /><text x="${left + 18 + index * 180}" y="${height - 18}" font-size="12">${row.name}</text>`)
    .join('')
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect width="100%" height="100%" fill="#fff"/>
  <text x="${left}" y="28" font-size="16" font-family="Georgia, serif">${title}</text>
  <text x="16" y="${top + plotH / 2}" font-size="12" transform="rotate(-90 16 ${top + plotH / 2})">${ylabel}</text>
  <line x1="${left}" y1="${top}" x2="${left}" y2="${top + plotH}" stroke="#222"/>
  <line x1="${left}" y1="${top + plotH}" x2="${left + plotW}" y2="${top + plotH}" stroke="#222"/>
  ${bars}
  ${legend}
</svg>
`
}

function parsePathOnTime(text: string, condition: string, mode: string): number {
  const block = text.split(`condition ${condition}`)[1] || ''
  const line = block.split('\n').find((row) => row.startsWith(`${mode} |`))
  if (!line) throw new Error(`missing ${condition} ${mode}`)
  return Number(line.split('|')[2]!.trim())
}

function parseRecycling(text: string, prefix: string): { onTime: number; aggAmt: number; intra: number } {
  const line = text.split('\n').find((row) => row.startsWith(prefix))
  if (!line) throw new Error(`missing ${prefix}`)
  const on = Number((line.match(/ on ([0-9.]+)/) || [])[1])
  const agg = Number((line.match(/aggAmt ([0-9.]+)/) || [])[1])
  const intra = Number((line.match(/intra ([0-9.]+)/) || [])[1])
  return { onTime: on, aggAmt: agg, intra }
}

const paths = read('within-bank-paths.txt')
const recycling = read('capital-recycling.txt')
const historical = read('historical-compare.txt')
const paired = read('paired-compare.txt')

writeFileSync(
  join(figures, '01-shared-liquidity-architecture.svg'),
  `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="920" height="360" viewBox="0 0 920 360">
  <rect width="100%" height="100%" fill="#fff"/>
  <text x="24" y="32" font-size="16" font-family="Georgia, serif">Shared liquidity and heterogeneous path architecture</text>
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
</svg>
`
)

writeFileSync(
  join(figures, '02-customer-recovery-timelines.svg'),
  `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="920" height="280" viewBox="0 0 920 280">
  <rect width="100%" height="100%" fill="#fff"/>
  <text x="24" y="32" font-size="16" font-family="Georgia, serif">Customer payment and capital recovery timelines</text>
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
</svg>
`
)

const conditions = ['homogeneous', 'weak-heterogeneity', 'strong-heterogeneity', 'congestion-divergence', 'favouritism-switch']
writeFileSync(
  join(figures, '03-information-allocation-interaction.svg'),
  svgBar(
    'Path learning versus bank learning, customer-first allocator',
    conditions.map((row) => row.replace('-heterogeneity', '').replace('congestion-divergence', 'congestion').replace('favouritism-switch', 'switch')),
    [
      { name: 'Bank', values: conditions.map((condition) => parsePathOnTime(paths, condition, 'bank')), color: '#789' },
      { name: 'Path', values: conditions.map((condition) => parsePathOnTime(paths, condition, 'path')), color: '#246' },
    ],
    'On-time amount'
  )
)

writeFileSync(
  join(figures, '04-identical-versus-diverse-paths.svg'),
  svgBar(
    'Identical paths versus economically diverse additional paths',
    ['Strong 2x2', '3 paths/bank', 'Third bank'],
    [
      {
        name: 'Path CF',
        values: [
          Number((paths.match(/strong-heterogeneity \| none [0-9.]+ \| bank [0-9.]+ \| path ([0-9.]+)/) || [])[1]),
          Number((paths.match(/path-diversity-3 \| none [0-9.]+ \| bank [0-9.]+ \| path ([0-9.]+)/) || [])[1]),
          Number((paths.match(/bank-diversity-3 \| none [0-9.]+ \| bank [0-9.]+ \| path ([0-9.]+)/) || [])[1]),
        ],
        color: '#246',
      },
    ],
    'On-time amount'
  )
)

const caps = [26, 30, 45, 60, 80]
writeFileSync(
  join(figures, '05-reliable-capital-throughput-frontier.svg'),
  svgBar(
    'Reliable settlement versus opening capital, comparable cap search',
    ['k30', 'k45', 'k70', 'k90'],
    [
      {
        name: 'Learned 99% book',
        values: [
          parseRecycling(recycling, 'k30 path CF cap 26').onTime,
          parseRecycling(recycling, 'k45 path CF cap 26').onTime,
          parseRecycling(recycling, 'k70 path CF cap 26').onTime,
          parseRecycling(recycling, 'k90 path CF cap 26').onTime,
        ],
        color: '#246',
      },
      {
        name: 'Informed 99% book',
        values: [
          parseRecycling(recycling, 'k30 clair CF cap 30').onTime,
          parseRecycling(recycling, 'k45 clair CF cap 45').onTime,
          parseRecycling(recycling, 'k70 clair CF cap 60').onTime,
          parseRecycling(recycling, 'k90 clair CF cap 80').onTime,
        ],
        color: '#2a6',
      },
    ],
    'On-time amount'
  )
)

writeFileSync(
  join(figures, '06-learned-versus-informed-productivity.svg'),
  svgBar(
    'Learned versus informed capital productivity at matched caps',
    ['k30 cap30', 'k70 cap30', 'k70 cap60'],
    [
      {
        name: 'Learned',
        values: [
          parseRecycling(recycling, 'k30 path CF cap 30').onTime,
          parseRecycling(recycling, 'k70 path CF cap 30').onTime,
          parseRecycling(recycling, 'k70 path CF cap 60').onTime,
        ],
        color: '#246',
      },
      {
        name: 'Informed',
        values: [
          parseRecycling(recycling, 'k30 clair CF cap 30').onTime,
          parseRecycling(recycling, 'k70 clair CF cap 30').onTime,
          parseRecycling(recycling, 'k70 clair CF cap 60').onTime,
        ],
        color: '#2a6',
      },
    ],
    'On-time amount'
  )
)

writeFileSync(
  join(figures, '07-admission-volume-versus-reliability.svg'),
  svgBar(
    'Admission volume versus customer reliability, strong capital 30',
    ['Cap 26', 'Cap 30', 'Defer 6h', 'Recycle-safe'],
    [
      {
        name: 'On-time',
        values: [
          parseRecycling(recycling, 'strong cap26 CF').onTime,
          parseRecycling(recycling, 'strong cap30 CF').onTime,
          parseRecycling(recycling, 'cap30 CF defer6').onTime,
          parseRecycling(recycling, 'recycle CF margin2').onTime,
        ],
        color: '#246',
      },
      {
        name: 'Agg. reliability x100',
        values: [
          parseRecycling(recycling, 'strong cap26 CF').aggAmt * 100,
          parseRecycling(recycling, 'strong cap30 CF').aggAmt * 100,
          parseRecycling(recycling, 'cap30 CF defer6').aggAmt * 100,
          parseRecycling(recycling, 'recycle CF margin2').aggAmt * 100,
        ],
        color: '#c63',
      },
    ],
    'Amount / reliability'
  )
)

const histB = Number((historical.match(/B \| ([0-9.]+)/) || [])[1])
const histC = Number((historical.match(/C \(sac-live-3\) \| ([0-9.]+)/) || [])[1])
const pairedB = Number((paired.match(/B Bayesian \/ heuristic \| [0-9.]+ \| ([0-9.]+)/) || [])[1])
const pairedC = Number((paired.match(/C Bayesian \/ SAC sac-live-3 \| [0-9.]+ \| ([0-9.]+)/) || [])[1])
writeFileSync(
  join(figures, '08-comparative-policy-performance.svg'),
  svgBar(
    'Historical unpaired versus paired corridor comparison',
    ['Policy B', 'SAC'],
    [
      { name: 'Historical settled/capital', values: [histB, histC], color: '#789' },
      { name: 'Paired per working capital', values: [pairedB, pairedC], color: '#246' },
    ],
    'Score'
  )
)

writeFileSync(
  join(root, 'results', 'headlines.json'),
  JSON.stringify(
    {
      generatedFrom: ['historical-compare.txt', 'paired-compare.txt', 'within-bank-paths.txt', 'capital-recycling.txt'],
      historical: { policyB: histB, sac: histC },
      paired: { policyB: pairedB, sac: pairedC },
      withinBankStrongCustomerFirst: {
        bank: parsePathOnTime(paths, 'strong-heterogeneity', 'bank'),
        path: parsePathOnTime(paths, 'strong-heterogeneity', 'path'),
      },
      recycling: {
        cap26: parseRecycling(recycling, 'strong cap26 CF'),
        cap30: parseRecycling(recycling, 'strong cap30 CF'),
        k70ClairCap60: parseRecycling(recycling, 'k70 clair CF cap 60'),
      },
    },
    null,
    2
  )
)

process.stdout.write(`Wrote figures to ${figures}\n`)
