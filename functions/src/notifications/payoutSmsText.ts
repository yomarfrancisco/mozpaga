/**
 * Wording of the "your payout was paid" SMS. Pure: no I/O, so it is unit-tested.
 *
 *   PAGA: R 10 000 paid to your Absa ...4666 at 12:33 (part 1 of 3). Proof: <link>
 *   All R 117 485 paid. All proofs: <link>          (final part only, second line)
 *
 * A single payout has no part count and no second line.
 *
 * Every text is plain GSM-7 (ordinary spaces and full stops, no curly quotes, no
 * a-tilde / c-cedilla...), so it bills as 160-character segments instead of the
 * 70-character Unicode ones. `toGsm7` is applied to the finished text as a safety net
 * for values that come from data (a bank name with an odd character).
 */

import { sastParts } from '../routing/routingTime'

export type SmsLang = 'en' | 'pt'

/** Anything that is not clearly Portuguese is English. */
export function parseSmsLang(value: unknown): SmsLang {
  const v = typeof value === 'string' ? value.trim().toLowerCase() : ''
  return v === 'pt' || v.startsWith('pt-') || v.startsWith('pt_') ? 'pt' : 'en'
}

/** "R 10 000", "R 117 485", "R 738,68" (space thousands, comma decimals; cents only when real). */
export function formatSmsZar(amount: number): string {
  const cents = Math.round(Math.abs(amount) * 100)
  const whole = Math.floor(cents / 100)
  const rest = cents % 100
  const grouped = String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')
  return `R ${grouped}${rest ? `,${String(rest).padStart(2, '0')}` : ''}`
}

export function formatSmsTime(ms: number): string {
  const p = sastParts(ms)
  return `${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}`
}

/** "Absa ··4666" → { name: "Absa", last4: "4666" }. Either can be missing. */
export function parseBankTag(tag: string | null | undefined): { name: string | null; last4: string | null } {
  const raw = String(tag || '').trim()
  if (!raw) return { name: null, last4: null }
  const digits = raw.replace(/\D/g, '')
  const name = raw.split(/[·•.]/)[0]!.replace(/\d+/g, '').trim()
  return {
    name: name || null,
    last4: digits.length >= 4 ? digits.slice(-4) : null,
  }
}

export type PayoutSmsInput = {
  lang: SmsLang
  amountZar: number
  bankTag: string | null
  paidAtMs: number
  proofUrl: string
  /** Set only when the payout is one of several. */
  part?: { no: number; total: number } | null
  /** Set only on the final part of a multi-part payout. */
  final?: { totalZar: number; allProofsUrl: string } | null
}

export function buildPayoutSmsText(input: PayoutSmsInput): string {
  const { lang } = input
  const bank = parseBankTag(input.bankTag)
  const amount = formatSmsZar(input.amountZar)
  const time = formatSmsTime(input.paidAtMs)
  const dest = bank.name && bank.last4 ? `${bank.name} ...${bank.last4}` : bank.last4 ? `...${bank.last4}` : bank.name || ''
  const multi = input.part && input.part.total > 1 ? input.part : null

  let first: string
  if (lang === 'pt') {
    const to = dest ? `na sua conta ${dest}` : 'na sua conta'
    const part = multi ? ` (parte ${multi.no} de ${multi.total})` : ''
    first = `PAGA: ${amount} pagos ${to} às ${time}${part}. Comprovativo: ${input.proofUrl}`
  } else {
    const to = dest ? `to your ${dest}` : 'to your account'
    const part = multi ? ` (part ${multi.no} of ${multi.total})` : ''
    first = `PAGA: ${amount} paid ${to} at ${time}${part}. Proof: ${input.proofUrl}`
  }
  if (!input.final || !multi) return toGsm7(first)
  const total = formatSmsZar(input.final.totalZar)
  return toGsm7(
    lang === 'pt'
      ? `${first}\nTodos os ${total} pagos. Todos os comprovativos: ${input.final.allProofsUrl}`
      : `${first}\nAll ${total} paid. All proofs: ${input.final.allProofsUrl}`
  )
}

// ─── GSM-7 ──────────────────────────────────────────────────────────────────

/** GSM 03.38 basic set (1 unit each). Includes a-grave, e-acute and friends; not a-tilde, o-tilde, e-circumflex, lowercase c-cedilla. */
const GSM7_BASIC =
  "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà"
/** Extension table (escape + char = 2 units). */
const GSM7_EXT = '^{}\\[~]|€\f'

const BASIC = new Set(Array.from(GSM7_BASIC))
const EXT = new Set(Array.from(GSM7_EXT))

export function isGsm7(text: string): boolean {
  for (const ch of Array.from(text)) if (!BASIC.has(ch) && !EXT.has(ch)) return false
  return true
}

/** First character that is not GSM-7 (for test failure messages), or null. */
export function firstNonGsm7(text: string): string | null {
  for (const ch of Array.from(text)) if (!BASIC.has(ch) && !EXT.has(ch)) return ch
  return null
}

const REPLACEMENTS: Record<string, string> = {
  '\u00a0': ' ',
  '\u202f': ' ',
  '\u2009': ' ',
  '\u2013': '-',
  '\u2014': '-',
  '\u2018': "'",
  '\u2019': "'",
  '\u201c': '"',
  '\u201d': '"',
  '\u2026': '...',
  '\u00b7': '.',
  '\u2022': '*',
}

/**
 * Make any text GSM-7: swap look-alikes (nbsp, curly quotes, middle dot), strip the
 * accent off letters GSM-7 lacks (a-tilde → a, c-cedilla → c), drop what is left.
 */
export function toGsm7(text: string): string {
  let out = ''
  for (const ch of Array.from(text)) {
    if (BASIC.has(ch) || EXT.has(ch)) {
      out += ch
      continue
    }
    const rep = REPLACEMENTS[ch]
    if (rep !== undefined) {
      out += rep
      continue
    }
    const base = ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    out += Array.from(base).every((c) => BASIC.has(c) || EXT.has(c)) ? base : ''
  }
  return out
}

/** Billing estimate: GSM-7 is 160 per segment (153 when joined), Unicode 70 (67). */
export function estimateSmsSegments(text: string): { segments: number; ucs2: boolean } {
  if (isGsm7(text)) {
    const units = Array.from(text).reduce((n, ch) => n + (EXT.has(ch) ? 2 : 1), 0)
    return { segments: units <= 160 ? 1 : Math.ceil(units / 153), ucs2: false }
  }
  const len = Array.from(text).length
  return { segments: len <= 70 ? 1 : Math.ceil(len / 67), ucs2: true }
}
