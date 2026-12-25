/**
 * Display helpers for the redesigned fund_intro desk message.
 * Full NIB / payment reference stay in clipboard; UI shows short forms.
 */

/**
 * Bank-style NIB strip: first 12 digits in groups of 4, then ···, then last 4.
 * e.g. 000800006256068410128 → "0008 0000 6256 ··· 0128"
 */
export function formatShortNib(nib: string): string {
  const digits = String(nib || '').replace(/\D/g, '')
  if (digits.length < 8) return digits || '————'
  if (digits.length < 12) {
    return `${digits.slice(0, 4)} ···· ${digits.slice(-4)}`
  }
  return `${digits.slice(0, 4)} ${digits.slice(4, 8)} ${digits.slice(8, 12)} ··· ${digits.slice(-4)}`
}

/**
 * Short payment reference for the chat bubble.
 * PREFIX202612118188 → "PREFIX 8188".
 */
export function formatShortFundReference(reference: string): string {
  const raw = String(reference || '').trim().toUpperCase()
  const digits = raw.replace(/\D/g, '')
  const tail = digits.length >= 4 ? digits.slice(-4) : digits.padStart(4, '0')
  const prefix = raw.replace(/[^A-Z]/g, '').slice(0, 4) || 'REF'
  return `${prefix} ${tail}`
}
