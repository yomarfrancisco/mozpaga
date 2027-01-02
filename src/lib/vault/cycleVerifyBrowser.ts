/** Browser verifier for a cycle-statement bundle. Calls only the chosen Solana RPC. */

export const CYCLE_MAINNET_RPC = 'https://solana-rpc.publicnode.com'
export const CYCLE_MAINNET_RPC_BACKUP = 'https://moltnode.ag/solana'

import { explorerUrlForCheckedTx } from './cycleVerifyTrust'

const DOMAIN_STATEMENT = 'paga.cycle.statement.v1'
const DOMAIN_LEAF = 'paga.cycle.leaf.v1'
const DOMAIN_NODE = 'paga.cycle.node.v1'
const DOMAIN_ROOT = 'paga.cycle.root.v1'
const DOMAIN_BINDING = 'paga.cycle.binding.v1'
const MEMO_PREFIX = 'paga.cycle.v1'
const MEMO_PROGRAM_ID = 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr'
const GENESIS: Record<string, string> = {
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
] as const
const SIGNATURE_PAGE = 1000
const MAX_SIGNATURE_PAGES = 20
const LOOKUP_DOMAIN = 'paga.cycle.lookup.v1'
const BASE58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'

function base58Encode(bytes: Uint8Array): string {
  let zeros = 0
  while (zeros < bytes.length && bytes[zeros] === 0) zeros += 1
  const digits = [0]
  for (let i = zeros; i < bytes.length; i += 1) {
    let carry = bytes[i]!
    for (let j = 0; j < digits.length; j += 1) {
      carry += digits[j]! << 8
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

async function cycleLookupAddress(network: string, cycleDay: string): Promise<string> {
  const digest = await sha256(utf8(`${LOOKUP_DOMAIN}|${network}|${cycleDay}`))
  return base58Encode(digest)
}

function accountKeys(tx: {
  transaction?: { message?: { accountKeys?: Array<string | { pubkey: string }> } }
}): string[] {
  return (tx.transaction?.message?.accountKeys || []).map((key) =>
    typeof key === 'string' ? key : key.pubkey
  )
}

export type BrowserStatementStatus =
  | 'current'
  | 'superseded'
  | 'invalid'
  | 'conflict'
  | 'inconclusive'

export type BrowserVerifyResult = {
  status: BrowserStatementStatus
  reasons: string[]
  explorerUrl: string | null
  binding: 'matched' | 'mismatch' | 'unchecked'
  historyComplete: boolean
  discovered: Array<{
    signature: string
    revision: number
    merkleRoot: string
    previousRoot: string | null
  }>
}

type Bytes = Uint8Array<ArrayBuffer>

type Discovered = BrowserVerifyResult['discovered'][number] & { memo: string }

function hex(bytes: ArrayBuffer | Uint8Array): string {
  return Array.from(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

function fromHex(value: string): Bytes {
  const clean = value.trim().toLowerCase()
  if (!/^[0-9a-f]*$/.test(clean) || clean.length % 2 !== 0) return new Uint8Array()
  const out = new Uint8Array(clean.length / 2)
  for (let i = 0; i < out.length; i += 1) out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16)
  return out
}

function concat(parts: Uint8Array[]): Bytes {
  const total = parts.reduce((n, p) => n + p.length, 0)
  const out = new Uint8Array(total)
  let offset = 0
  for (const part of parts) {
    out.set(part, offset)
    offset += part.length
  }
  return out
}

function u32be(n: number): Bytes {
  return new Uint8Array([(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255])
}

function i64be(units: string): Bytes {
  let value = BigInt(units)
  const out = new Uint8Array(8)
  for (let i = 7; i >= 0; i -= 1) {
    out[i] = Number(value & BigInt(255))
    value >>= BigInt(8)
  }
  return out
}

function utf8(text: string): Bytes {
  return new Uint8Array(new TextEncoder().encode(text))
}

function lenPrefixed(text: string): Bytes {
  const body = utf8(text)
  return concat([new Uint8Array([(body.length >> 8) & 255, body.length & 255]), body])
}

async function sha256(data: Bytes): Promise<Bytes> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', data))
}

async function bindingCommitment(cycleDay: string, secret: Bytes): Promise<string> {
  return hex(
    await sha256(concat([utf8(DOMAIN_BINDING), new Uint8Array([0]), lenPrefixed(cycleDay), secret]))
  )
}

async function expectedBindingCommitment(
  cycleDay: string,
  secret: Bytes,
  scheme: unknown
): Promise<string> {
  if (scheme === 'standing-key-v1') {
    const publicKey = await sha256(
      concat([utf8('paga.cycle.binding.pub.v1'), new Uint8Array([0]), secret])
    )
    return hex(
      await sha256(
        concat([utf8(DOMAIN_BINDING), new Uint8Array([0]), lenPrefixed(cycleDay), publicKey])
      )
    )
  }
  return bindingCommitment(cycleDay, secret)
}

async function commitStatement(statement: Record<string, unknown>, blinding: Bytes): Promise<string> {
  const commitment = String(statement.providerBindingCommitment || '')
  if (!/^[0-9a-f]{64}$/.test(commitment)) {
    throw new Error('providerBindingCommitment must be 32-byte lowercase hex')
  }
  const parts: Bytes[] = [
    lenPrefixed(DOMAIN_STATEMENT),
    u32be(Number(statement.version)),
    lenPrefixed(String(statement.cycleDay)),
    u32be(Number(statement.revision)),
    lenPrefixed(String(statement.currency)),
    new Uint8Array([Number(statement.decimals)]),
  ]
  for (const field of FIELDS) {
    parts.push(lenPrefixed(field))
    parts.push(i64be(String(statement[field])))
  }
  parts.push(lenPrefixed('providerBindingCommitment'))
  parts.push(fromHex(commitment))
  const encoded = concat(parts)
  return hex(await sha256(concat([utf8(DOMAIN_LEAF), new Uint8Array([0]), encoded, blinding])))
}

async function hashNode(left: string, right: string): Promise<string> {
  return hex(
    await sha256(concat([utf8(DOMAIN_NODE), new Uint8Array([0]), fromHex(left), fromHex(right)]))
  )
}

async function rootFromPath(
  leaf: string,
  path: Array<{ side: string; hash: string }>
): Promise<string> {
  let hash = leaf
  for (const step of path) {
    hash = step.side === 'left' ? await hashNode(step.hash, hash) : await hashNode(hash, step.hash)
  }
  return hex(await sha256(concat([utf8(DOMAIN_ROOT), new Uint8Array([0]), u32be(1), fromHex(hash)])))
}

function rpcUrls(url: string | string[]): string[] {
  const urls = (Array.isArray(url) ? url : [url]).map((value) => String(value || '').trim()).filter(Boolean)
  return Array.from(new Set(urls))
}

async function rpcCallOnce(url: string, method: string, params: unknown[]): Promise<unknown> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  })
  if (!res.ok) throw new Error(`Solana RPC HTTP ${res.status}`)
  const json = (await res.json()) as { result?: unknown; error?: { message?: string } }
  if (json.error) throw new Error(json.error.message || 'Solana RPC error')
  return json.result
}

async function rpcCall(url: string | string[], method: string, params: unknown[]): Promise<unknown> {
  const urls = rpcUrls(url)
  if (!urls.length) throw new Error('Solana RPC URL missing')
  let lastError: unknown
  for (let i = 0; i < urls.length; i += 1) {
    try {
      const result = await rpcCallOnce(urls[i]!, method, params)
      if (result == null && i < urls.length - 1) continue
      return result
    } catch (err) {
      lastError = err
      if (i === urls.length - 1) throw err
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Solana RPC unavailable')
}

export function cycleRpcList(primary: string, backup?: string | null): string[] {
  return rpcUrls([primary, backup || ''])
}

function parseMemo(text: string): {
  network: string
  cycleDay: string
  revision: number
  merkleRoot: string
  previousRoot: string | null
} | null {
  const parts = String(text || '').trim().split('|')
  if (parts.length !== 6 || parts[0] !== MEMO_PREFIX) return null
  const revision = Number(parts[3])
  if (!Number.isInteger(revision) || revision < 1) return null
  if (!/^[0-9a-f]{64}$/.test(parts[4] || '')) return null
  const previousRoot = parts[5] === '-' ? null : parts[5] || null
  if (previousRoot && !/^[0-9a-f]{64}$/.test(previousRoot)) return null
  return {
    network: parts[1] || '',
    cycleDay: parts[2] || '',
    revision,
    merkleRoot: parts[4] || '',
    previousRoot,
  }
}

function memosFromTx(tx: {
  transaction?: {
    message?: {
      instructions?: Array<{ programId?: string; program?: string; parsed?: unknown }>
    }
  }
}): string[] {
  const memos: string[] = []
  for (const ix of tx.transaction?.message?.instructions || []) {
    if (ix.programId !== MEMO_PROGRAM_ID && ix.program !== 'spl-memo') continue
    if (typeof ix.parsed === 'string') memos.push(ix.parsed)
  }
  return memos
}

function feePayer(tx: {
  transaction?: { message?: { accountKeys?: Array<string | { pubkey: string }> } }
}): string {
  const key = tx.transaction?.message?.accountKeys?.[0]
  return typeof key === 'string' ? key : key?.pubkey || ''
}

async function scanHistory(params: {
  rpcUrl: string | string[]
  address: string
  publisher: string
  network: string
  cycleDay: string
  historyLabel: string
  untilSignature?: string | null
}): Promise<{ complete: boolean; publications: Discovered[]; reasons: string[] }> {
  const publications: Discovered[] = []
  let before: string | undefined
  try {
    for (let page = 0; page < MAX_SIGNATURE_PAGES; page += 1) {
      const opts: Record<string, unknown> = { limit: SIGNATURE_PAGE, commitment: 'finalized' }
      if (before) opts.before = before
      if (params.untilSignature) opts.until = params.untilSignature
      const rows = (await rpcCall(params.rpcUrl, 'getSignaturesForAddress', [
        params.address,
        opts,
      ])) as Array<{ signature: string; err: unknown }>
      if (!Array.isArray(rows)) {
        return {
          complete: false,
          publications,
          reasons: [`${params.historyLabel} history was not a signature list`],
        }
      }
      if (rows.length === 0) return { complete: true, publications, reasons: [] }
      for (const row of rows) {
        if (row.err) continue
        const tx = (await rpcCall(params.rpcUrl, 'getTransaction', [
          row.signature,
          { encoding: 'jsonParsed', commitment: 'finalized', maxSupportedTransactionVersion: 1 },
        ])) as {
          meta?: { err?: unknown }
          transaction?: {
            message?: {
              accountKeys?: Array<string | { pubkey: string }>
              instructions?: Array<{ programId?: string; program?: string; parsed?: unknown }>
            }
          }
        } | null
        if (!tx) {
          return {
            complete: false,
            publications,
            reasons: [`a finalized ${params.historyLabel} signature was not readable`],
          }
        }
        if (tx.meta?.err) continue
        const statuses = (await rpcCall(params.rpcUrl, 'getSignatureStatuses', [
          [row.signature],
          { searchTransactionHistory: true },
        ])) as { value?: Array<{ confirmationStatus?: string } | null> }
        const confirmation = statuses?.value?.[0]?.confirmationStatus
        if (confirmation && confirmation !== 'finalized') {
          return {
            complete: false,
            publications,
            reasons: [`a ${params.historyLabel} transaction was not finalized`],
          }
        }
        if (!confirmation) {
          return {
            complete: false,
            publications,
            reasons: ['transaction finality could not be confirmed'],
          }
        }
        if (feePayer(tx) !== params.publisher) continue
        for (const memoText of memosFromTx(tx)) {
          const memo = parseMemo(memoText)
          if (!memo || memo.network !== params.network || memo.cycleDay !== params.cycleDay) continue
          publications.push({
            signature: row.signature,
            revision: memo.revision,
            merkleRoot: memo.merkleRoot,
            previousRoot: memo.previousRoot,
            memo: memoText,
          })
        }
      }
      before = rows[rows.length - 1]!.signature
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
    reasons: [`${params.historyLabel} history exceeded the scan limit`],
  }
}

function mergeHistory(
  left: { complete: boolean; publications: Discovered[]; reasons: string[] },
  right: { complete: boolean; publications: Discovered[]; reasons: string[] }
) {
  const bySignature = new Map<string, Discovered>()
  for (const row of [...left.publications, ...right.publications]) {
    bySignature.set(row.signature, row)
  }
  return {
    complete: left.complete && right.complete,
    publications: Array.from(bySignature.values()),
    reasons: [...left.reasons, ...right.reasons],
  }
}

async function discover(params: {
  rpcUrl: string | string[]
  publisher: string
  network: string
  cycleDay: string
  lookupAddress?: string | null
  afterSignature?: string | null
}): Promise<{ complete: boolean; publications: Discovered[]; reasons: string[] }> {
  if (params.lookupAddress) {
    const lookup = await scanHistory({
      rpcUrl: params.rpcUrl,
      address: params.lookupAddress,
      publisher: params.publisher,
      network: params.network,
      cycleDay: params.cycleDay,
      historyLabel: 'cycle lookup',
    })
    const later = await scanHistory({
      rpcUrl: params.rpcUrl,
      address: params.publisher,
      publisher: params.publisher,
      network: params.network,
      cycleDay: params.cycleDay,
      historyLabel: 'publishing-authority',
      untilSignature: params.afterSignature || null,
    })
    return mergeHistory(lookup, later)
  }
  return scanHistory({
    rpcUrl: params.rpcUrl,
    address: params.publisher,
    publisher: params.publisher,
    network: params.network,
    cycleDay: params.cycleDay,
    historyLabel: 'publishing-authority',
  })
}

function analyze(publications: Discovered[], cycleDay: string) {
  const reasons: string[] = []
  const byRevision = new Map<number, Discovered>()
  let conflict = false
  const seen = new Map<number, Discovered[]>()
  for (const row of publications) {
    const list = seen.get(row.revision) || []
    list.push(row)
    seen.set(row.revision, list)
  }
  Array.from(seen.entries()).forEach(([revision, rows]) => {
    const roots = new Set(rows.map((row) => row.merkleRoot))
    const previous = new Set(rows.map((row) => row.previousRoot || '-'))
    if (roots.size > 1 || previous.size > 1) {
      conflict = true
      reasons.push(`conflicting publications for cycle ${cycleDay} revision ${revision}`)
    }
    byRevision.set(revision, rows[0]!)
  })
  const revisions = Array.from(byRevision.keys()).sort((a, b) => a - b)
  if (revisions.length > 0 && revisions[0] !== 1) {
    conflict = true
    reasons.push('revision sequence does not start at 1')
  }
  for (let i = 0; i < revisions.length; i += 1) {
    const revision = revisions[i]!
    if (revision !== i + 1) {
      conflict = true
      reasons.push('revision sequence has a gap')
      break
    }
    const row = byRevision.get(revision)!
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

export async function verifyCycleBundleInBrowser(params: {
  bundle: Record<string, unknown>
  rpcUrl: string
  rpcFallbackUrl?: string | null
  expectedPublisher: string
  expectedNetwork: string
  bindingSecretHex?: string | null
}): Promise<BrowserVerifyResult> {
  const rpcUrl = cycleRpcList(params.rpcUrl, params.rpcFallbackUrl)
  const reasons: string[] = []
  const bundle = params.bundle
  const statement = (bundle.statement || {}) as Record<string, unknown>
  const explorerUrl = explorerUrlForCheckedTx(bundle.signature, params.expectedNetwork)
  const finish = (
    status: BrowserStatementStatus,
    extra: string[],
    binding: BrowserVerifyResult['binding'],
    historyComplete = false,
    discovered: BrowserVerifyResult['discovered'] = []
  ): BrowserVerifyResult => ({
    status,
    reasons: extra,
    explorerUrl,
    binding,
    historyComplete,
    discovered,
  })

  if (!String(params.expectedPublisher || '').trim()) {
    return finish('invalid', ['a publishing key must be PAGA’s published key or one you enter'], 'unchecked')
  }
  if (bundle.schema !== 'paga.cycle.statement.bundle.v1') reasons.push('unsupported bundle schema')
  if (bundle.network !== params.expectedNetwork) {
    reasons.push('bundle network does not match the expected network')
  }
  if (bundle.publisher !== params.expectedPublisher) {
    reasons.push('bundle publisher does not match the expected publishing authority')
  }
  if (bundle.genesisHash !== GENESIS[params.expectedNetwork]) {
    reasons.push('bundle genesis hash does not match the expected network')
  }

  let binding: BrowserVerifyResult['binding'] = 'unchecked'
  if (params.bindingSecretHex) {
    const secret = fromHex(params.bindingSecretHex)
    if (secret.length !== 32) {
      reasons.push('provider binding secret must be 32-byte hex')
      binding = 'mismatch'
    } else {
      const expected = await expectedBindingCommitment(
        String(bundle.cycleDay || ''),
        secret,
        bundle.bindingScheme
      )
      if (expected !== statement.providerBindingCommitment) {
        reasons.push('statement does not match the provider-retained binding secret')
        binding = 'mismatch'
      } else {
        binding = 'matched'
      }
    }
  }

  const blinding = fromHex(String(bundle.blindingHex || ''))
  if (blinding.length !== 32) {
    return finish('invalid', ['blinding must be 32-byte hex'], binding)
  }
  let computedRoot: string
  try {
    const leaf = await commitStatement(statement, blinding)
    computedRoot = await rootFromPath(
      leaf,
      (bundle.merklePath || []) as Array<{ side: string; hash: string }>
    )
  } catch (err) {
    return finish(
      'invalid',
      [err instanceof Error ? err.message : 'commitment reconstruction failed'],
      binding
    )
  }
  if (computedRoot !== bundle.merkleRoot) {
    reasons.push('reconstructed Merkle root does not match the bundle root')
  }
  if (statement.cycleDay !== bundle.cycleDay || Number(statement.revision) !== Number(bundle.revision)) {
    reasons.push('statement cycle or revision does not match the bundle')
  }
  if (reasons.length) return finish('invalid', reasons, binding)

  if (!bundle.signature || bundle.publication !== 'finalized') {
    return finish('inconclusive', ['publication is not finalised'], binding)
  }

  let genesis: unknown
  try {
    genesis = await rpcCall(rpcUrl, 'getGenesisHash', [])
  } catch (err) {
    return finish('inconclusive', [err instanceof Error ? err.message : 'RPC unavailable'], binding)
  }
  if (genesis !== GENESIS[params.expectedNetwork]) {
    reasons.push('RPC genesis hash is not the expected network')
  }

  let tx: {
    meta?: { err?: unknown }
    transaction?: {
      message?: {
        accountKeys?: Array<string | { pubkey: string }>
        instructions?: Array<{ programId?: string; program?: string; parsed?: unknown }>
      }
    }
  } | null
  try {
    tx = (await rpcCall(rpcUrl, 'getTransaction', [
      bundle.signature,
      { encoding: 'jsonParsed', commitment: 'finalized', maxSupportedTransactionVersion: 1 },
    ])) as typeof tx
  } catch (err) {
    return finish('inconclusive', [err instanceof Error ? err.message : 'RPC unavailable'], binding)
  }
  if (!tx) {
    return finish('inconclusive', ['transaction not yet visible at finalized commitment'], binding)
  }
  if (tx.meta?.err) reasons.push('transaction failed')
  try {
    const statuses = (await rpcCall(rpcUrl, 'getSignatureStatuses', [
      [bundle.signature],
      { searchTransactionHistory: true },
    ])) as { value?: Array<{ confirmationStatus?: string } | null> }
    const confirmation = statuses?.value?.[0]?.confirmationStatus
    if (!confirmation) {
      return finish('inconclusive', ['transaction finality could not be confirmed'], binding)
    }
    if (confirmation !== 'finalized') {
      return finish('inconclusive', ['transaction is not finalised'], binding)
    }
  } catch (err) {
    return finish('inconclusive', [err instanceof Error ? err.message : 'RPC unavailable'], binding)
  }
  if (feePayer(tx) !== params.expectedPublisher) {
    reasons.push('transaction fee payer is not the expected publishing authority')
  }
  const expectedMemo = [
    MEMO_PREFIX,
    params.expectedNetwork,
    bundle.cycleDay,
    String(bundle.revision),
    bundle.merkleRoot,
    bundle.previousRoot || '-',
  ].join('|')
  const memos = memosFromTx(tx)
  if (!memos.includes(expectedMemo)) reasons.push('on-chain memo does not match the bundle commitment')
  const onChainRoot = (memos.find((m) => m.startsWith(`${MEMO_PREFIX}|`)) || '').split('|')[4]
  if (onChainRoot && onChainRoot !== computedRoot) {
    reasons.push('on-chain Merkle root does not match the reconstructed root')
  }
  if (reasons.length) return finish('invalid', reasons, binding)

  const lookupAddress = await cycleLookupAddress(
    params.expectedNetwork,
    String(bundle.cycleDay || '')
  )
  const history = await discover({
    rpcUrl,
    publisher: params.expectedPublisher,
    network: params.expectedNetwork,
    cycleDay: String(bundle.cycleDay || ''),
    lookupAddress: accountKeys(tx).includes(lookupAddress) ? lookupAddress : null,
    afterSignature: accountKeys(tx).includes(lookupAddress) ? String(bundle.signature || '') : null,
  })
  const analysis = analyze(history.publications, String(bundle.cycleDay || ''))
  const discovered = history.publications.map(({ memo: _memo, ...row }) => row)
  if (analysis.conflict) {
    return finish('conflict', analysis.reasons, binding, history.complete, discovered)
  }
  const revision = Number(bundle.revision)
  const onChain = analysis.byRevision.get(revision)
  if (history.complete && !onChain) {
    return finish(
      'invalid',
      ['checked chain history does not contain this cycle revision'],
      binding,
      true,
      discovered
    )
  }
  if (onChain && onChain.merkleRoot !== bundle.merkleRoot) {
    return finish(
      'conflict',
      ['checked chain history contains a different root for this revision'],
      binding,
      history.complete,
      discovered
    )
  }
  const later = Array.from(analysis.byRevision.values())
    .filter((row) => row.revision > revision)
    .sort((a, b) => a.revision - b.revision)
  const successor = later.find(
    (row) => row.revision === revision + 1 && row.previousRoot === bundle.merkleRoot
  )
  if (successor) {
    if (binding !== 'matched') {
      return finish(
        'inconclusive',
        [
          'a later finalized revision names this commitment',
          'the provider-retained binding secret was not supplied, so identity is not established',
        ],
        binding,
        history.complete,
        discovered
      )
    }
    return finish(
      'superseded',
      ['a later finalized revision names this commitment; this historical statement still verifies'],
      binding,
      history.complete,
      discovered
    )
  }
  if (later.length > 0) {
    return finish(
      'conflict',
      ['a later publication does not continue this commitment'],
      binding,
      history.complete,
      discovered
    )
  }
  if (!history.complete) {
    return finish(
      'inconclusive',
      [
        ...history.reasons,
        'available chain history is incomplete, so this statement is not reported as current',
      ],
      binding,
      false,
      discovered
    )
  }
  if (binding !== 'matched') {
    return finish(
      'inconclusive',
      ['the published statement verifies, but the provider-retained binding secret was not supplied'],
      binding,
      true,
      discovered
    )
  }
  return finish('current', [], binding, true, discovered)
}
