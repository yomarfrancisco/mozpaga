/**
 * Map live residual EFT corridors onto account-rail path ids.
 * The 22,400 structural universe ids stay a separate namespace until a later join.
 */
import { EFT_ROUTES, type EftRoute } from '../../treasury/eftRouteCatalog'

export type ResidualAccountRailPath = {
  corridorId: string
  accountRailId: string
  mzBankId: string
  zaBankId: string
  mzAccountId: string
  zaAccountId: string
  rail: 'eft'
  railId: EftRoute['railId']
}

function zaBankIdOf(route: EftRoute): string {
  const name = route.beneficiaryBank.bankName.toLowerCase()
  if (name.includes('capitec')) return 'capitec'
  if (name.includes('first national') || name.includes('fnb')) return 'fnb_za'
  return 'unknown'
}

export function residualAccountRailId(route: EftRoute): string {
  return `mz:${route.banker.key}:${route.payerAccount.accountNumber}__za:${zaBankIdOf(route)}:${route.beneficiaryBank.accountNumber}__eft`
}

export function mapResidualCorridor(corridorId: string): ResidualAccountRailPath | null {
  const route = EFT_ROUTES.find((row) => row.key === corridorId)
  if (!route) return null
  return {
    corridorId: route.key,
    accountRailId: residualAccountRailId(route),
    mzBankId: route.banker.key,
    zaBankId: zaBankIdOf(route),
    mzAccountId: route.payerAccount.accountNumber,
    zaAccountId: route.beneficiaryBank.accountNumber,
    rail: 'eft',
    railId: route.railId,
  }
}

export function residualAccountRailPaths(): ResidualAccountRailPath[] {
  return EFT_ROUTES.map((route) => mapResidualCorridor(route.key)!).filter(Boolean)
}

export function accountRailPathIdOf(corridorId: string | null | undefined): string | null {
  if (!corridorId) return null
  return mapResidualCorridor(corridorId)?.accountRailId || corridorId
}
