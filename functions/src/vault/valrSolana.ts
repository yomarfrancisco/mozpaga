/** Read a confirmed Solana USDC transfer. Does not use VALR credentials. */
import { USDC_MINT } from './valrTypes'
import type { SolanaUsdcTransfer } from './valrMatch'

type TokenBalance = {
  mint?: string
  owner?: string
  uiTokenAmount?: { uiAmount?: number | null; uiAmountString?: string | null }
}

function amountOf(row: TokenBalance | undefined): number {
  if (!row) return 0
  const raw = row.uiTokenAmount?.uiAmountString ?? row.uiTokenAmount?.uiAmount
  return Number(raw || 0)
}

export async function readSolanaUsdcTransfer(
  signature: string,
  rpcUrl = 'https://api.mainnet-beta.solana.com'
): Promise<SolanaUsdcTransfer | null> {
  const res = await fetch(rpcUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'getTransaction',
      params: [signature, { encoding: 'jsonParsed', maxSupportedTransactionVersion: 0, commitment: 'finalized' }],
    }),
  })
  if (!res.ok) throw new Error(`Solana RPC HTTP ${res.status}`)
  const json = (await res.json()) as {
    result?: {
      meta?: {
        err: unknown
        preTokenBalances?: TokenBalance[]
        postTokenBalances?: TokenBalance[]
      }
    } | null
  }
  const tx = json.result
  if (!tx?.meta || tx.meta.err) return null
  const pre = (tx.meta.preTokenBalances || []).filter((row) => row.mint === USDC_MINT)
  const post = (tx.meta.postTokenBalances || []).filter((row) => row.mint === USDC_MINT)
  const owners = new Set([...pre, ...post].map((row) => String(row.owner || '')).filter(Boolean))
  let sourceOwner = ''
  let destinationOwner = ''
  let amountUsdc = 0
  for (const owner of owners) {
    const before = pre.filter((row) => row.owner === owner).reduce((sum, row) => sum + amountOf(row), 0)
    const after = post.filter((row) => row.owner === owner).reduce((sum, row) => sum + amountOf(row), 0)
    const delta = after - before
    if (delta < -0.0000005) {
      sourceOwner = owner
      amountUsdc = Math.max(amountUsdc, -delta)
    }
    if (delta > 0.0000005) destinationOwner = owner
  }
  if (!sourceOwner || !destinationOwner || !(amountUsdc > 0)) return null
  return {
    signature,
    sourceOwner,
    destinationOwner,
    amountUsdc,
    confirmed: true,
  }
}

