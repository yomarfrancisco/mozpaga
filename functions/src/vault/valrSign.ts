/**
 * VALR request signing. The API secret is used only to sign.
 * It is never sent on the request and must never be logged.
 */
import * as crypto from 'crypto'

export function signValrRequest(params: {
  apiSecret: string
  timestampMs: number
  method: string
  path: string
  body?: string
}): string {
  return crypto
    .createHmac('sha512', params.apiSecret)
    .update(String(params.timestampMs))
    .update(params.method.toUpperCase())
    .update(params.path)
    .update(params.body || '')
    .digest('hex')
}

export function valrAuthHeaders(params: {
  apiKey: string
  apiSecret: string
  timestampMs: number
  method: string
  path: string
  body?: string
}): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    'X-VALR-API-KEY': params.apiKey,
    'X-VALR-TIMESTAMP': String(params.timestampMs),
    'X-VALR-SIGNATURE': signValrRequest(params),
  }
}
