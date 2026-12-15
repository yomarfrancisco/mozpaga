/** Display E.164 as +27 82 123 4567 / +258 84 123 4567 / +1 415 555 2671 */
export function formatPhoneDisplay(phone: string | null | undefined): string {
  if (!phone) return ''
  if (phone.startsWith('+258') && phone.length >= 12) {
    const n = phone.slice(4)
    return `+258 ${n.slice(0, 2)} ${n.slice(2, 5)} ${n.slice(5)}`.trim()
  }
  if (phone.startsWith('+27') && phone.length >= 11) {
    const n = phone.slice(3)
    return `+27 ${n.slice(0, 2)} ${n.slice(2, 5)} ${n.slice(5)}`.trim()
  }
  if (phone.startsWith('+1') && phone.length >= 12) {
    const n = phone.slice(2)
    return `+1 ${n.slice(0, 3)} ${n.slice(3, 6)} ${n.slice(6)}`.trim()
  }
  return phone
}
