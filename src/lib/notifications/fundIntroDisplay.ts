/**
 * Display helpers for the redesigned fund_intro desk message.
 * Full NIB / payment reference stay in clipboard; UI shows short forms.
 */

/** "0008 ···· 0128" from a 21-digit NIB (first 4 ···· last 4). */
export function formatShortNib(nib: string): string {
  const digits = String(nib || '').replace(/\D/g, '')
  if (digits.length < 8) return digits || '————'
  return `${digits.slice(0, 4)} ···· ${digits.slice(-4)}`
}

/**
 * Short payment reference for the chat bubble.
 * WOLFMOZA202612118188 → "WOLF 8188" (WOLF + last 4 digits).
 */
export function formatShortFundReference(reference: string): string {
  const raw = String(reference || '').trim().toUpperCase()
  const digits = raw.replace(/\D/g, '')
  const tail = digits.length >= 4 ? digits.slice(-4) : digits.padStart(4, '0')
  return `WOLF ${tail}`
}
