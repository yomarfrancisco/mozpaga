/**
 * Live VALR HTTP client. View and Trade only.
 * Never logs the API key, the secret, signatures, or request headers.
 */
import {
  valrAuthHeaders,
} from './valrSign'
import {
  VALR_PAIR,
  type ValrBalance,
  type ValrCryptoDeposit,
  type ValrCryptoWithdrawal,
  type ValrDepositAddress,
  type ValrExchange,
  type ValrFeeRates,
  type ValrKeyInfo,
  type ValrLedgerTx,
  type ValrOrderBook,
  type ValrOrderSummary,
  type ValrPlaceLimit,
} from './valrTypes'

const VALR_HOST = 'https://api.valr.com'

export type ValrCredentials = {
  apiKey: string
  apiSecret: string
}

function requireCreds(creds: ValrCredentials): ValrCredentials {
  const apiKey = String(creds.apiKey || '').trim()
  const apiSecret = String(creds.apiSecret || '').trim()
  if (!apiKey || !apiSecret) {
    throw new Error('VALR credentials are not configured')
  }
  return { apiKey, apiSecret }
}

async function publicGet<T>(path: string): Promise<T> {
  const res = await fetch(`${VALR_HOST}${path}`, {
    method: 'GET',
    headers: { 'Content-Type': 'application/json' },
  })
  if (!res.ok) {
    throw new Error(`VALR public request failed (${res.status})`)
  }
  return (await res.json()) as T
}

async function signed<T>(
  creds: ValrCredentials,
  method: string,
  path: string,
  body?: unknown
): Promise<T> {
  const { apiKey, apiSecret } = requireCreds(creds)
  const payload = body == null ? '' : JSON.stringify(body)
  const timestampMs = Date.now()
  const res = await fetch(`${VALR_HOST}${path}`, {
    method,
    headers: valrAuthHeaders({
      apiKey,
      apiSecret,
      timestampMs,
      method,
      path,
      body: payload,
    }),
    body: payload || undefined,
  })
  if (!res.ok) {
    let code: number | undefined
    try {
      const parsed = JSON.parse(await res.text()) as { code?: number }
      code = typeof parsed?.code === 'number' ? parsed.code : undefined
    } catch {
      code = undefined
    }
    throw Object.assign(new Error(`VALR request failed (${res.status})`), {
      status: res.status,
      code,
    })
  }
  if (res.status === 204) return undefined as T
  const text = await res.text()
  return (text ? JSON.parse(text) : undefined) as T
}

function asArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : []
}

export function createLiveValrExchange(creds: ValrCredentials): ValrExchange {
  return {
    getBalances: () => signed<ValrBalance[]>(creds, 'GET', '/v1/account/balances?excludeZeroBalances=true'),
    getKeyInfo: () => signed<ValrKeyInfo>(creds, 'GET', '/v1/account/api-keys/current'),
    getOrderBook: () => publicGet<ValrOrderBook>(`/v1/public/${VALR_PAIR}/orderbook`),
    getTradeFees: () => signed<ValrFeeRates[]>(creds, 'GET', '/v1/account/fees/trade'),
    getUsdcDepositAddress: () =>
      signed<ValrDepositAddress>(creds, 'GET', '/v1/wallet/crypto/USDC/deposit/address?networkType=Solana'),
    listUsdcDeposits: async () =>
      asArray<ValrCryptoDeposit>(
        await signed(creds, 'GET', '/v1/wallet/crypto/deposit/history?currency=USDC&limit=100')
      ),
    listUsdcWithdrawals: async () =>
      asArray<ValrCryptoWithdrawal>(
        await signed(creds, 'GET', '/v1/wallet/crypto/withdraw/history?currency=USDC&limit=100')
      ),
    listZarTransfers: async () =>
      asArray<ValrLedgerTx>(
        await signed(
          creds,
          'GET',
          '/v1/account/transactionhistory?currency=ZAR&transactionTypes=FIAT_DEPOSIT,FIAT_WITHDRAWAL&limit=100'
        )
      ),
    async findOrder(customerOrderId: string) {
      const missing = (err: unknown) => {
        const status = (err as { status?: number }).status
        const code = (err as { code?: number }).code
        return status === 404 || (status === 400 && code === -1)
      }
      let open: ValrOrderSummary | null = null
      try {
        open = await signed<ValrOrderSummary>(
          creds,
          'GET',
          `/v1/orders/${VALR_PAIR}/customerorderid/${encodeURIComponent(customerOrderId)}`
        )
      } catch (err) {
        if (!missing(err)) throw err
      }
      if (open && Number(open.totalExecutedQuantity || 0) > 0 && Number(open.averagePrice || 0) > 0) {
        return open
      }
      try {
        return await signed<ValrOrderSummary>(
          creds,
          'GET',
          `/v1/orders/history/summary/customerorderid/${encodeURIComponent(customerOrderId)}`
        )
      } catch (err) {
        if (missing(err)) return open
        throw err
      }
    },
    placeLimit: (order: ValrPlaceLimit) => signed<{ id: string }>(creds, 'POST', '/v2/orders/limit', order),
    withdrawUsdc: (params: { amount: string; address: string }) =>
      signed<{ id: string }>(creds, 'POST', '/v1/wallet/crypto/USDC/withdraw', {
        amount: params.amount,
        address: params.address,
        networkType: 'Solana',
      }),
  }
}

export function publicUsdcBalances(rows: ValrBalance[]): { usdc: number; zar: number } {
  const pick = (code: string) => {
    const row = rows.find((item) => item.currency === code)
    return Number(row?.available || 0)
  }
  return { usdc: pick('USDC'), zar: pick('ZAR') }
}

export function keyAllowsTrade(info: ValrKeyInfo): boolean {
  const permissions = (info.permissions || []).map((item) => item.toLowerCase())
  const view = permissions.some((item) => item.includes('view'))
  const trade = permissions.some((item) => item === 'trade' || item.includes('trade'))
  const transfer = permissions.some((item) => item.includes('transfer'))
  return view && trade && !transfer
}

export function keyAllowsWithdraw(info: ValrKeyInfo): boolean {
  const permissions = (info.permissions || []).map((item) => item.toLowerCase())
  return permissions.some((item) => item.includes('withdraw'))
}
