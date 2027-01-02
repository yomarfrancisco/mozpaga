/**
 * Minimal Solana Memo publisher and reader.
 * JSON-RPC + Node Ed25519 + bs58. No @solana/web3.js, matching solanaUsdcSupply.
 *
 * The publishing key is a fee-payer only. It must never be the USDC treasury
 * key and has no token-account authority in this module.
 */
import * as crypto from 'crypto'
import bs58 from 'bs58'
import { parseCycleMemo, type CycleMemo } from './cycleCommitment'

export const MEMO_PROGRAM_ID = 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr'

export const SOLANA_GENESIS = {
  'mainnet-beta': '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d',
  devnet: 'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG',
  testnet: '4uhcVJyU9pJkvQyS88uRDiswHXSCkY3zQawwpjk2NsNY',
} as const

export type SolanaNetwork = keyof typeof SOLANA_GENESIS

export type PublisherKeypair = {
  publicKey: string
  secretKey: Buffer
}

export type SolanaRpc = <T>(method: string, params: unknown[]) => Promise<T>

export function defaultRpcUrl(network: SolanaNetwork): string {
  if (network === 'devnet') return 'https://api.devnet.solana.com'
  if (network === 'testnet') return 'https://api.testnet.solana.com'
  return 'https://api.mainnet-beta.solana.com'
}

export function explorerTxUrl(signature: string, network: SolanaNetwork): string {
  const cluster = network === 'mainnet-beta' ? '' : `?cluster=${network}`
  return `https://explorer.solana.com/tx/${signature}${cluster}`
}

export async function solanaRpcCall<T>(
  rpcUrl: string,
  method: string,
  params: unknown[]
): Promise<T> {
  const res = await fetch(rpcUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  })
  if (!res.ok) throw new Error(`Solana RPC HTTP ${res.status}`)
  const json = (await res.json()) as { result?: T; error?: { message?: string } }
  if (json.error) throw new Error(json.error.message || 'Solana RPC error')
  return json.result as T
}

export function publisherFromSecret(secret: Buffer | string): PublisherKeypair {
  const raw =
    typeof secret === 'string'
      ? secret.trim().startsWith('[')
        ? Buffer.from(JSON.parse(secret) as number[])
        : Buffer.from(bs58.decode(secret.trim()))
      : secret
  if (raw.length === 64) {
    return { publicKey: bs58.encode(raw.subarray(32)), secretKey: raw }
  }
  if (raw.length !== 32) {
    throw new Error('publisher secret must be a 32-byte seed or 64-byte keypair')
  }
  const pkcs8 = Buffer.concat([
    Buffer.from('302e020100300506032b657004220420', 'hex'),
    raw,
  ])
  const privateKey = crypto.createPrivateKey({ key: pkcs8, format: 'der', type: 'pkcs8' })
  const publicKey = crypto.createPublicKey(privateKey)
  const spki = publicKey.export({ format: 'der', type: 'spki' }) as Buffer
  const pub = spki.subarray(spki.length - 32)
  return { publicKey: bs58.encode(pub), secretKey: Buffer.concat([raw, pub]) }
}

export function generatePublisherKeypair(): PublisherKeypair {
  return publisherFromSecret(crypto.randomBytes(32))
}

function encodeCompactU16(n: number): Buffer {
  const out: number[] = []
  let rem = n
  for (;;) {
    let elem = rem & 0x7f
    rem >>= 7
    if (rem === 0) {
      out.push(elem)
      break
    }
    out.push(elem | 0x80)
  }
  return Buffer.from(out)
}

function decodeCompactU16(buf: Buffer, offset: number): { value: number; size: number } {
  let value = 0
  let size = 0
  for (;;) {
    if (offset + size >= buf.length) throw new Error('compact-u16 overflow')
    const elem = buf[offset + size]!
    value |= (elem & 0x7f) << (size * 7)
    size += 1
    if ((elem & 0x80) === 0) break
    if (size > 3) throw new Error('compact-u16 too long')
  }
  return { value, size }
}

function signMessage(secretKey: Buffer, message: Buffer): Buffer {
  const seed = secretKey.subarray(0, 32)
  const pkcs8 = Buffer.concat([
    Buffer.from('302e020100300506032b657004220420', 'hex'),
    seed,
  ])
  const privateKey = crypto.createPrivateKey({ key: pkcs8, format: 'der', type: 'pkcs8' })
  return crypto.sign(null, message, privateKey)
}

export function buildMemoTransaction(params: {
  publisher: PublisherKeypair
  recentBlockhash: string
  memo: string
  lookupAddress?: string | null
}): { raw: Buffer; signature: string } {
  const publisher = Buffer.from(bs58.decode(params.publisher.publicKey))
  const memoProgram = Buffer.from(bs58.decode(MEMO_PROGRAM_ID))
  const blockhash = Buffer.from(bs58.decode(params.recentBlockhash))
  const lookup = params.lookupAddress ? Buffer.from(bs58.decode(params.lookupAddress)) : null
  if (publisher.length !== 32 || memoProgram.length !== 32 || blockhash.length !== 32) {
    throw new Error('invalid Solana public key or blockhash')
  }
  if (lookup && lookup.length !== 32) {
    throw new Error('invalid cycle lookup address')
  }
  const memoBytes = Buffer.from(params.memo, 'utf8')
  if (memoBytes.length === 0 || memoBytes.length > 566) {
    throw new Error('memo length out of range')
  }

  const header = Buffer.from([
    1, // numRequiredSignatures
    0, // numReadonlySignedAccounts
    lookup ? 2 : 1, // memo program, plus optional cycle lookup account
  ])
  const accountKeys = lookup
    ? Buffer.concat([publisher, lookup, memoProgram])
    : Buffer.concat([publisher, memoProgram])
  const ixAccounts = Buffer.from([0]) // publisher signer
  const instruction = Buffer.concat([
    Buffer.from([lookup ? 2 : 1]), // programIdIndex
    encodeCompactU16(1),
    ixAccounts,
    encodeCompactU16(memoBytes.length),
    memoBytes,
  ])
  const message = Buffer.concat([
    header,
    encodeCompactU16(lookup ? 3 : 2),
    accountKeys,
    blockhash,
    encodeCompactU16(1),
    instruction,
  ])
  const signature = signMessage(params.publisher.secretKey, message)
  const raw = Buffer.concat([encodeCompactU16(1), signature, message])
  return { raw, signature: bs58.encode(signature) }
}

export async function sendMemoTransaction(params: {
  rpc: SolanaRpc
  publisher: PublisherKeypair
  memo: string
  lookupAddress?: string | null
}): Promise<{ signature: string }> {
  const latest = await params.rpc<{ value: { blockhash: string } }>('getLatestBlockhash', [
    { commitment: 'confirmed' },
  ])
  const built = buildMemoTransaction({
    publisher: params.publisher,
    recentBlockhash: latest.value.blockhash,
    memo: params.memo,
    lookupAddress: params.lookupAddress,
  })
  const signature = await params.rpc<string>('sendTransaction', [
    built.raw.toString('base64'),
    { encoding: 'base64', skipPreflight: false, preflightCommitment: 'confirmed' },
  ])
  return { signature }
}

export async function waitForFinalized(params: {
  rpc: SolanaRpc
  signature: string
  timeoutMs?: number
}): Promise<void> {
  const timeoutMs = params.timeoutMs ?? 90_000
  const started = Date.now()
  while (Date.now() - started < timeoutMs) {
    const status = await params.rpc<{
      value: Array<{ confirmationStatus?: string; err?: unknown } | null>
    }>('getSignatureStatuses', [[params.signature], { searchTransactionHistory: true }])
    const row = status.value[0]
    if (row?.err) throw new Error('Solana transaction failed')
    if (row?.confirmationStatus === 'finalized') return
    await new Promise((r) => setTimeout(r, 1500))
  }
  throw new Error('timed out waiting for finalized Solana transaction')
}

export type FetchedMemoTx = {
  signature: string
  slot: number
  err: unknown
  confirmationStatus: string | null
  feePayer: string
  accountKeys: string[]
  memos: string[]
  parsedMemo: CycleMemo | null
}

export async function fetchMemoTransaction(params: {
  rpc: SolanaRpc
  signature: string
}): Promise<FetchedMemoTx | null> {
  const tx = await params.rpc<{
    slot: number
    meta: { err: unknown; logMessages?: string[] | null } | null
    transaction: {
      message: {
        accountKeys: Array<string | { pubkey: string }>
        instructions: Array<{
          programId?: string
          program?: string
          parsed?: unknown
          data?: string
          accounts?: string[]
        }>
      }
    }
  } | null>('getTransaction', [
    params.signature,
    { encoding: 'jsonParsed', commitment: 'finalized', maxSupportedTransactionVersion: 0 },
  ])
  if (!tx) return null
  const keys = tx.transaction.message.accountKeys.map((k) =>
    typeof k === 'string' ? k : k.pubkey
  )
  const memos: string[] = []
  for (const ix of tx.transaction.message.instructions) {
    const programId = ix.programId || ''
    if (programId !== MEMO_PROGRAM_ID && ix.program !== 'spl-memo') continue
    if (typeof ix.parsed === 'string') memos.push(ix.parsed)
    else if (ix.parsed && typeof ix.parsed === 'object' && 'memo' in (ix.parsed as object)) {
      memos.push(String((ix.parsed as { memo: unknown }).memo))
    } else if (typeof ix.data === 'string') {
      try {
        memos.push(Buffer.from(bs58.decode(ix.data)).toString('utf8'))
      } catch {
        memos.push(ix.data)
      }
    }
  }
  if (memos.length === 0 && tx.meta?.logMessages) {
    for (const line of tx.meta.logMessages) {
      const match = line.match(/Memo \(len \d+\): "(.+)"$/)
      if (match?.[1]) memos.push(match[1])
    }
  }
  const statuses = await params.rpc<{
    value: Array<{ confirmationStatus?: string } | null>
  }>('getSignatureStatuses', [[params.signature], { searchTransactionHistory: true }])
  const parsedMemo = memos.map(parseCycleMemo).find((m) => m != null) || null
  return {
    signature: params.signature,
    slot: tx.slot,
    err: tx.meta?.err ?? null,
    confirmationStatus: statuses.value[0]?.confirmationStatus || null,
    feePayer: keys[0] || '',
    accountKeys: keys,
    memos,
    parsedMemo,
  }
}

export async function requestDevnetAirdrop(rpc: SolanaRpc, pubkey: string): Promise<string> {
  return rpc<string>('requestAirdrop', [pubkey, 1_000_000_000])
}
