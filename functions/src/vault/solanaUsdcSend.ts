/**
 * Send USDC from the PAGA treasury. The treasury secret stays in Firebase.
 * This module never logs the secret, the signed transaction, or request headers.
 */
import * as crypto from 'crypto'
import bs58 from 'bs58'
import { ed25519 } from '@noble/curves/ed25519'
import { USDC_MINT } from './valrTypes'
import { VAULT_USDC_TREASURY, VAULT_TREASURY_USDC_ATA } from './usdcSupplyMatch'
import { publisherFromSecret, solanaRpcCall, waitForFinalized, type PublisherKeypair, type SolanaRpc } from './solanaMemo'

const TOKEN_PROGRAM = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA'
const ASSOCIATED_TOKEN_PROGRAM = 'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL'
const SYSTEM_PROGRAM = '11111111111111111111111111111111'

function encodeCompactU16(value: number): Buffer {
  const out: number[] = []
  let rest = value
  for (;;) {
    const elem = rest & 0x7f
    rest >>= 7
    if (rest === 0) {
      out.push(elem)
      break
    }
    out.push(elem | 0x80)
  }
  return Buffer.from(out)
}

function signMessage(secretKey: Buffer, message: Buffer): Buffer {
  const seed = secretKey.subarray(0, 32)
  const pkcs8 = Buffer.concat([Buffer.from('302e020100300506032b657004220420', 'hex'), seed])
  const privateKey = crypto.createPrivateKey({ key: pkcs8, format: 'der', type: 'pkcs8' })
  return crypto.sign(null, message, privateKey)
}

function isOnCurve(bytes: Buffer): boolean {
  try {
    ed25519.ExtendedPoint.fromHex(bytes)
    return true
  } catch {
    return false
  }
}

export function associatedUsdcAddress(owner: string): string {
  const seeds = [
    Buffer.from(bs58.decode(owner)),
    Buffer.from(bs58.decode(TOKEN_PROGRAM)),
    Buffer.from(bs58.decode(USDC_MINT)),
  ]
  const program = Buffer.from(bs58.decode(ASSOCIATED_TOKEN_PROGRAM))
  for (let bump = 255; bump >= 0; bump -= 1) {
    const hash = crypto
      .createHash('sha256')
      .update(Buffer.concat([...seeds, Buffer.from([bump]), program, Buffer.from('ProgramDerivedAddress')]))
      .digest()
    if (!isOnCurve(hash)) return bs58.encode(hash)
  }
  throw new Error('could not derive USDC token account')
}

type AccountMeta = { key: Buffer; signer: boolean; writable: boolean }

function compileMessage(params: {
  feePayer: Buffer
  recentBlockhash: Buffer
  instructions: Array<{ programId: Buffer; accounts: AccountMeta[]; data: Buffer }>
}): Buffer {
  const metas = new Map<string, AccountMeta>()
  const order: string[] = []
  const add = (meta: AccountMeta) => {
    const id = meta.key.toString('hex')
    const existing = metas.get(id)
    if (!existing) {
      metas.set(id, { ...meta })
      order.push(id)
      return
    }
    existing.signer = existing.signer || meta.signer
    existing.writable = existing.writable || meta.writable
  }
  add({ key: params.feePayer, signer: true, writable: true })
  for (const ix of params.instructions) {
    for (const account of ix.accounts) add(account)
    add({ key: ix.programId, signer: false, writable: false })
  }
  const keys = order.map((id) => metas.get(id)!)
  keys.sort((a, b) => {
    const rank = (m: AccountMeta) => (m.signer ? 0 : 2) + (m.writable ? 0 : 1)
    return rank(a) - rank(b)
  })
  const indexOf = (key: Buffer) => keys.findIndex((row) => row.key.equals(key))
  const signedWritable = keys.filter((k) => k.signer && k.writable).length
  const signedReadonly = keys.filter((k) => k.signer && !k.writable).length
  const unsignedReadonly = keys.filter((k) => !k.signer && !k.writable).length
  const header = Buffer.from([signedWritable + signedReadonly, signedReadonly, unsignedReadonly])
  const accountKeys = Buffer.concat(keys.map((k) => k.key))
  const compiled = params.instructions.map((ix) =>
    Buffer.concat([
      Buffer.from([indexOf(ix.programId)]),
      encodeCompactU16(ix.accounts.length),
      Buffer.from(ix.accounts.map((account) => indexOf(account.key))),
      encodeCompactU16(ix.data.length),
      ix.data,
    ])
  )
  return Buffer.concat([
    header,
    encodeCompactU16(keys.length),
    accountKeys,
    params.recentBlockhash,
    encodeCompactU16(compiled.length),
    ...compiled,
  ])
}

export function buildUsdcTransferTransaction(params: {
  payer: PublisherKeypair
  destinationOwner: string
  amountUsdc: number
  recentBlockhash: string
  destinationAtaExists: boolean
}): { raw: Buffer; signature: string; destinationAta: string } {
  const payer = Buffer.from(bs58.decode(params.payer.publicKey))
  const treasury = Buffer.from(bs58.decode(VAULT_USDC_TREASURY))
  if (!payer.equals(treasury)) throw new Error('treasury signer does not match the PAGA treasury')
  const amount = Math.round(params.amountUsdc * 1e6)
  if (!(amount > 0)) throw new Error('USDC amount must be positive')
  const sourceAta = Buffer.from(bs58.decode(VAULT_TREASURY_USDC_ATA))
  const destAtaStr = associatedUsdcAddress(params.destinationOwner)
  const destAta = Buffer.from(bs58.decode(destAtaStr))
  const mint = Buffer.from(bs58.decode(USDC_MINT))
  const destOwner = Buffer.from(bs58.decode(params.destinationOwner))
  const instructions = []
  if (!params.destinationAtaExists) {
    instructions.push({
      programId: Buffer.from(bs58.decode(ASSOCIATED_TOKEN_PROGRAM)),
      accounts: [
        { key: payer, signer: true, writable: true },
        { key: destAta, signer: false, writable: true },
        { key: destOwner, signer: false, writable: false },
        { key: mint, signer: false, writable: false },
        { key: Buffer.from(bs58.decode(SYSTEM_PROGRAM)), signer: false, writable: false },
        { key: Buffer.from(bs58.decode(TOKEN_PROGRAM)), signer: false, writable: false },
      ],
      data: Buffer.alloc(0),
    })
  }
  const data = Buffer.alloc(10)
  data[0] = 12
  data.writeBigUInt64LE(BigInt(amount), 1)
  data[9] = 6
  instructions.push({
    programId: Buffer.from(bs58.decode(TOKEN_PROGRAM)),
    accounts: [
      { key: sourceAta, signer: false, writable: true },
      { key: mint, signer: false, writable: false },
      { key: destAta, signer: false, writable: true },
      { key: payer, signer: true, writable: false },
    ],
    data,
  })
  const message = compileMessage({
    feePayer: payer,
    recentBlockhash: Buffer.from(bs58.decode(params.recentBlockhash)),
    instructions,
  })
  const signature = signMessage(params.payer.secretKey, message)
  return {
    raw: Buffer.concat([encodeCompactU16(1), signature, message]),
    signature: bs58.encode(signature),
    destinationAta: destAtaStr,
  }
}

export async function sendTreasuryUsdc(params: {
  secret: string
  destinationOwner: string
  amountUsdc: number
  rpcUrl?: string
}): Promise<{ signature: string }> {
  const payer = publisherFromSecret(params.secret)
  if (payer.publicKey !== VAULT_USDC_TREASURY) {
    throw new Error('treasury signer does not match the PAGA treasury')
  }
  const rpcUrl = params.rpcUrl || 'https://api.mainnet-beta.solana.com'
  const rpc: SolanaRpc = (method, rpcParams) => solanaRpcCall(rpcUrl, method, rpcParams)
  const destAta = associatedUsdcAddress(params.destinationOwner)
  const destInfo = await rpc<{ value: unknown | null }>('getAccountInfo', [destAta, { encoding: 'base64' }])
  const latest = await rpc<{ value: { blockhash: string } }>('getLatestBlockhash', [{ commitment: 'confirmed' }])
  const built = buildUsdcTransferTransaction({
    payer,
    destinationOwner: params.destinationOwner,
    amountUsdc: params.amountUsdc,
    recentBlockhash: latest.value.blockhash,
    destinationAtaExists: destInfo.value != null,
  })
  const signature = await rpc<string>('sendTransaction', [
    built.raw.toString('base64'),
    { encoding: 'base64', skipPreflight: false, preflightCommitment: 'confirmed' },
  ])
  await waitForFinalized({ rpc, signature })
  return { signature }
}
