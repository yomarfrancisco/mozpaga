/**
 * Live pairing UI: any active pairing (paga / desk / vault, however it was made)
 * is Connected. Waiting only when nothing is active yet.
 */
export type PairingUiState = 'connected' | 'waiting' | 'offered'

export function firestoreAgentStatus(raw: unknown): string {
  return String(raw ?? 'none')
}

export function pairingUiFromStatuses(
  ...statuses: Array<string | null | undefined>
): PairingUiState {
  const list = statuses.map((s) => firestoreAgentStatus(s))
  if (list.some((s) => s === 'active' || s === 'paused')) return 'connected'
  if (list.some((s) => s === 'waiting')) return 'waiting'
  return 'offered'
}

/** Prefer an active/paused doc, then waiting, then the first non-empty. */
export function preferredAgentDoc<T extends { status?: unknown }>(
  ...docs: Array<T | null | undefined>
): T | null {
  const present = docs.filter((d): d is T => Boolean(d))
  const connected = present.find((d) => {
    const s = firestoreAgentStatus(d.status)
    return s === 'active' || s === 'paused'
  })
  if (connected) return connected
  const waiting = present.find((d) => firestoreAgentStatus(d.status) === 'waiting')
  return waiting || present[0] || null
}

/** Firestore status to write into the earn store (paused only if nothing is active). */
export function mergedEarnStatus(
  ...statuses: Array<string | null | undefined>
): 'active' | 'paused' | 'waiting' | 'none' {
  const list = statuses.map((s) => firestoreAgentStatus(s))
  if (list.some((s) => s === 'active')) return 'active'
  if (list.some((s) => s === 'paused')) return 'paused'
  if (list.some((s) => s === 'waiting')) return 'waiting'
  return 'none'
}
