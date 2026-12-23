'use client'

import { phantomConnectWallet, phantomProviderAvailable } from '@/lib/vault/phantomSiws'

/** Where the vault is unlocked. Phantom's in-app browser loads this page, and the wallet connects there. */
export const PAGA_APP_URL = 'https://www.mozpaga.xyz'

export function phantomBrowseUrl(appUrl: string = PAGA_APP_URL): string {
  return `https://phantom.app/ul/browse/${encodeURIComponent(appUrl)}?ref=${encodeURIComponent(appUrl)}`
}

export const PHANTOM_INSTALL_URL = 'https://phantom.app/download'

export type UnlockVaultResult = 'connected' | 'opened_phantom' | 'opened_install' | 'failed'

/** Desktop layout starts at 1200px. Phones keep the Phantom in-app browser path. */
export function isDesktopVaultUnlock(): boolean {
  if (typeof window === 'undefined') return false
  return window.matchMedia('(min-width: 1200px)').matches
}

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
  if (isDesktopVaultUnlock()) {
    window.open(PHANTOM_INSTALL_URL, '_blank', 'noopener,noreferrer')
    return 'opened_install'
  }
  window.location.href = phantomBrowseUrl()
  return 'opened_phantom'
}
