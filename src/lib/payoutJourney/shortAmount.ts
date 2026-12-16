/**
 * Boards 95.7 – 95.10 — short rand amounts for routing-card rows and headlines.
 * OFF by default (SHORT_ROUTING_AMOUNTS below): routing cards show full amounts (boards 95.13, 95.19).
 *
 *   under R 1 000        in full       R 750, R 738.68
 *   thousands            R 2.5k        one decimal under 10k, whole from 10k: R 10k
 *   millions             R 2.1m        one decimal under 10m, whole from 10m: R 10m, R 23m
 *   billions             R 1.2b        same rule
 *
 * Rounding is half up (R 3 050 000 → R 3.1m). Rounding up into the next unit moves
 * to that unit (R 999 960 → R 1.0m, R 9 960 → R 10k).
 *
 * Only the routing card uses this. The SMS, the proof PDFs, paid posts and the
 * celebration keep the full figure (`formatDeskMajorZar`).
 */
const NBSP = '\u00a0'

/** Half up, immune to binary float noise (30.499999999 style). */
function roundHalfUp(x: number): number {
  return Math.floor(x + 0.5 + 1e-9)
}

const UNITS = [
  { div: 1e9, suffix: 'b' },
  { div: 1e6, suffix: 'm' },
  { div: 1e3, suffix: 'k' },
] as const

function short(n: number, oneDecimalAlways: boolean): string {
  for (let i = 0; i < UNITS.length; i++) {
    const { div, suffix } = UNITS[i]!
    if (n < div) continue
    const tenths = roundHalfUp((n / div) * 10)
    // Rounded up into the next unit (R 999 960 → R 1.0m).
    if (i > 0 && tenths >= 10_000) {
      return short(UNITS[i - 1]!.div, oneDecimalAlways)
    }
    const value = tenths / 10
    if (value >= 10) {
      // Whole from 10 up, unless the headline wants its decimal (R 23.5m).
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

/** Row amount: "R 750", "R 2.5k", "R 10k", "R 2.1m", "R 10m". */
export function formatShortZar(amount: number): string {
  const n = Math.abs(Number(amount) || 0)
  if (n < 1000) return underThousand(amount)
  const out = short(n, false)
  return amount < 0 ? `-${out}` : out
}

/**
 * Headline amount ("All R 23.5m paid."): the row format, but a headline keeps the
 * decimal it has ("R 23.5m"). Non-breaking space so it never wraps off its "R".
 */
export function formatShortZarHeadline(amount: number): string {
  const n = Math.abs(Number(amount) || 0)
  if (n < 1000) return underThousand(amount).replace(' ', NBSP)
  return short(n, true).replace(' ', NBSP)
}

// ─── The one setting ────────────────────────────────────────────────────────

/**
 * Routing cards show FULL amounts, no cents ("R 3 050 000", "All R 23 522 000 paid."):
 * boards 95.13 / 95.19. Rows are then not tappable. Set to true (or build with
 * NEXT_PUBLIC_SHORT_ROUTING_AMOUNTS=1) for short amounts ("R 3.1m", "All R 23.5m paid.")
 * with the full figure on tap (boards 95.8 / 95.10).
 */
export const SHORT_ROUTING_AMOUNTS = process.env.NEXT_PUBLIC_SHORT_ROUTING_AMOUNTS === '1'

/** Whole rand, grouped in thousands, no cents: "R 3 050 000". */
export function formatFullZar(amount: number, sep = ' '): string {
  const n = Math.abs(Number(amount) || 0)
  const whole = Math.floor(n + 0.5 + 1e-9)
  const grouped = String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, sep)
  return `${amount < 0 ? '-' : ''}R${sep}${grouped}`
}

/**
 * Both forms for a row: what shows, and what a tap reveals. With short amounts off the
 * two are the same, which also turns the tap-to-expand off (nothing more to reveal).
 */
export function amountPair(
  amountZar: number,
  short: boolean = SHORT_ROUTING_AMOUNTS
): { amountLabel: string; amountFull: string; amountOpen: string } {
  const full = formatFullZar(amountZar)
  // Opening a row to show its route (board 95.21) rolls the amount to the short form to
  // make room; with short amounts on, the row is already short and a tap shows the full one.
  if (!short) return { amountLabel: full, amountFull: full, amountOpen: formatShortZar(amountZar) }
  const amountLabel = formatShortZar(amountZar)
  // Under R1 000 the row already shows the whole figure: nothing more to reveal.
  const amountFull = Math.abs(amountZar) < 1000 ? amountLabel : full
  return { amountLabel, amountFull, amountOpen: amountFull }
}

/** Card headline amount ("All R 23 522 000 paid."), non-breaking so it never wraps off its R. */
export function routingHeadlineAmount(amountZar: number, short: boolean = SHORT_ROUTING_AMOUNTS): string {
  return short ? formatShortZarHeadline(amountZar) : formatFullZar(amountZar, NBSP)
}
