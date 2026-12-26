/**
 * Map a bank decline reason onto the paper's §2.2 cause split.
 * Stated non-liquidity rejections update leakage only. A stated capacity
 * bound is a liquidity observation. No stated cause stays unexplained.
 */

import type { CauseClass, RouteEvidence } from './types'

const LIQUIDITY =
  /\b(insufficient|not sufficient|nsf|no funds|exceeds?(?: the)?(?: available)? balance|issuer.?control)\b/i
const CARD_LIMIT =
  /\b((?:card |credit |withdrawal |purchase )?limit exceeded|exceeds?(?: the)?(?: card| credit| withdrawal| purchase)? limit)\b/i
const DOCUMENTATION = /\b(document|kyc|fica|compliance|under review|review hold)\b/i
const CREDENTIALS = /\b(pin|cvv|expired|invalid card|incorrect (?:pin|card|expiry))\b/i
const MERCHANT = /\b(merchant category|mcc|restricted merchant)\b/i
const OUTAGE =
  /\b(inoperative|unavailable|timeout|system (?:error|malfunction)|issuer unavailable|try again later)\b/i
const CANCEL = /\b(cancel+ed|operator cancel)\b/i
const AMBIGUOUS = /\b(do not honou?r|refer to (?:card )?issuer|declined)\b/i

export function causeClassFromBankReason(reason: string | null | undefined): CauseClass {
  const text = String(reason || '').trim()
  if (!text) return 'unknown'
  if (LIQUIDITY.test(text)) return 'issuer_control_or_liquidity'
  if (CARD_LIMIT.test(text)) return 'card_limit'
  if (DOCUMENTATION.test(text)) return 'documentation'
  if (CREDENTIALS.test(text)) return 'credentials'
  if (MERCHANT.test(text)) return 'merchant_category'
  if (OUTAGE.test(text)) return 'acquirer_outage'
  if (CANCEL.test(text)) return 'operator_cancel'
  if (AMBIGUOUS.test(text) && text.split(/\s+/).length <= 6) return 'unknown'
  return 'unknown'
}

export function declineReasonFromNotes(notes: string[] | null | undefined): string | null {
  for (const note of notes || []) {
    const match = String(note).match(/\bReason:\s*(.+)$/i)
    if (match?.[1]) return match[1].trim()
  }
  return null
}

export function causeClassFromEvidence(row: Pick<RouteEvidence, 'causeClass' | 'notes'>): CauseClass {
  if (row.causeClass && row.causeClass !== 'unknown') return row.causeClass
  return causeClassFromBankReason(declineReasonFromNotes(row.notes))
}

export function withStatedDeclineReason(row: RouteEvidence, reason: string | null | undefined): RouteEvidence {
  if (row.kind !== 'declined' || !reason) return row
  const causeClass = row.causeClass && row.causeClass !== 'unknown' ? row.causeClass : causeClassFromBankReason(reason)
  const notes = row.notes?.some((note) => /\bReason:/i.test(note)) ? row.notes : [...(row.notes || []), `Reason: ${reason}`]
  return { ...row, causeClass, notes }
}

export function receiptDeclineReason(text: string): string | null {
  const patterns = [
    /Declined\s*\n+\s*([A-Za-z][A-Za-z0-9 .,'/-]{3,80})\s*\n+\s*(?:Transaction|UTI:|RRN:|Auth Code:|Date|Status)/i,
    /Status\s+DECLINED\s*\n+\s*([A-Za-z][A-Za-z0-9 .,'/-]{3,80})\s*\n+\s*(?:Card number|Transaction|Authorization)/i,
    /\bReason:\s*([A-Za-z][A-Za-z0-9 .,'/-]{3,80})/i,
  ]
  for (const pattern of patterns) {
    const match = text.match(pattern)
    const reason = match?.[1]?.trim()
    if (reason && !/^(declined|approved|customer copy|status)$/i.test(reason)) return reason
  }
  return null
}
