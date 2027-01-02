#!/usr/bin/env node
/**
 * Standalone verifier for a PAGA cycle-statement bundle.
 * Calls only the Solana RPC you pass. Does not call PAGA.
 *
 *   node scripts/verify-cycle-statement.mjs \
 *     --bundle demo/cycle-commitment/provider-partial-proof-r1.json \
 *     --rpc https://api.devnet.solana.com \
 *     --publisher <base58> \
 *     --network devnet
 */
import * as crypto from 'node:crypto'
import * as fs from 'node:fs'

const DOMAIN_STATEMENT = 'paga.cycle.statement.v1'
const DOMAIN_LEAF = 'paga.cycle.leaf.v1'
const DOMAIN_NODE = 'paga.cycle.node.v1'
const DOMAIN_ROOT = 'paga.cycle.root.v1'
const MEMO_PREFIX = 'paga.cycle.v1'
const MEMO_PROGRAM_ID = 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr'
const GENESIS = {
  'mainnet-beta': '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d',
  devnet: 'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG',
  testnet: '4uhcVJyU9pJkvQyS88uRDiswHXSCkY3zQawwpjk2NsNY',
}
const FIELDS = [
  'openingCapitalUnits',
  'committedUnits',
  'deployedUnits',
  'capitalReturnedUnits',
  'realisedMarginUnits',
  'contractualShareUnits',
  'feesAndDeductionsUnits',
  'withdrawalsUnits',
  'closingCapitalUnits',
  'outstandingUnits',
  'adjustmentsUnits',
]

function arg(name, fallback = '') {
  const idx = process.argv.indexOf(`--${name}`)
  if (idx >= 0 && process.argv[idx + 1]) return process.argv[idx + 1]
  return fallback
}

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest()
}
function hex(buf) {
  return Buffer.from(buf).toString('hex')
}
function u32be(n) {
  const b = Buffer.alloc(4)
  b.writeUInt32BE(n)
  return b
}
function i64be(units) {
  if (!/^-?\d+$/.test(units)) throw new Error('monetary units must be integers')
  const b = Buffer.alloc(8)
  b.writeBigInt64BE(BigInt(units))
  return b
}
function lenPrefixed(text) {
  const body = Buffer.from(text, 'utf8')
  const len = Buffer.alloc(2)
  len.writeUInt16BE(body.length)
  return Buffer.concat([len, body])
}
function encodeStatement(statement) {
  const parts = [
    lenPrefixed(DOMAIN_STATEMENT),
    u32be(statement.version),
    lenPrefixed(statement.cycleDay),
    u32be(statement.revision),
    lenPrefixed(statement.currency),
    Buffer.from([statement.decimals]),
  ]
  for (const field of FIELDS) {
    parts.push(lenPrefixed(field))
    parts.push(i64be(String(statement[field])))
  }
  return Buffer.concat(parts)
}
function commitStatement(statement, blinding) {
  return hex(
    sha256(Buffer.concat([Buffer.from(DOMAIN_LEAF, 'utf8'), Buffer.from([0]), encodeStatement(statement), blinding]))
  )
}
function hashNode(left, right) {
  return hex(
    sha256(
      Buffer.concat([
        Buffer.from(DOMAIN_NODE, 'utf8'),
        Buffer.from([0]),
        Buffer.from(left, 'hex'),
        Buffer.from(right, 'hex'),
      ])
    )
  )
}
function rootFromPath(leaf, path) {
  let hash = leaf
  for (const step of path) {
    hash = step.side === 'left' ? hashNode(step.hash, hash) : hashNode(hash, step.hash)
  }
  return hex(
    sha256(
      Buffer.concat([
        Buffer.from(DOMAIN_ROOT, 'utf8'),
        Buffer.from([0]),
        u32be(1),
        Buffer.from(hash, 'hex'),
      ])
    )
  )
}
function encodeMemo(bundle, network) {
  return [
    MEMO_PREFIX,
    network,
    bundle.cycleDay,
    String(bundle.revision),
    bundle.merkleRoot,
    bundle.previousRoot || '-',
  ].join('|')
}

async function rpcCall(url, method, params) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  })
  if (!res.ok) throw new Error(`Solana RPC HTTP ${res.status}`)
  const json = await res.json()
  if (json.error) throw new Error(json.error.message || 'Solana RPC error')
  return json.result
}

function fail(status, reasons) {
  const out = { status, reasons }
  process.stdout.write(JSON.stringify(out, null, 2) + '\n')
  process.exit(status === 'valid' || status === 'superseded' ? 0 : 2)
}

async function main() {
  const bundlePath = arg('bundle')
  const rpcUrl = arg('rpc')
  const publisher = arg('publisher')
  const network = arg('network', 'devnet')
  const laterPath = arg('later')
  if (!bundlePath || !rpcUrl || !publisher) {
    process.stderr.write('usage: --bundle FILE --rpc URL --publisher PUBKEY --network devnet [--later FILE]\n')
    process.exit(1)
  }
  const bundle = JSON.parse(fs.readFileSync(bundlePath, 'utf8'))
  const reasons = []
  if (bundle.schema !== 'paga.cycle.statement.bundle.v1') reasons.push('unsupported bundle schema')
  if (bundle.network !== network) reasons.push('bundle network does not match the expected network')
  if (bundle.publisher !== publisher) reasons.push('bundle publisher does not match the expected publishing authority')
  if (bundle.genesisHash !== GENESIS[network]) reasons.push('bundle genesis hash does not match the expected network')

  const blinding = Buffer.from(String(bundle.blindingHex || ''), 'hex')
  if (blinding.length !== 32) fail('invalid', ['blinding must be 32-byte hex'])
  const leaf = commitStatement(bundle.statement, blinding)
  const computedRoot = rootFromPath(leaf, bundle.merklePath || [])
  if (computedRoot !== bundle.merkleRoot) reasons.push('reconstructed Merkle root does not match the bundle root')

  if (!bundle.signature || bundle.publication !== 'finalized') {
    if (reasons.length) fail('invalid', reasons)
    fail('pending', ['publication is not finalised'])
  }

  let genesis
  try {
    genesis = await rpcCall(rpcUrl, 'getGenesisHash', [])
  } catch (err) {
    fail('pending', [err instanceof Error ? err.message : 'RPC unavailable'])
  }
  if (genesis !== GENESIS[network]) reasons.push('RPC genesis hash is not the expected network')

  let tx
  try {
    tx = await rpcCall(rpcUrl, 'getTransaction', [
      bundle.signature,
      { encoding: 'jsonParsed', commitment: 'finalized', maxSupportedTransactionVersion: 0 },
    ])
  } catch (err) {
    fail('pending', [err instanceof Error ? err.message : 'RPC unavailable'])
  }
  if (!tx) fail('pending', ['transaction not yet visible at finalized commitment'])
  if (tx.meta?.err) reasons.push('transaction failed')

  const statuses = await rpcCall(rpcUrl, 'getSignatureStatuses', [
    [bundle.signature],
    { searchTransactionHistory: true },
  ])
  const confirmation = statuses?.value?.[0]?.confirmationStatus
  if (confirmation && confirmation !== 'finalized') fail('pending', ['transaction is not finalised'])

  const keys = (tx.transaction?.message?.accountKeys || []).map((k) => (typeof k === 'string' ? k : k.pubkey))
  if (keys[0] !== publisher) reasons.push('transaction fee payer is not the expected publishing authority')

  const memos = []
  for (const ix of tx.transaction?.message?.instructions || []) {
    if (ix.programId !== MEMO_PROGRAM_ID && ix.program !== 'spl-memo') continue
    if (typeof ix.parsed === 'string') memos.push(ix.parsed)
  }
  const expectedMemo = encodeMemo(bundle, network)
  if (!memos.includes(expectedMemo)) reasons.push('on-chain memo does not match the bundle commitment')
  const onChainRoot = (memos.find((m) => m.startsWith(MEMO_PREFIX + '|')) || '').split('|')[4]
  if (onChainRoot && onChainRoot !== computedRoot) {
    reasons.push('on-chain Merkle root does not match the reconstructed root')
  }

  let superseded = false
  if (laterPath) {
    const later = JSON.parse(fs.readFileSync(laterPath, 'utf8'))
    superseded =
      later.previousRoot === bundle.merkleRoot && Number(later.revision) === Number(bundle.revision) + 1
  }

  if (reasons.length) fail('invalid', reasons)
  if (superseded) {
    fail('superseded', ['a later revision references this commitment; this historical statement still verifies'])
  }
  process.stdout.write(
    JSON.stringify(
      {
        status: 'valid',
        reasons: [],
        memo: expectedMemo,
        signature: bundle.signature,
        explorerUrl: bundle.explorerUrl,
      },
      null,
      2
    ) + '\n'
  )
}

main().catch((err) => {
  process.stderr.write(String(err && err.stack ? err.stack : err) + '\n')
  process.exit(1)
})
