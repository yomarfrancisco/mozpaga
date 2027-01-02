/**
 * Cycle-specific public lookup address for Memo publications.
 * The address is a SHA-256 digest, not a signing key. It reveals only the
 * already-public cycle day and network.
 */
import bs58 from 'bs58'
import { sha256 } from './cycleCommitment'
import type { SolanaNetwork } from './solanaMemo'

export const CYCLE_LOOKUP_DOMAIN = 'paga.cycle.lookup.v1'

export function cycleLookupAddress(network: SolanaNetwork | string, cycleDay: string): string {
  return bs58.encode(sha256(`${CYCLE_LOOKUP_DOMAIN}|${network}|${cycleDay}`))
}
