/**
 * Full headline reproduction. Development seeds only.
 *
 *   pnpm research:reproduce
 *   pnpm research:smoke
 */
import { spawnSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const raw = join(root, 'research', 'results', 'raw')
mkdirSync(raw, { recursive: true })

const smoke = process.argv.includes('--smoke')

function run(command: string, args: string[], outfile?: string) {
  const started = Date.now()
  const result = spawnSync(command, args, {
    cwd: root,
    encoding: 'utf8',
    env: process.env,
  })
  if (result.status !== 0) {
    process.stderr.write(result.stdout || '')
    process.stderr.write(result.stderr || '')
    throw new Error(`${command} ${args.join(' ')} failed`)
  }
  if (outfile) writeFileSync(outfile, result.stdout)
  process.stdout.write(`${command} ${args.join(' ')} ${(Date.now() - started) / 1000}s\n`)
  return result.stdout
}

if (smoke) {
  run('pnpm', ['research:demo'])
  run('pnpm', ['exec', 'tsx', '--test', 'functions/src/engine/simulator/researchRelease.test.ts', 'functions/src/engine/simulator/withinBankWorld.test.ts'])
  process.stdout.write('Smoke checks passed. Evaluation seeds stayed closed.\n')
  process.exit(0)
}

run('pnpm', ['compare'], join(raw, 'historical-compare.txt'))
run('pnpm', ['compare:paired'], join(raw, 'paired-compare.txt'))
run('pnpm', ['research:allocation'], join(raw, 'remainder-diagnostic.txt'))
run('pnpm', ['research:within-bank'], join(raw, 'within-bank-paths.txt'))
run('pnpm', ['research:admission'], join(raw, 'capital-recycling.txt'))
run('pnpm', ['exec', 'tsx', 'research/scripts/corridor-record.ts'])
run('pnpm', ['research:figures'])
process.stdout.write('Headline reproduction complete. Evaluation seeds stayed closed.\n')
