/**
 * Write machine-readable corridor headlines from recorded raw output.
 *
 *   pnpm exec tsx research/scripts/corridor-record.ts
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const raw = join(root, 'results', 'raw')
mkdirSync(join(root, 'results'), { recursive: true })

const historical = readFileSync(join(raw, 'historical-compare.txt'), 'utf8')
const paired = readFileSync(join(raw, 'paired-compare.txt'), 'utf8')

function pairedRow(prefix: string, name: string) {
  const line = paired.split('\n').find((row) => row.startsWith(prefix))
  if (!line) throw new Error(`missing paired row ${prefix}`)
  const parts = line.split('|').map((part) => part.trim())
  const vs = parts[7] || '0 [0, 0]'
  const match = vs.match(/(-?[0-9.]+) \[(-?[0-9.]+), (-?[0-9.]+)\]/)
  return {
    name,
    onTime: Number(parts[1]),
    perWorkingCapital: Number(parts[2]),
    vsB: {
      mean: Number(match?.[1] || 0),
      lo: Number(match?.[2] || 0),
      hi: Number(match?.[3] || 0),
    },
  }
}

const record = {
  historical: {
    sequential: Number((historical.match(/^0 \| ([0-9.]+)/m) || [])[1]),
    policyB: Number((historical.match(/^B \| ([0-9.]+)/m) || [])[1]),
    sac: Number((historical.match(/^C \(sac-live-3\) \| ([0-9.]+)/m) || [])[1]),
    denominator: 'historical mixed-currency capital',
  },
  paired: [
    pairedRow('0 sequential', 'Seq 0'),
    pairedRow('A Bayesian', 'A'),
    pairedRow('B Bayesian / heuristic', 'B'),
    pairedRow('B2 Bayesian', 'MPC'),
    pairedRow('C Bayesian / SAC', 'SAC'),
  ],
  pairedDenominator: 'proprietary ZAR plus reserve',
}

writeFileSync(join(root, 'results', 'corridor.json'), JSON.stringify(record, null, 2))
process.stdout.write('Wrote research/results/corridor.json\n')
