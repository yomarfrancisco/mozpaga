/**
 * Measure independent verification discovery against synthetic publication histories.
 * Actual in-process RPC counts and timings. Not live-chain measurements.
 *
 *   pnpm exec tsx scripts/benchmark-cycle-verify.ts
 */
import { performance } from 'node:perf_hooks'
import { discoverCyclePublications } from '../functions/src/vault/cycleVerify'
import { cycleLookupAddress } from '../functions/src/vault/cycleLookup'
import type { SolanaRpc } from '../functions/src/vault/solanaMemo'

const NETWORK = 'devnet' as const
const PUBLISHER = '3Rv4hEhdsn92vjstUw7cBkBAKY87bb7qUAC5VtXzjzcY'
const TARGET_DAY = '2026-12-29'
const SIZES = [100, 1000, 10000, 100000]

type HistoryRow = {
  signature: string
  cycleDay: string
  memo: string
  lookup: string | null
}

function memo(cycleDay: string, revision: number, root: string) {
  return `paga.cycle.v1|${NETWORK}|${cycleDay}|${revision}|${root}|-`
}

function cycleDayFor(index: number) {
  const date = new Date(Date.UTC(2020, 0, 1 + index))
  const day = date.toISOString().slice(0, 10)
  return day === TARGET_DAY ? '1999-12-31' : day
}

function buildHistory(size: number, tagged: boolean) {
  const lookup = cycleLookupAddress(NETWORK, TARGET_DAY)
  const rows: HistoryRow[] = []
  for (let i = 0; i < size; i += 1) {
    const isTarget = i === size - 1
    const cycleDay = isTarget ? TARGET_DAY : cycleDayFor(i)
    rows.push({
      signature: `sig-${String(i).padStart(6, '0')}`,
      cycleDay,
      memo: memo(cycleDay, 1, (isTarget ? 'aa' : 'bb').repeat(32)),
      lookup: tagged && isTarget ? lookup : null,
    })
  }
  return { rows, lookup, original: rows[rows.length - 1]! }
}

function mockRpc(
  history: { rows: HistoryRow[]; lookup: string },
  counters: Record<string, number>
): SolanaRpc {
  const newestFirst = history.rows.slice().reverse()
  const bySig = new Map(history.rows.map((row) => [row.signature, row]))
  return async (method, params) => {
    counters.calls = (counters.calls || 0) + 1
    counters[method] = (counters[method] || 0) + 1
    if (method === 'getSignaturesForAddress') {
      const address = String(params[0] || '')
      const opts = (params[1] || {}) as { until?: string; before?: string; limit?: number }
      let rows = newestFirst
      if (address === history.lookup) {
        rows = newestFirst.filter((row) => row.lookup === history.lookup)
      } else if (address !== PUBLISHER) {
        rows = []
      }
      if (opts.until) {
        const idx = rows.findIndex((row) => row.signature === opts.until)
        rows = idx >= 0 ? rows.slice(0, idx) : rows
      }
      if (opts.before) {
        const idx = rows.findIndex((row) => row.signature === opts.before)
        rows = idx >= 0 ? rows.slice(idx + 1) : rows
      }
      return rows.slice(0, Number(opts.limit || 1000)).map((row) => ({
        signature: row.signature,
        err: null,
      })) as never
    }
    if (method === 'getTransaction') {
      const row = bySig.get(String(params[0] || ''))
      if (!row) return null as never
      return {
        slot: 1,
        meta: { err: null, logMessages: [] },
        transaction: {
          message: {
            accountKeys: row.lookup
              ? [PUBLISHER, row.lookup, 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr']
              : [PUBLISHER, 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr'],
            instructions: [
              {
                programId: 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr',
                program: 'spl-memo',
                parsed: row.memo,
              },
            ],
          },
        },
      } as never
    }
    if (method === 'getSignatureStatuses') {
      return { value: [{ confirmationStatus: 'finalized', err: null }] } as never
    }
    throw new Error(method)
  }
}

async function measure(size: number, mode: 'publisher-scan' | 'lookup-plus-later-publisher') {
  const tagged = mode !== 'publisher-scan'
  const history = buildHistory(size, tagged)
  const counters: Record<string, number> = { calls: 0 }
  const started = performance.now()
  const result = await discoverCyclePublications({
    rpc: mockRpc(history, counters),
    publisher: PUBLISHER,
    network: NETWORK,
    cycleDay: TARGET_DAY,
    lookupAddress: tagged ? history.lookup : null,
    afterSignature: tagged ? history.original.signature : null,
  })
  return {
    size,
    mode,
    target: 'latest-publication',
    rpcCalls: counters.calls,
    getSignaturesForAddress: counters.getSignaturesForAddress || 0,
    getTransaction: counters.getTransaction || 0,
    getSignatureStatuses: counters.getSignatureStatuses || 0,
    ms: Math.round((performance.now() - started) * 1000) / 1000,
    complete: result.complete,
    found: result.publications.length,
  }
}

async function measureOldest(size: number) {
  const history = buildHistory(size, true)
  history.rows[0] = {
    ...history.rows[0]!,
    cycleDay: TARGET_DAY,
    memo: memo(TARGET_DAY, 1, 'aa'.repeat(32)),
    lookup: history.lookup,
  }
  history.rows[history.rows.length - 1] = {
    ...history.rows[history.rows.length - 1]!,
    cycleDay: cycleDayFor(size - 1),
    memo: memo(cycleDayFor(size - 1), 1, 'bb'.repeat(32)),
    lookup: null,
  }
  const counters: Record<string, number> = { calls: 0 }
  const started = performance.now()
  const result = await discoverCyclePublications({
    rpc: mockRpc(history, counters),
    publisher: PUBLISHER,
    network: NETWORK,
    cycleDay: TARGET_DAY,
    lookupAddress: history.lookup,
    afterSignature: history.rows[0]!.signature,
  })
  return {
    size,
    mode: 'lookup-plus-later-publisher',
    target: 'oldest-publication',
    rpcCalls: counters.calls,
    getSignaturesForAddress: counters.getSignaturesForAddress || 0,
    getTransaction: counters.getTransaction || 0,
    getSignatureStatuses: counters.getSignatureStatuses || 0,
    ms: Math.round((performance.now() - started) * 1000) / 1000,
    complete: result.complete,
    found: result.publications.length,
  }
}

async function main() {
  const actual = []
  for (const size of SIZES) {
    actual.push(await measure(size, 'publisher-scan'))
    actual.push(await measure(size, 'lookup-plus-later-publisher'))
    actual.push(await measureOldest(size))
  }

  const modelled = SIZES.map((size) => ({
    size,
    publisherScanRpcCalls: 1 + Math.min(size, 20000) * 2 + (size > 20000 ? 0 : 1),
    lookupLatestRpcCalls: 4,
    lookupOldestLaterPublisherRpcCalls:
      Math.ceil(Math.min(size - 1, 20000) / 1000) + Math.min(size - 1, 20000) * 2,
    note: 'Modelled getSignaturesForAddress pages plus getTransaction and getSignatureStatuses per fetched signature, capped by the 20-page scan limit. Authenticity checks outside discovery are excluded.',
  }))

  process.stdout.write(
    `${JSON.stringify(
      {
        kind: 'cycle-verification-scalability',
        actual,
        modelled,
      },
      null,
      2
    )}\n`
  )
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
