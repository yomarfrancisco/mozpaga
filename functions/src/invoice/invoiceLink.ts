/**
 * Invoice links: long, random, expire, can be cancelled.
 * The token is the only credential. It can add invoices and nothing else.
 */
import * as crypto from 'crypto'

export const INVOICE_LINK_TTL_MS = 90 * 24 * 60 * 60 * 1000
export const INVOICE_OPEN_LIMIT = 40
export const INVOICE_UPLOAD_LIMIT = 20
export const INVOICE_RATE_WINDOW_MS = 60 * 60 * 1000

export function newInvoiceToken(): string {
  return crypto.randomBytes(16).toString('base64url')
}

export function invoiceLinkUrl(token: string): string {
  return `https://www.mozpaga.xyz/i/${token}`
}

export function formatInvoiceSpaces(amount: number): string {
  return Math.round(Math.abs(Number(amount) || 0))
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ' ')
}

export function invoiceSmsBody(input: {
  amountMzn: number
  paymentReference: string
  token: string
}): string {
  const amount = formatInvoiceSpaces(input.amountMzn)
  return (
    `PAGA: we received Mt ${amount}, reference ${input.paymentReference}.\n\n` +
    `Please photograph the supplier invoice when you can:\n` +
    `mozpaga.xyz/i/${input.token}\n\n` +
    `We never ask for a PIN or password.`
  )
}

export function invoiceAskAgainBody(paymentReference: string, reason: string, token: string): string {
  const why = reason.trim().replace(/\s+/g, ' ').slice(0, 140)
  return `PAGA: ${why} Please send it again:\nmozpaga.xyz/i/${token}`
}

export type LinkState = {
  token: string
  userId: string
  creditKey: string
  expiresAtMs: number
  cancelled?: boolean
  openCount?: number
  uploadCount?: number
  windowStartedAtMs?: number
}

export function linkIsLive(link: LinkState, nowMs: number): { ok: boolean; reason?: string } {
  if (link.cancelled) return { ok: false, reason: 'cancelled' }
  if (!(link.expiresAtMs > nowMs)) return { ok: false, reason: 'expired' }
  if (!link.userId || !link.creditKey) return { ok: false, reason: 'unmatched' }
  return { ok: true }
}

export function rateLimitHit(
  count: number,
  windowStartedAtMs: number,
  nowMs: number,
  limit: number
): { allowed: boolean; nextCount: number; nextWindowStartedAtMs: number } {
  const inWindow = nowMs - windowStartedAtMs < INVOICE_RATE_WINDOW_MS
  const current = inWindow ? count : 0
  if (current >= limit) {
    return { allowed: false, nextCount: current, nextWindowStartedAtMs: inWindow ? windowStartedAtMs : nowMs }
  }
  return {
    allowed: true,
    nextCount: current + 1,
    nextWindowStartedAtMs: inWindow ? windowStartedAtMs : nowMs,
  }
}
