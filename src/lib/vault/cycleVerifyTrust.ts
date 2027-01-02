/** Trust rules for the public cycle-statement checker. */

export const PAGA_PUBLISHED_PUBLISHER = '4H9Jd6Qe3SnELV1pu5r1piqS552tZLA5g98e4JkonwWN'

const NETWORKS = new Set(['devnet', 'testnet', 'mainnet-beta'])
const BASE58 = /^[1-9A-HJ-NP-Za-km-z]+$/

/**
 * The publishing key used for a check.
 * A blank box uses PAGA's published key. A key the user typed is accepted.
 * The key inside a pasted proof is never used.
 */
export function resolveExpectedPublisher(
  entered: string | null | undefined,
  published: string | null | undefined = PAGA_PUBLISHED_PUBLISHER,
): string | null {
  const chosen = String(entered || '').trim()
  if (chosen) return chosen
  const fallback = String(published || '').trim()
  return fallback || null
}

/** Build the explorer link from the signature and network that were checked. */
export function explorerUrlForCheckedTx(
  signature: unknown,
  network: string,
): string | null {
  const sig = String(signature || '').trim()
  if (!sig || sig.length < 64 || sig.length > 128 || !BASE58.test(sig)) return null
  if (!NETWORKS.has(network)) return null
  const cluster = network === 'mainnet-beta' ? '' : `?cluster=${network}`
  return `https://explorer.solana.com/tx/${sig}${cluster}`
}
