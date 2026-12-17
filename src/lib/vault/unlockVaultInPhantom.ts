'use client'

import { phantomConnectWallet, phantomProviderAvailable } from '@/lib/vault/phantomSiws'

/** Where the vault is unlocked. Phantom's in-app browser loads this page, and the wallet connects there. */
export const PAGA_APP_URL = 'https://www.mozpaga.xyz'

export function phantomBrowseUrl(appUrl: string = PAGA_APP_URL): string {
  return `https://phantom.app/ul/browse/${encodeURIComponent(appUrl)}?ref=${encodeURIComponent(appUrl)}`
}

export type UnlockVaultResult = 'connected' | 'opened_phantom' | 'failed'

/**
 * "Unlock vault": inside Phantom's browser the wallet connects right here; anywhere else we
 * hand over to Phantom's in-app browser on the app, where the same button connects it.
 */
export async function unlockVaultInPhantom(): Promise<UnlockVaultResult> {
  if (phantomProviderAvailable()) {
    try {
      await phantomConnectWallet()
      return 'connected'
    } catch {
      return 'failed'
    }
  }
  window.location.href = phantomBrowseUrl()
  return 'opened_phantom'
}
