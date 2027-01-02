/** Browser verifier for a cycle-statement bundle. Calls only the chosen Solana RPC. */

const DOMAIN_STATEMENT = 'paga.cycle.statement.v1'
const DOMAIN_LEAF = 'paga.cycle.leaf.v1'
const DOMAIN_NODE = 'paga.cycle.node.v1'
const DOMAIN_ROOT = 'paga.cycle.root.v1'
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

export type BrowserVerifyResult = {
  status: 'valid' | 'invalid' | 'pending' | 'superseded'
  reasons: string[]
  explorerUrl: string | null
}

type Bytes = Uint8Array<ArrayBuffer>

function hex(bytes: ArrayBuffer | Uint8Array): string {
  return Array.from(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

function fromHex(value: string): Bytes {
  const clean = value.trim()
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

async function commitStatement(statement: Record<string, unknown>, blinding: Bytes): Promise<string> {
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

async function rpcCall(url: string, method: string, params: unknown[]): Promise<unknown> {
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

export async function verifyCycleBundleInBrowser(params: {
  bundle: Record<string, unknown>
  rpcUrl: string
  expectedPublisher: string
  expectedNetwork: string
  laterBundle?: Record<string, unknown> | null
}): Promise<BrowserVerifyResult> {
  const reasons: string[] = []
  const bundle = params.bundle
  const statement = (bundle.statement || {}) as Record<string, unknown>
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
  const blinding = fromHex(String(bundle.blindingHex || ''))
  if (blinding.length !== 32) {
    return { status: 'invalid', reasons: ['blinding must be 32-byte hex'], explorerUrl: null }
  }
  const leaf = await commitStatement(statement, blinding)
  const computedRoot = await rootFromPath(
    leaf,
    (bundle.merklePath || []) as Array<{ side: string; hash: string }>
  )
  if (computedRoot !== bundle.merkleRoot) {
    reasons.push('reconstructed Merkle root does not match the bundle root')
  }
  const explorerUrl =
    typeof bundle.explorerUrl === 'string'
      ? bundle.explorerUrl
      : bundle.signature
        ? `https://explorer.solana.com/tx/${bundle.signature}${
            params.expectedNetwork === 'mainnet-beta' ? '' : `?cluster=${params.expectedNetwork}`
          }`
        : null
  if (!bundle.signature || bundle.publication !== 'finalized') {
    if (reasons.length) return { status: 'invalid', reasons, explorerUrl }
    return { status: 'pending', reasons: ['publication is not finalised'], explorerUrl }
  }
  let genesis: unknown
  try {
    genesis = await rpcCall(params.rpcUrl, 'getGenesisHash', [])
  } catch (err) {
    return {
      status: 'pending',
      reasons: [err instanceof Error ? err.message : 'RPC unavailable'],
      explorerUrl,
    }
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
    tx = (await rpcCall(params.rpcUrl, 'getTransaction', [
      bundle.signature,
      { encoding: 'jsonParsed', commitment: 'finalized', maxSupportedTransactionVersion: 0 },
    ])) as typeof tx
  } catch (err) {
    return {
      status: 'pending',
      reasons: [err instanceof Error ? err.message : 'RPC unavailable'],
      explorerUrl,
    }
  }
  if (!tx) return { status: 'pending', reasons: ['transaction not yet visible at finalized commitment'], explorerUrl }
  if (tx.meta?.err) reasons.push('transaction failed')
  const keys = (tx.transaction?.message?.accountKeys || []).map((k) =>
    typeof k === 'string' ? k : k.pubkey
  )
  if (keys[0] !== params.expectedPublisher) {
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
  const memos: string[] = []
  for (const ix of tx.transaction?.message?.instructions || []) {
    if (ix.programId !== MEMO_PROGRAM_ID && ix.program !== 'spl-memo') continue
    if (typeof ix.parsed === 'string') memos.push(ix.parsed)
  }
  if (!memos.includes(expectedMemo)) reasons.push('on-chain memo does not match the bundle commitment')
  const onChainRoot = (memos.find((m) => m.startsWith(`${MEMO_PREFIX}|`)) || '').split('|')[4]
  if (onChainRoot && onChainRoot !== computedRoot) {
    reasons.push('on-chain Merkle root does not match the reconstructed root')
  }
  const later = params.laterBundle
  const superseded = Boolean(
    later &&
      later.previousRoot === bundle.merkleRoot &&
      Number(later.revision) === Number(bundle.revision) + 1
  )
  if (reasons.length) return { status: 'invalid', reasons, explorerUrl }
  if (superseded) {
    return {
      status: 'superseded',
      reasons: ['a later revision references this commitment; this historical statement still verifies'],
      explorerUrl,
    }
  }
  return { status: 'valid', reasons: [], explorerUrl }
}
