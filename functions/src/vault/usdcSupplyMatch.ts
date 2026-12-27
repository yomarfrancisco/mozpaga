/**
 * Pure Solana Pay USDC recognition. Production watches the chain; the replay
 * feeds the same matcher a made-up parsed transaction.
 */

export const VAULT_USDC_TREASURY = '2pVRNVuUekuTgpY7nCj7aUD1mZ7LApBNspxVCiuTYHyh'
export const VAULT_USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
/** Observed treasury USDC ATA (owner = TREASURY). */
export const VAULT_TREASURY_USDC_ATA = '3BWBdkrcQ2o51927WAniP1hSjhcaECF9px3EZcABPA74'

export type TokenBalance = {
  mint: string
  owner?: string
  accountIndex: number
  uiTokenAmount?: { uiAmountString?: string | null; uiAmount?: number | null }
}

export type ParsedIx = {
  program?: string
  programId?: string
  parsed?: {
    type?: string
    info?: {
      source?: string
      destination?: string
      authority?: string
      multisigAuthority?: string
      mint?: string
      amount?: string
      tokenAmount?: { uiAmount?: number | null; uiAmountString?: string | null; amount?: string }
    }
  }
}

export type ParsedUsdcTx = {
  meta: {
    err: unknown
    preTokenBalances?: TokenBalance[] | null
    postTokenBalances?: TokenBalance[] | null
    innerInstructions?: Array<{ instructions?: ParsedIx[] }> | null
  } | null
  transaction: {
    message: {
      accountKeys: Array<string | { pubkey: string; signer?: boolean }>
      instructions?: ParsedIx[]
    }
  }
}

function accountKeyString(k: string | { pubkey: string }): string {
  return typeof k === 'string' ? k : String(k.pubkey || '')
}

export function usdcReceivedByTreasury(tx: ParsedUsdcTx): number {
  const meta = tx.meta
  if (!meta) return 0
  const pre = meta.preTokenBalances || []
  const post = meta.postTokenBalances || []
  const treasury = VAULT_USDC_TREASURY

  let preAmt = 0
  let postAmt = 0
  for (const b of pre) {
    if (b.mint === VAULT_USDC_MINT && b.owner === treasury) {
      preAmt = Number(b.uiTokenAmount?.uiAmountString ?? b.uiTokenAmount?.uiAmount ?? 0)
    }
  }
  for (const b of post) {
    if (b.mint === VAULT_USDC_MINT && b.owner === treasury) {
      postAmt = Number(b.uiTokenAmount?.uiAmountString ?? b.uiTokenAmount?.uiAmount ?? 0)
    }
  }
  if (!(postAmt > preAmt)) {
    const keys = tx.transaction.message.accountKeys.map(accountKeyString)
    for (const b of pre) {
      if (b.mint !== VAULT_USDC_MINT) continue
      if (keys[b.accountIndex] === treasury) {
        preAmt = Number(b.uiTokenAmount?.uiAmountString ?? b.uiTokenAmount?.uiAmount ?? 0)
      }
    }
    for (const b of post) {
      if (b.mint !== VAULT_USDC_MINT) continue
      if (keys[b.accountIndex] === treasury) {
        postAmt = Number(b.uiTokenAmount?.uiAmountString ?? b.uiTokenAmount?.uiAmount ?? 0)
      }
    }
  }
  const delta = postAmt - preAmt
  return delta > 0 ? Math.round(delta * 1e6) / 1e6 : 0
}

function allParsedInstructions(tx: ParsedUsdcTx): ParsedIx[] {
  const top = tx.transaction.message.instructions || []
  const inner = tx.meta?.innerInstructions?.flatMap((group) => group.instructions || []) || []
  return [...top, ...inner]
}

/** USDC amount from transfer / transferChecked that touches the treasury ATA. */
export function usdcInstructionAmountToTreasury(tx: ParsedUsdcTx): number {
  let best = 0
  for (const ix of allParsedInstructions(tx)) {
    const parsed = ix.parsed
    if (!parsed || typeof parsed !== 'object') continue
    const type = String(parsed.type || '')
    if (!/transfer/i.test(type)) continue
    const info = parsed.info || {}
    const mint = info.mint || ''
    if (mint && mint !== VAULT_USDC_MINT) continue
    const dest = String(info.destination || '')
    const src = String(info.source || '')
    if (dest !== VAULT_TREASURY_USDC_ATA && src !== VAULT_TREASURY_USDC_ATA) continue
    let amt = 0
    if (info.tokenAmount) {
      amt = Number(info.tokenAmount.uiAmountString ?? info.tokenAmount.uiAmount ?? 0)
    } else if (info.amount != null) {
      amt = Number(info.amount) / 1e6
    }
    if (amt > best) best = amt
  }
  return best > 0 ? Math.round(best * 1e6) / 1e6 : 0
}

function signerPubkeys(tx: ParsedUsdcTx): string[] {
  return tx.transaction.message.accountKeys
    .map((k, i) => {
      if (typeof k === 'string') return i === 0 ? k : ''
      return k.signer ? k.pubkey : ''
    })
    .filter(Boolean)
}

export function txHasReference(tx: ParsedUsdcTx, reference: string): boolean {
  if (!reference) return false
  return tx.transaction.message.accountKeys.map(accountKeyString).some((k) => k === reference)
}

/**
 * Recognise an inbound USDC credit from a parsed transaction.
 * Same rules as the live Solana Pay watcher, without RPC or Firestore.
 */
export function recogniseInboundUsdc(
  tx: ParsedUsdcTx | null | undefined,
  opts?: { allowSelfFund?: boolean; reference?: string }
): { amountUsdc: number; sender: string; hasReference: boolean } | null {
  if (!tx || tx.meta?.err) return null
  const hasReference = Boolean(opts?.reference) && txHasReference(tx, String(opts?.reference))
  const delta = usdcReceivedByTreasury(tx)
  const instructed = usdcInstructionAmountToTreasury(tx)
  const amountUsdc = Math.max(delta, instructed)
  if (!(amountUsdc > 0.0000005)) return null

  const signers = signerPubkeys(tx)
  const external = signers.find((k) => k && k !== VAULT_USDC_TREASURY)
  const allowSelf = Boolean(opts?.allowSelfFund) || hasReference
  if (!external && !allowSelf) return null

  const sender = external || signers[0] || VAULT_USDC_TREASURY
  return { amountUsdc, sender, hasReference }
}
