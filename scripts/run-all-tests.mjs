#!/usr/bin/env node
/**
 * Run every *.test.ts file in the repo.
 * Unit tests run first. Firestore emulator tests run after that.
 * Failures are reported; nothing is skipped.
 */
import { spawnSync } from 'node:child_process'
import { readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

const root = process.cwd()
const skipDirs = new Set(['node_modules', '.git', '.next', 'coverage', 'tmp'])

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (skipDirs.has(name)) continue
    const path = join(dir, name)
    const rel = relative(root, path)
    if (rel === 'functions/lib' || rel.startsWith('functions/lib/')) continue
    const stat = statSync(path)
    if (stat.isDirectory()) walk(path, out)
    else if (name.endsWith('.test.ts')) out.push(rel)
  }
  return out
}

function run(command, args, extraEnv = {}) {
  const result = spawnSync(command, args, {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env, ...extraEnv },
  })
  if (result.error) {
    console.error(result.error.message)
    return 1
  }
  return result.status ?? 1
}

const tests = walk(root).sort()
const emulatorTests = tests.filter((file) => file.endsWith('.emulator.test.ts'))
const unitTests = tests.filter((file) => !file.endsWith('.emulator.test.ts'))

if (!tests.length) {
  console.error('No *.test.ts files found.')
  process.exit(1)
}

console.log(`Running ${unitTests.length} unit test files and ${emulatorTests.length} emulator test files.`)

let failed = 0
failed |= run('pnpm', ['exec', 'tsx', '--test', ...unitTests])

console.log('Replaying one local capital cycle.')
failed |= run('pnpm', ['exec', 'tsx', 'functions/src/vault/replayCapitalCycleCli.ts'])

if (emulatorTests.length) {
  const java = spawnSync('java', ['-version'], { encoding: 'utf8' })
  if (java.error || java.status !== 0) {
    console.error('Emulator tests need a Java runtime on PATH.')
    failed = 1
  } else {
    for (const file of emulatorTests) {
      const project = file.includes('Live') ? 'demo-gob-journey-live' : 'demo-gob-journey'
      const status = run('firebase', [
        'emulators:exec',
        '--only',
        'firestore',
        '--project',
        project,
        `pnpm exec tsx --test ${file}`,
      ])
      failed |= status
    }
  }
}

process.exit(failed ? 1 : 0)
