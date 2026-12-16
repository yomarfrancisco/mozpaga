/**
 * Board 95.7 / 95.8 — short rand amounts for routing-card rows and headlines.
 *
 *   under R 1 000        in full       R 750, R 738.68
 *   thousands            R 2.5K        one decimal under 10K, whole from 10K: R 10K
 *   millions             R 2.1M        one decimal under 10M, whole from 10M: R 10M, R 23M
 *   billions             R 1.2B        same rule
 *
 * Rounding is half up (R 3 050 000 → R 3.1M). Rounding up into the next unit moves
 * to that unit (R 999 960 → R 1.0M, R 9 960 → R 10K).
 *
 * Only the routing card uses this. The SMS, the proof PDFs, paid posts and the
 * celebration keep the full figure (`formatDeskMajorZar`).
 */
import { formatDeskMajorZar } from '@/lib/desk/deskMoneyFormat'

const NBSP = '\u00a0'

/** Half up, immune to binary float noise (30.499999999 style). */
function roundHalfUp(x: number): number {
  return Math.floor(x + 0.5 + 1e-9)
}

const UNITS = [
  { div: 1e9, suffix: 'B' },
  { div: 1e6, suffix: 'M' },
  { div: 1e3, suffix: 'K' },
] as const

function short(n: number, oneDecimalAlways: boolean): string {
  for (let i = 0; i < UNITS.length; i++) {
    const { div, suffix } = UNITS[i]!
    if (n < div) continue
    const tenths = roundHalfUp((n / div) * 10)
    // Rounded up into the next unit (R 999 960 → R 1.0M).
    if (i > 0 && tenths >= 10_000) {
      return short(UNITS[i - 1]!.div, oneDecimalAlways)
    }
    const value = tenths / 10
    if (value >= 10) {
      // Whole from 10 up, unless the headline wants its decimal (R 23.5M).
      if (oneDecimalAlways && tenths % 10 !== 0) return `R ${value.toFixed(1)}${suffix}`
      return `R ${roundHalfUp(n / div)}${suffix}`
    }
    return `R ${value.toFixed(1)}${suffix}`
  }
  return ''
}

/** Under R1 000, in full: whole rand without cents ("R 750"), cents only when real ("R 738.68"). */
function underThousand(amount: number): string {
  const cents = Math.round(Math.abs(amount) * 100)
  const sign = amount < 0 ? '-' : ''
  return cents % 100 === 0
    ? `${sign}R ${cents / 100}`
    : `${sign}R ${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, '0')}`
}

/** Row amount: "R 750", "R 2.5K", "R 10K", "R 2.1M", "R 10M". */
export function formatShortZar(amount: number): string {
  const n = Math.abs(Number(amount) || 0)
  if (n < 1000) return underThousand(amount)
  const out = short(n, false)
  return amount < 0 ? `-${out}` : out
}

/**
 * Headline amount ("All R 23.5M paid."): the row format, but a headline keeps the
 * decimal it has ("R 23.5M"). Non-breaking space so it never wraps off its "R".
 */
export function formatShortZarHeadline(amount: number): string {
  const n = Math.abs(Number(amount) || 0)
  if (n < 1000) return underThousand(amount).replace(' ', NBSP)
  return short(n, true).replace(' ', NBSP)
}

/** Both forms for a row: what shows, and what the tap reveals. */
export function amountPair(amountZar: number): { amountLabel: string; amountFull: string } {
  const amountLabel = formatShortZar(amountZar)
  // Under R1 000 the row already shows the whole figure: nothing more to reveal.
  const amountFull = Math.abs(amountZar) < 1000 ? amountLabel : formatDeskMajorZar(amountZar)
  return { amountLabel, amountFull }
}
