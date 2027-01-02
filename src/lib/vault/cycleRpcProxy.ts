/** Same-origin Solana read proxy for the public statement checker. */

export const CYCLE_RPC_METHODS = new Set([
  'getGenesisHash',
  'getTransaction',
  'getSignatureStatuses',
  'getSignaturesForAddress',
])

const UPSTREAMS = [
  process.env.SOLANA_RPC_URL,
  'https://solana-rpc.publicnode.com',
].filter((value): value is string => Boolean(value && value.trim()))

export function cycleRpcHostAllowed(hostHeader: string | null | undefined): boolean {
  const host = String(hostHeader || '')
    .split(':')[0]
    .trim()
    .toLowerCase()
  if (!host) return false
  if (host === 'mozpaga.xyz' || host === 'www.mozpaga.xyz' || host === 'docs.mozpaga.xyz') return true
  if (host === 'localhost' || host === '127.0.0.1') return true
  return host.endsWith('.vercel.app') && host.startsWith('gob-cash')
}

export function cycleRpcOriginAllowed(
  originHeader: string | null | undefined,
  hostHeader: string | null | undefined,
): boolean {
  if (!originHeader) return true
  try {
    const originHost = new URL(originHeader).host
    if (originHost === hostHeader) return true
    return cycleRpcHostAllowed(originHost)
  } catch {
    return false
  }
}

export function cycleRpcRequestAllowed(body: unknown): body is {
  jsonrpc?: string
  id?: unknown
  method: string
  params?: unknown
} {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return false
  const method = (body as { method?: unknown }).method
  return typeof method === 'string' && CYCLE_RPC_METHODS.has(method)
}

export async function forwardCycleRpc(body: unknown): Promise<unknown> {
  let lastError = 'Solana RPC unavailable'
  for (const upstream of UPSTREAMS) {
    try {
      const res = await fetch(upstream, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
        cache: 'no-store',
      })
      if (!res.ok) {
        lastError = `Solana RPC HTTP ${res.status}`
        continue
      }
      return await res.json()
    } catch (err) {
      lastError = err instanceof Error ? err.message : 'Solana RPC unavailable'
    }
  }
  throw new Error(lastError)
}
