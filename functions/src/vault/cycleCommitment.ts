/**
 * Versioned Merkle commitment for a closed vault capital cycle.
 *
 * Accounting definitions stay in capitalLedger / vaultFloatPolicy.
 * This module only encodes already-computed statement amounts, blinds them,
 * and builds an inclusion tree. Solana stores the Merkle root, not statements.
 */
import * as crypto from 'crypto'

export const CYCLE_COMMITMENT_VERSION = 1
export const CYCLE_STATEMENT_SCHEMA = 'paga.cycle.statement.v1'
export const CYCLE_BUNDLE_SCHEMA = 'paga.cycle.statement.bundle.v1'
export const CYCLE_MEMO_PREFIX = 'paga.cycle.v1'
export const USDC_CURRENCY = 'USDC'
export const USDC_DECIMALS = 6
export const USDC_UNIT = 1_000_000

export const DOMAIN_STATEMENT = 'paga.cycle.statement.v1'
export const DOMAIN_LEAF = 'paga.cycle.leaf.v1'
export const DOMAIN_NODE = 'paga.cycle.node.v1'
export const DOMAIN_EMPTY = 'paga.cycle.empty.v1'
export const DOMAIN_ROOT = 'paga.cycle.root.v1'
export const DOMAIN_BINDING = 'paga.cycle.binding.v1'
export const DOMAIN_BINDING_PUB = 'paga.cycle.binding.pub.v1'
export const DOMAIN_BINDING_UNBOUND = 'paga.cycle.binding.unbound.v1'
export const CYCLE_BINDING_MESSAGE = 'PAGA cycle statement secret v1'
export const BINDING_SCHEME_CYCLE_SECRET = 'cycle-secret-v1'
export const BINDING_SCHEME_STANDING_KEY = 'standing-key-v1'

export type BindingScheme =
  | typeof BINDING_SCHEME_CYCLE_SECRET
  | typeof BINDING_SCHEME_STANDING_KEY

export const STATEMENT_AMOUNT_FIELDS = [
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

export type StatementAmountField = (typeof STATEMENT_AMOUNT_FIELDS)[number]

export type CycleStatementAmounts = Record<StatementAmountField, string>

export type CycleStatement = CycleStatementAmounts & {
  schema: typeof CYCLE_STATEMENT_SCHEMA
  version: typeof CYCLE_COMMITMENT_VERSION
  cycleDay: string
  revision: number
  currency: typeof USDC_CURRENCY
  decimals: typeof USDC_DECIMALS
  /** SHA-256 commitment to a provider-retained secret. Never the secret itself. */
  providerBindingCommitment: string
}

export type MerkleSibling = {
  side: 'left' | 'right'
  hash: string
}

export type MerkleTree = {
  leaves: string[]
  layers: string[][]
  root: string
  leafCount: number
  paddedCount: number
}

export type CycleMemo = {
  version: number
  network: string
  cycleDay: string
  revision: number
  merkleRoot: string
  previousRoot: string | null
}

const CYCLE_DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/
const HEX32_RE = /^[0-9a-f]{64}$/

export function sha256(data: Buffer | string): Buffer {
  return crypto.createHash('sha256').update(data).digest()
}

export function sha256Hex(data: Buffer | string): string {
  return sha256(data).toString('hex')
}

/** Convert a ledger USDC number (already rounded to 6 d.p.) into integer micro-USDC. */
export function usdcToUnits(amountUsdc: number): bigint {
  if (!Number.isFinite(amountUsdc)) {
    throw new Error('USDC amount must be finite')
  }
  const units = Math.round(amountUsdc * USDC_UNIT)
  if (!Number.isSafeInteger(units)) {
    throw new Error('USDC amount exceeds safe integer micro-units')
  }
  return BigInt(units)
}

export function unitsToUsdc(units: bigint | string): number {
  const n = typeof units === 'string' ? BigInt(units) : units
  return Number(n) / USDC_UNIT
}

export function unitsString(amountUsdc: number): string {
  return usdcToUnits(amountUsdc).toString(10)
}

export function randomBlinding(): Buffer {
  return crypto.randomBytes(32)
}

/** Cryptographically random secret the provider retains before settlement. */
export function randomBindingSecret(): Buffer {
  return crypto.randomBytes(32)
}

/**
 * Cycle-scoped commitment to a provider-retained secret.
 * Including the cycle day keeps the same retained secret unlinkable across cycles
 * if a provider later opens two statements.
 */
export function bindingCommitmentHex(cycleDay: string, secret: Buffer): string {
  assertCycleDay(cycleDay)
  if (secret.length !== 32) {
    throw new Error('binding secret must be 32 bytes')
  }
  return sha256Hex(
    Buffer.concat([
      Buffer.from(DOMAIN_BINDING, 'utf8'),
      Buffer.from([0]),
      lenPrefixed(cycleDay),
      secret,
    ])
  )
}

/** Public key registered once. The secret itself is never sent to PAGA. */
export function publicBindingKeyHex(secret: Buffer): string {
  if (secret.length !== 32) {
    throw new Error('binding secret must be 32 bytes')
  }
  return sha256Hex(
    Buffer.concat([Buffer.from(DOMAIN_BINDING_PUB, 'utf8'), Buffer.from([0]), secret])
  )
}

/** Cycle hash the server can compute from the registered public key alone. */
export function standingBindingCommitmentHex(cycleDay: string, publicKeyHex: string): string {
  assertCycleDay(cycleDay)
  assertHex32(publicKeyHex, 'public binding key')
  return sha256Hex(
    Buffer.concat([
      Buffer.from(DOMAIN_BINDING, 'utf8'),
      Buffer.from([0]),
      lenPrefixed(cycleDay),
      Buffer.from(publicKeyHex, 'hex'),
    ])
  )
}

/** A provider with no registered key still gets a statement. No secret can match this hash. */
export function unboundBindingCommitmentHex(cycleDay: string, uid: string): string {
  assertCycleDay(cycleDay)
  return sha256Hex(
    Buffer.concat([
      Buffer.from(DOMAIN_BINDING_UNBOUND, 'utf8'),
      Buffer.from([0]),
      lenPrefixed(cycleDay),
      lenPrefixed(uid),
    ])
  )
}

export function secretFromPhantomSignature(signature: Buffer): Buffer {
  if (!signature.length) throw new Error('Phantom signature missing')
  return sha256(signature)
}

export function expectedBindingCommitmentHex(params: {
  scheme?: string | null
  cycleDay: string
  secret: Buffer
}): string {
  if (params.scheme === BINDING_SCHEME_STANDING_KEY) {
    return standingBindingCommitmentHex(params.cycleDay, publicBindingKeyHex(params.secret))
  }
  return bindingCommitmentHex(params.cycleDay, params.secret)
}

export function bindingSecretFromHex(hex: string): Buffer {
  const clean = String(hex || '').trim().toLowerCase()
  assertHex32(clean, 'binding secret')
  return Buffer.from(clean, 'hex')
}

export function assertCycleDay(cycleDay: string): void {
  if (!CYCLE_DAY_RE.test(cycleDay)) {
    throw new Error('cycleDay must be YYYY-MM-DD')
  }
}

export function assertHex32(value: string, label: string): void {
  if (!HEX32_RE.test(value)) {
    throw new Error(`${label} must be 32-byte lowercase hex`)
  }
}

function u32be(n: number): Buffer {
  if (!Number.isInteger(n) || n < 0 || n > 0xffffffff) {
    throw new Error('u32 out of range')
  }
  const buf = Buffer.alloc(4)
  buf.writeUInt32BE(n)
  return buf
}

function i64be(units: string): Buffer {
  if (!/^-?\d+$/.test(units)) {
    throw new Error('monetary units must be an integer decimal string')
  }
  const value = BigInt(units)
  const min = -(1n << 63n)
  const max = (1n << 63n) - 1n
  if (value < min || value > max) {
    throw new Error('monetary units exceed int64')
  }
  const buf = Buffer.alloc(8)
  buf.writeBigInt64BE(value)
  return buf
}

function lenPrefixed(text: string): Buffer {
  const body = Buffer.from(text, 'utf8')
  if (body.length > 0xffff) throw new Error('string too long for canonical encoding')
  const len = Buffer.alloc(2)
  len.writeUInt16BE(body.length)
  return Buffer.concat([len, body])
}

export function emptyStatementAmounts(): CycleStatementAmounts {
  return {
    openingCapitalUnits: '0',
    committedUnits: '0',
    deployedUnits: '0',
    capitalReturnedUnits: '0',
    realisedMarginUnits: '0',
    contractualShareUnits: '0',
    feesAndDeductionsUnits: '0',
    withdrawalsUnits: '0',
    closingCapitalUnits: '0',
    outstandingUnits: '0',
    adjustmentsUnits: '0',
  }
}

export function buildCycleStatement(params: {
  cycleDay: string
  revision: number
  amounts: Partial<Record<StatementAmountField, string | number | bigint>>
  providerBindingCommitment: string
}): CycleStatement {
  assertCycleDay(params.cycleDay)
  if (!Number.isInteger(params.revision) || params.revision < 1) {
    throw new Error('revision must be a positive integer')
  }
  assertHex32(params.providerBindingCommitment, 'providerBindingCommitment')
  const amounts = emptyStatementAmounts()
  for (const field of STATEMENT_AMOUNT_FIELDS) {
    const raw = params.amounts[field]
    if (raw == null) continue
    if (typeof raw === 'number') amounts[field] = unitsString(raw)
    else amounts[field] = BigInt(raw).toString(10)
  }
  return {
    schema: CYCLE_STATEMENT_SCHEMA,
    version: CYCLE_COMMITMENT_VERSION,
    cycleDay: params.cycleDay,
    revision: params.revision,
    currency: USDC_CURRENCY,
    decimals: USDC_DECIMALS,
    providerBindingCommitment: params.providerBindingCommitment,
    ...amounts,
  }
}

/**
 * Deterministic canonical encoding. Field order is fixed. Amounts are int64
 * micro-USDC. No JSON, no locale, no floating point.
 */
export function encodeStatementCanonical(statement: CycleStatement): Buffer {
  if (statement.schema !== CYCLE_STATEMENT_SCHEMA) {
    throw new Error('unsupported statement schema')
  }
  if (statement.version !== CYCLE_COMMITMENT_VERSION) {
    throw new Error('unsupported statement version')
  }
  if (statement.currency !== USDC_CURRENCY || statement.decimals !== USDC_DECIMALS) {
    throw new Error('statement currency must be USDC with 6 decimals')
  }
  assertCycleDay(statement.cycleDay)
  const parts: Buffer[] = [
    lenPrefixed(DOMAIN_STATEMENT),
    u32be(statement.version),
    lenPrefixed(statement.cycleDay),
    u32be(statement.revision),
    lenPrefixed(statement.currency),
    Buffer.from([statement.decimals]),
  ]
  for (const field of STATEMENT_AMOUNT_FIELDS) {
    parts.push(lenPrefixed(field))
    parts.push(i64be(statement[field]))
  }
  assertHex32(statement.providerBindingCommitment, 'providerBindingCommitment')
  parts.push(lenPrefixed('providerBindingCommitment'))
  parts.push(Buffer.from(statement.providerBindingCommitment, 'hex'))
  return Buffer.concat(parts)
}

export function commitStatement(statement: CycleStatement, blinding: Buffer): string {
  if (blinding.length !== 32) {
    throw new Error('blinding must be 32 bytes')
  }
  return sha256Hex(
    Buffer.concat([
      Buffer.from(DOMAIN_LEAF, 'utf8'),
      Buffer.from([0]),
      encodeStatementCanonical(statement),
      blinding,
    ])
  )
}

export function hashNode(leftHex: string, rightHex: string): string {
  assertHex32(leftHex, 'left')
  assertHex32(rightHex, 'right')
  return sha256Hex(
    Buffer.concat([
      Buffer.from(DOMAIN_NODE, 'utf8'),
      Buffer.from([0]),
      Buffer.from(leftHex, 'hex'),
      Buffer.from(rightHex, 'hex'),
    ])
  )
}

export function emptyLeaf(index: number): string {
  return sha256Hex(
    Buffer.concat([Buffer.from(DOMAIN_EMPTY, 'utf8'), Buffer.from([0]), u32be(index)])
  )
}

function nextPowerOfTwo(n: number): number {
  let p = 1
  while (p < n) p *= 2
  return p
}

export function buildMerkleTree(leafHashes: string[]): MerkleTree {
  if (leafHashes.length === 0) {
    throw new Error('cannot commit an empty cycle')
  }
  for (const leaf of leafHashes) assertHex32(leaf, 'leaf')
  const paddedCount = nextPowerOfTwo(leafHashes.length)
  const leaves = leafHashes.slice()
  for (let i = leafHashes.length; i < paddedCount; i += 1) {
    leaves.push(emptyLeaf(i))
  }
  const layers: string[][] = [leaves]
  let current = leaves
  while (current.length > 1) {
    const next: string[] = []
    for (let i = 0; i < current.length; i += 2) {
      next.push(hashNode(current[i]!, current[i + 1]!))
    }
    layers.push(next)
    current = next
  }
  const innerRoot = current[0]!
  const root = sha256Hex(
    Buffer.concat([
      Buffer.from(DOMAIN_ROOT, 'utf8'),
      Buffer.from([0]),
      u32be(CYCLE_COMMITMENT_VERSION),
      Buffer.from(innerRoot, 'hex'),
    ])
  )
  return {
    leaves,
    layers,
    root,
    leafCount: leafHashes.length,
    paddedCount,
  }
}

export function merklePath(tree: MerkleTree, leafIndex: number): MerkleSibling[] {
  if (leafIndex < 0 || leafIndex >= tree.leafCount) {
    throw new Error('leafIndex out of range')
  }
  const path: MerkleSibling[] = []
  let index = leafIndex
  for (let layer = 0; layer < tree.layers.length - 1; layer += 1) {
    const nodes = tree.layers[layer]!
    const siblingIndex = index ^ 1
    path.push({
      side: index % 2 === 0 ? 'right' : 'left',
      hash: nodes[siblingIndex]!,
    })
    index = Math.floor(index / 2)
  }
  return path
}

export function rootFromPath(leafHash: string, path: MerkleSibling[]): string {
  assertHex32(leafHash, 'leaf')
  let hash = leafHash
  for (const step of path) {
    assertHex32(step.hash, 'sibling')
    hash = step.side === 'left' ? hashNode(step.hash, hash) : hashNode(hash, step.hash)
  }
  return sha256Hex(
    Buffer.concat([
      Buffer.from(DOMAIN_ROOT, 'utf8'),
      Buffer.from([0]),
      u32be(CYCLE_COMMITMENT_VERSION),
      Buffer.from(hash, 'hex'),
    ])
  )
}

export function encodeCycleMemo(memo: CycleMemo): string {
  assertCycleDay(memo.cycleDay)
  assertHex32(memo.merkleRoot, 'merkleRoot')
  if (memo.previousRoot) assertHex32(memo.previousRoot, 'previousRoot')
  if (!Number.isInteger(memo.revision) || memo.revision < 1) {
    throw new Error('revision must be a positive integer')
  }
  const network = String(memo.network || '').trim()
  if (!/^[a-z0-9-]+$/.test(network)) {
    throw new Error('network must be a lowercase token')
  }
  return [
    CYCLE_MEMO_PREFIX,
    network,
    memo.cycleDay,
    String(memo.revision),
    memo.merkleRoot,
    memo.previousRoot || '-',
  ].join('|')
}

export function parseCycleMemo(text: string): CycleMemo | null {
  const raw = String(text || '').trim()
  const parts = raw.split('|')
  if (parts.length !== 6) return null
  if (parts[0] !== CYCLE_MEMO_PREFIX) return null
  const revision = Number(parts[3])
  const previousRoot = parts[5] === '-' ? null : parts[5]!
  try {
    const memo: CycleMemo = {
      version: CYCLE_COMMITMENT_VERSION,
      network: parts[1]!,
      cycleDay: parts[2]!,
      revision,
      merkleRoot: parts[4]!,
      previousRoot,
    }
    encodeCycleMemo(memo)
    return memo
  } catch {
    return null
  }
}

export function statementPublicView(statement: CycleStatement): CycleStatement {
  return { ...statement }
}
