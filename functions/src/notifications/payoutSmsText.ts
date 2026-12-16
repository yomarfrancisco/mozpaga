/**
 * Wording of the "your payout was paid" SMS. Pure: no I/O, so it is unit-tested.
 *
 *   PAGA: R 10 000 paid to your Absa ··4666 at 12:33 (part 1 of 3). Proof: <link>
 *   All R 117 485 paid. All proofs: <link>          (final part only, second line)
 *
 * A single payout has no part count and no second line.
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
  const dest = bank.name && bank.last4 ? `${bank.name} ··${bank.last4}` : bank.last4 ? `··${bank.last4}` : bank.name || ''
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
  if (!input.final || !multi) return first
  const total = formatSmsZar(input.final.totalZar)
  return lang === 'pt'
    ? `${first}\nTodos os ${total} pagos. Todos os comprovativos: ${input.final.allProofsUrl}`
    : `${first}\nAll ${total} paid. All proofs: ${input.final.allProofsUrl}`
}

/** True when the text is plain GSM-7 (160 chars/segment); otherwise UCS-2 (70/segment). Used for cost logging. */
export function estimateSmsSegments(text: string): { segments: number; ucs2: boolean } {
  const gsm =
    /^[A-Za-z0-9 \r\n@£$¥èéùìòÇØøÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ!"#¤%&'()*+,\-./:;<=>?¡ÄÖÑÜ§¿äöñüà^{}\\[~\]|€]*$/.test(text)
  const len = Array.from(text).length
  if (gsm) return { segments: len <= 160 ? 1 : Math.ceil(len / 153), ucs2: false }
  return { segments: len <= 70 ? 1 : Math.ceil(len / 67), ucs2: true }
}
