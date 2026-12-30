/**
 * Invoice links: long, random, expire, can be cancelled.
 * The token is the only credential. It can add invoices and nothing else.
 */
import * as crypto from 'crypto'

export const INVOICE_LINK_TTL_MS = 7 * 24 * 60 * 60 * 1000
export const INVOICE_OPEN_LIMIT = 40
export const INVOICE_UPLOAD_LIMIT = 20
export const INVOICE_RATE_WINDOW_MS = 60 * 60 * 1000

export function newInvoiceToken(): string {
  return crypto.randomBytes(24).toString('base64url')
}

export function invoiceLinkUrl(token: string): string {
  return `https://www.mozpaga.xyz/i/${token}`
}

export function invoiceSmsBody(input: {
  amountMzn: number
  paymentReference: string
  token: string
}): string {
  const amount = Math.round(input.amountMzn).toLocaleString('en-US')
  return (
    `PAGA: we received Mt ${amount}, reference ${input.paymentReference}.\n\n` +
    `Please photograph the supplier invoice for this payment:\n` +
    `mozpaga.xyz/i/${input.token}\n\n` +
    `We never ask for a PIN or password.`
  )
}

export function invoiceReminderBody(paymentReference: string, token: string): string {
  return `PAGA: we still need the supplier invoice for ${paymentReference}:\nmozpaga.xyz/i/${token}`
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

export function maputoHour(nowMs: number): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Maputo',
    hour: '2-digit',
    hour12: false,
  }).formatToParts(new Date(nowMs))
  return Number(parts.find((part) => part.type === 'hour')?.value || '0')
}

export function reminderDue(input: {
  createdAtMs: number
  nowMs: number
  invoiceArrived: boolean
  reminder1Sent?: boolean
  reminder3Sent?: boolean
  handedToOps?: boolean
}): 'reminder1' | 'reminder3' | 'ops' | null {
  if (input.invoiceArrived) return null
  const hour = maputoHour(input.nowMs)
  if (hour < 8 || hour >= 18) return null
  const age = input.nowMs - input.createdAtMs
  if (!input.reminder1Sent && age >= 60 * 60 * 1000) return 'reminder1'
  if (input.reminder1Sent && !input.reminder3Sent && age >= 3 * 60 * 60 * 1000) return 'reminder3'
  if (input.reminder3Sent && !input.handedToOps) return 'ops'
  return null
}

export function payoutFormUnlocked(input: {
  invoiceArrived: boolean
  createdAtMs: number
  nowMs: number
}): boolean {
  if (input.invoiceArrived) return true
  return input.nowMs - input.createdAtMs >= 60 * 60 * 1000
}
