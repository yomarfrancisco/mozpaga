#!/usr/bin/env node
/**
 * Standalone verifier for a PAGA cycle-statement bundle.
 * Calls only the Solana RPC you pass. Does not call PAGA. You can choose your own Solana RPC.
 * Discovers later revisions from the cycle lookup address when the publication
 * includes it, and from publishing-authority signatures after the original
 * transaction. Legacy publications without the lookup account scan the
 * publishing authority history.
 *
 *   node scripts/verify-cycle-statement.mjs \
 *     --bundle demo/cycle-commitment/provider-partial-proof-r1.json \
 *     --rpc https://solana-rpc.publicnode.com \
 *     --publisher <base58> \
 *     --network mainnet-beta \
 *     --binding-secret <64 hex chars retained by the provider>
 */
import * as crypto from 'node:crypto'
import * as fs from 'node:fs'

const DOMAIN_STATEMENT = 'paga.cycle.statement.v1'
const DOMAIN_LEAF = 'paga.cycle.leaf.v1'
const DOMAIN_NODE = 'paga.cycle.node.v1'
const DOMAIN_ROOT = 'paga.cycle.root.v1'
const DOMAIN_BINDING = 'paga.cycle.binding.v1'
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
const SIGNATURE_PAGE = 1000
const MAX_SIGNATURE_PAGES = 20
const LOOKUP_DOMAIN = 'paga.cycle.lookup.v1'
const BASE58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'

function base58Encode(bytes) {
  let zeros = 0
  while (zeros < bytes.length && bytes[zeros] === 0) zeros += 1
  const digits = [0]
  for (let i = zeros; i < bytes.length; i += 1) {
    let carry = bytes[i]
    for (let j = 0; j < digits.length; j += 1) {
      carry += digits[j] << 8
      digits[j] = carry % 58
      carry = (carry / 58) | 0
    }
    while (carry > 0) {
      digits.push(carry % 58)
      carry = (carry / 58) | 0
    }
  }
  return '1'.repeat(zeros) + digits.reverse().map((d) => BASE58[d]).join('')
}

function cycleLookupAddress(network, cycleDay) {
  return base58Encode(sha256(Buffer.from(`${LOOKUP_DOMAIN}|${network}|${cycleDay}`, 'utf8')))
}

function accountKeys(tx) {
  return (tx?.transaction?.message?.accountKeys || []).map((key) =>
    typeof key === 'string' ? key : key.pubkey
  )
}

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
function bindingCommitment(cycleDay, secret) {
  return hex(
    sha256(
      Buffer.concat([
        Buffer.from(DOMAIN_BINDING, 'utf8'),
        Buffer.from([0]),
        lenPrefixed(cycleDay),
        secret,
      ])
    )
  )
}
function expectedBindingCommitment(cycleDay, secret, scheme) {
  if (scheme === 'standing-key-v1') {
    const publicKey = sha256(
      Buffer.concat([Buffer.from('paga.cycle.binding.pub.v1', 'utf8'), Buffer.from([0]), secret])
    )
    return hex(
      sha256(
        Buffer.concat([
          Buffer.from(DOMAIN_BINDING, 'utf8'),
          Buffer.from([0]),
          lenPrefixed(cycleDay),
          publicKey,
        ])
      )
    )
  }
  return bindingCommitment(cycleDay, secret)
}
function encodeStatement(statement) {
  const commitment = String(statement.providerBindingCommitment || '')
  if (!/^[0-9a-f]{64}$/.test(commitment)) {
    throw new Error('providerBindingCommitment must be 32-byte lowercase hex')
  }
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
  parts.push(lenPrefixed('providerBindingCommitment'))
  parts.push(Buffer.from(commitment, 'hex'))
  return Buffer.concat(parts)
}
function commitStatement(statement, blinding) {
  return hex(
    sha256(
      Buffer.concat([
        Buffer.from(DOMAIN_LEAF, 'utf8'),
        Buffer.from([0]),
        encodeStatement(statement),
        blinding,
      ])
    )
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
function parseMemo(text) {
  const parts = String(text || '').trim().split('|')
  if (parts.length !== 6 || parts[0] !== MEMO_PREFIX) return null
  const revision = Number(parts[3])
  if (!Number.isInteger(revision) || revision < 1) return null
  if (!/^[0-9a-f]{64}$/.test(parts[4] || '')) return null
  const previousRoot = parts[5] === '-' ? null : parts[5]
  if (previousRoot && !/^[0-9a-f]{64}$/.test(previousRoot)) return null
  return {
    network: parts[1],
    cycleDay: parts[2],
    revision,
    merkleRoot: parts[4],
    previousRoot: previousRoot || null,
  }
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

function memosFromTx(tx) {
  const memos = []
  for (const ix of tx.transaction?.message?.instructions || []) {
    if (ix.programId !== MEMO_PROGRAM_ID && ix.program !== 'spl-memo') continue
    if (typeof ix.parsed === 'string') memos.push(ix.parsed)
  }
  return memos
}
function feePayer(tx) {
  const key = tx.transaction?.message?.accountKeys?.[0]
  return typeof key === 'string' ? key : key?.pubkey || ''
}

async function scanHistory(rpcUrl, address, publisher, network, cycleDay, historyLabel, untilSignature) {
  const publications = []
  let before
  try {
    for (let page = 0; page < MAX_SIGNATURE_PAGES; page += 1) {
      const opts = { limit: SIGNATURE_PAGE, commitment: 'finalized' }
      if (before) opts.before = before
      if (untilSignature) opts.until = untilSignature
      const rows = await rpcCall(rpcUrl, 'getSignaturesForAddress', [address, opts])
      if (!Array.isArray(rows)) {
        return { complete: false, publications, reasons: [`${historyLabel} history was not a signature list`] }
      }
      if (rows.length === 0) return { complete: true, publications, reasons: [] }
      for (const row of rows) {
        if (row.err) continue
        const tx = await rpcCall(rpcUrl, 'getTransaction', [
          row.signature,
          { encoding: 'jsonParsed', commitment: 'finalized', maxSupportedTransactionVersion: 1 },
        ])
        if (!tx) {
          return {
            complete: false,
            publications,
            reasons: [`a finalized ${historyLabel} signature was not readable`],
          }
        }
        if (tx.meta?.err) continue
        const statuses = await rpcCall(rpcUrl, 'getSignatureStatuses', [
          [row.signature],
          { searchTransactionHistory: true },
        ])
        const confirmation = statuses?.value?.[0]?.confirmationStatus
        if (!confirmation) {
          return { complete: false, publications, reasons: ['transaction finality could not be confirmed'] }
        }
        if (confirmation !== 'finalized') {
          return { complete: false, publications, reasons: [`a ${historyLabel} transaction was not finalized`] }
        }
        if (feePayer(tx) !== publisher) continue
        for (const memoText of memosFromTx(tx)) {
          const memo = parseMemo(memoText)
          if (!memo || memo.network !== network || memo.cycleDay !== cycleDay) continue
          publications.push({
            signature: row.signature,
            revision: memo.revision,
            merkleRoot: memo.merkleRoot,
            previousRoot: memo.previousRoot,
            memo: memoText,
          })
        }
      }
      before = rows[rows.length - 1].signature
      if (rows.length < SIGNATURE_PAGE) return { complete: true, publications, reasons: [] }
    }
  } catch (err) {
    return {
      complete: false,
      publications,
      reasons: [err instanceof Error ? err.message : 'RPC unavailable'],
    }
  }
  return {
    complete: false,
    publications,
    reasons: [`${historyLabel} history exceeded the scan limit`],
  }
}

function mergeHistory(left, right) {
  const bySignature = new Map()
  for (const row of [...left.publications, ...right.publications]) {
    bySignature.set(row.signature, row)
  }
  return {
    complete: left.complete && right.complete,
    publications: [...bySignature.values()],
    reasons: [...left.reasons, ...right.reasons],
  }
}

async function discover(rpcUrl, publisher, network, cycleDay, lookupAddress, afterSignature) {
  if (lookupAddress) {
    const lookup = await scanHistory(
      rpcUrl,
      lookupAddress,
      publisher,
      network,
      cycleDay,
      'cycle lookup',
      null
    )
    const later = await scanHistory(
      rpcUrl,
      publisher,
      publisher,
      network,
      cycleDay,
      'publishing-authority',
      afterSignature || null
    )
    return mergeHistory(lookup, later)
  }
  return scanHistory(
    rpcUrl,
    publisher,
    publisher,
    network,
    cycleDay,
    'publishing-authority',
    null
  )
}

function analyze(publications, cycleDay) {
  const reasons = []
  const byRevision = new Map()
  let conflict = false
  const seen = new Map()
  for (const row of publications) {
    const list = seen.get(row.revision) || []
    list.push(row)
    seen.set(row.revision, list)
  }
  for (const [revision, rows] of seen) {
    const roots = new Set(rows.map((row) => row.merkleRoot))
    const previous = new Set(rows.map((row) => row.previousRoot || '-'))
    if (roots.size > 1 || previous.size > 1) {
      conflict = true
      reasons.push(`conflicting publications for cycle ${cycleDay} revision ${revision}`)
    }
    byRevision.set(revision, rows[0])
  }
  const revisions = [...byRevision.keys()].sort((a, b) => a - b)
  if (revisions.length > 0 && revisions[0] !== 1) {
    conflict = true
    reasons.push('revision sequence does not start at 1')
  }
  for (let i = 0; i < revisions.length; i += 1) {
    const revision = revisions[i]
    if (revision !== i + 1) {
      conflict = true
      reasons.push('revision sequence has a gap')
      break
    }
    const row = byRevision.get(revision)
    if (revision === 1 && row.previousRoot) {
      conflict = true
      reasons.push('revision 1 names a previous root')
    }
    if (revision > 1) {
      const prior = byRevision.get(revision - 1)
      if (!prior || row.previousRoot !== prior.merkleRoot) {
        conflict = true
        reasons.push(`revision ${revision} does not name the previous commitment`)
      }
    }
  }
  return { conflict, reasons, byRevision }
}

function explorerUrlForCheckedTx(signature, network) {
  const sig = String(signature || '').trim()
  if (!sig || sig.length < 64 || sig.length > 128 || !/^[1-9A-HJ-NP-Za-km-z]+$/.test(sig)) return null
  if (!['devnet', 'testnet', 'mainnet-beta'].includes(network)) return null
  const cluster = network === 'mainnet-beta' ? '' : `?cluster=${network}`
  return `https://explorer.solana.com/tx/${sig}${cluster}`
}

function finish(status, payload) {
  process.stdout.write(JSON.stringify({ status, ...payload }, null, 2) + '\n')
  process.exit(status === 'current' || status === 'superseded' ? 0 : 2)
}

async function main() {
  const bundlePath = arg('bundle')
  const rpcUrl = arg('rpc')
  const publisher = arg('publisher')
  const network = arg('network', 'mainnet-beta')
  const bindingSecretHex = arg('binding-secret')
  if (!bundlePath || !rpcUrl || !publisher) {
    process.stderr.write(
      'usage: --bundle FILE --rpc URL --publisher PUBKEY --network mainnet-beta --binding-secret HEX\n'
    )
    process.exit(1)
  }
  const bundle = JSON.parse(fs.readFileSync(bundlePath, 'utf8'))
  const reasons = []
  if (bundle.schema !== 'paga.cycle.statement.bundle.v1') reasons.push('unsupported bundle schema')
  if (bundle.network !== network) reasons.push('bundle network does not match the expected network')
  if (bundle.publisher !== publisher) {
    reasons.push('bundle publisher does not match the expected publishing authority')
  }
  if (bundle.genesisHash !== GENESIS[network]) {
    reasons.push('bundle genesis hash does not match the expected network')
  }

  let binding = 'unchecked'
  if (bindingSecretHex) {
    const secret = Buffer.from(String(bindingSecretHex).trim(), 'hex')
    if (secret.length !== 32) {
      reasons.push('provider binding secret must be 32-byte hex')
      binding = 'mismatch'
    } else if (
      expectedBindingCommitment(bundle.cycleDay, secret, bundle.bindingScheme) !==
      bundle.statement?.providerBindingCommitment
    ) {
      reasons.push('statement does not match the provider-retained binding secret')
      binding = 'mismatch'
    } else {
      binding = 'matched'
    }
  }

  const blinding = Buffer.from(String(bundle.blindingHex || ''), 'hex')
  if (blinding.length !== 32) finish('invalid', { reasons: ['blinding must be 32-byte hex'], binding })
  let computedRoot
  try {
    const leaf = commitStatement(bundle.statement, blinding)
    computedRoot = rootFromPath(leaf, bundle.merklePath || [])
  } catch (err) {
    finish('invalid', {
      reasons: [err instanceof Error ? err.message : 'commitment reconstruction failed'],
      binding,
    })
  }
  if (computedRoot !== bundle.merkleRoot) {
    reasons.push('reconstructed Merkle root does not match the bundle root')
  }
  if (
    bundle.statement?.cycleDay !== bundle.cycleDay ||
    Number(bundle.statement?.revision) !== Number(bundle.revision)
  ) {
    reasons.push('statement cycle or revision does not match the bundle')
  }
  if (reasons.length) finish('invalid', { reasons, binding })

  if (!bundle.signature || bundle.publication !== 'finalized') {
    finish('inconclusive', { reasons: ['publication is not finalised'], binding })
  }

  let genesis
  try {
    genesis = await rpcCall(rpcUrl, 'getGenesisHash', [])
  } catch (err) {
    finish('inconclusive', {
      reasons: [err instanceof Error ? err.message : 'RPC unavailable'],
      binding,
    })
  }
  if (genesis !== GENESIS[network]) reasons.push('RPC genesis hash is not the expected network')

  let tx
  try {
    tx = await rpcCall(rpcUrl, 'getTransaction', [
      bundle.signature,
      { encoding: 'jsonParsed', commitment: 'finalized', maxSupportedTransactionVersion: 1 },
    ])
  } catch (err) {
    finish('inconclusive', {
      reasons: [err instanceof Error ? err.message : 'RPC unavailable'],
      binding,
    })
  }
  if (!tx) finish('inconclusive', { reasons: ['transaction not yet visible at finalized commitment'], binding })
  if (tx.meta?.err) reasons.push('transaction failed')

  let confirmation
  try {
    const statuses = await rpcCall(rpcUrl, 'getSignatureStatuses', [
      [bundle.signature],
      { searchTransactionHistory: true },
    ])
    confirmation = statuses?.value?.[0]?.confirmationStatus
  } catch (err) {
    finish('inconclusive', {
      reasons: [err instanceof Error ? err.message : 'RPC unavailable'],
      binding,
    })
  }
  if (!confirmation) finish('inconclusive', { reasons: ['transaction finality could not be confirmed'], binding })
  if (confirmation !== 'finalized') finish('inconclusive', { reasons: ['transaction is not finalised'], binding })

  if (feePayer(tx) !== publisher) {
    reasons.push('transaction fee payer is not the expected publishing authority')
  }
  const expectedMemo = encodeMemo(bundle, network)
  const memos = memosFromTx(tx)
  if (!memos.includes(expectedMemo)) reasons.push('on-chain memo does not match the bundle commitment')
  const onChainRoot = (memos.find((m) => m.startsWith(MEMO_PREFIX + '|')) || '').split('|')[4]
  if (onChainRoot && onChainRoot !== computedRoot) {
    reasons.push('on-chain Merkle root does not match the reconstructed root')
  }
  if (reasons.length) finish('invalid', { reasons, binding, signature: bundle.signature })

  const lookupAddress = cycleLookupAddress(network, bundle.cycleDay)
  const history = await discover(
    rpcUrl,
    publisher,
    network,
    bundle.cycleDay,
    accountKeys(tx).includes(lookupAddress) ? lookupAddress : null,
    accountKeys(tx).includes(lookupAddress) ? bundle.signature : null
  )
  const analysis = analyze(history.publications, bundle.cycleDay)
  const discovered = history.publications.map(({ memo, ...row }) => row)
  if (analysis.conflict) {
    finish('conflict', { reasons: analysis.reasons, binding, historyComplete: history.complete, discovered })
  }
  const onChain = analysis.byRevision.get(Number(bundle.revision))
  if (history.complete && !onChain) {
    finish('invalid', {
      reasons: ['checked chain history does not contain this cycle revision'],
      binding,
      historyComplete: true,
      discovered,
    })
  }
  if (onChain && onChain.merkleRoot !== bundle.merkleRoot) {
    finish('conflict', {
      reasons: ['checked chain history contains a different root for this revision'],
      binding,
      historyComplete: history.complete,
      discovered,
    })
  }
  const later = [...analysis.byRevision.values()]
    .filter((row) => row.revision > Number(bundle.revision))
    .sort((a, b) => a.revision - b.revision)
  const successor = later.find(
    (row) =>
      row.revision === Number(bundle.revision) + 1 && row.previousRoot === bundle.merkleRoot
  )
  if (successor) {
    if (binding !== 'matched') {
      finish('inconclusive', {
        reasons: [
          'a later finalized revision names this commitment',
          'the provider-retained binding secret was not supplied, so identity is not established',
        ],
        binding,
        historyComplete: history.complete,
        discovered,
      })
    }
    finish('superseded', {
      reasons: [
        'a later finalized revision names this commitment; this historical statement still verifies',
      ],
      binding,
      historyComplete: history.complete,
      discovered,
      memo: expectedMemo,
      signature: bundle.signature,
      explorerUrl: explorerUrlForCheckedTx(bundle.signature, network),
    })
  }
  if (later.length > 0) {
    finish('conflict', {
      reasons: ['a later publication does not continue this commitment'],
      binding,
      historyComplete: history.complete,
      discovered,
    })
  }
  if (!history.complete) {
    finish('inconclusive', {
      reasons: [
        ...history.reasons,
        'available chain history is incomplete, so this statement is not reported as current',
      ],
      binding,
      historyComplete: false,
      discovered,
    })
  }
  if (binding !== 'matched') {
    finish('inconclusive', {
      reasons: [
        'the published statement verifies, but the provider-retained binding secret was not supplied',
      ],
      binding,
      historyComplete: true,
      discovered,
    })
  }
  finish('current', {
    reasons: [],
    binding,
    historyComplete: true,
    discovered,
    memo: expectedMemo,
    signature: bundle.signature,
    explorerUrl: explorerUrlForCheckedTx(bundle.signature, network),
  })
}

main().catch((err) => {
  process.stderr.write(String(err && err.stack ? err.stack : err) + '\n')
  process.exit(1)
})
