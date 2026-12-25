import { depositDetails, getPaymentCatalog } from '@/lib/paymentCatalogClient'
import type {
  BankAccountDetails,
  CountryCode,
  MozambiqueBank,
  SelectedBank,
  SouthAfricaBank,
} from '@/lib/paymentCatalogTypes'

export type {
  BankAccountDetails,
  CountryCode,
  MozambiqueBank,
  SelectedBank,
  SouthAfricaBank,
}

export function getMozambiqueBankAccounts(): Partial<Record<MozambiqueBank, BankAccountDetails>> {
  return getPaymentCatalog().mozambiqueBanks
}

export function getSouthAfricaBankAccounts(): Partial<Record<SouthAfricaBank, BankAccountDetails>> {
  return getPaymentCatalog().southAfricaBanks
}

export function getDepositBankAccounts(): Partial<Record<CountryCode, BankAccountDetails>> {
  return getPaymentCatalog().depositBanks
}

export function getDepositBankDetails(
  countryCode: CountryCode,
  bank?: SelectedBank
): BankAccountDetails {
  const found = depositDetails(countryCode, bank)
  if (found) return found
  return {
    countryCode,
    countryName: countryCode,
    recipient: '',
    bankName: '',
    accountNumber: '',
    accountType: '',
    swift: '',
    referencePrefix: '',
  }
}

export const COUNTRY_SELECT_OPTIONS: Array<{
  code: CountryCode
  name: string
  flagPath: string
  subtitle: string
}> = [
  {
    code: 'MZ',
    name: 'Mozambique',
    flagPath: '/assets/mozambique.png',
    subtitle: 'Deposits to major Mozambique banks · Maputo',
  },
  {
    code: 'ZA',
    name: 'South Africa',
    flagPath: '/assets/south africa.png',
    subtitle: 'Deposits to FNB',
  },
  {
    code: 'ZM',
    name: 'Zambia',
    flagPath: '/assets/zambia.png',
    subtitle: 'Deposits to First National Bank',
  },
  {
    code: 'ZW',
    name: 'Zimbabwe',
    flagPath: '/assets/zimbabwe.png',
    subtitle: 'Deposits to First National Bank',
  },
  {
    code: 'NA',
    name: 'Namibia',
    flagPath: '/assets/namibia.png',
    subtitle: 'Deposits to First National Bank',
  },
  {
    code: 'MU',
    name: 'Mauritius',
    flagPath: '/assets/mauritius.png',
    subtitle: 'Deposits to First National Bank',
  },
  {
    code: 'MW',
    name: 'Malawi',
    flagPath: '/assets/malawi.png',
    subtitle: 'Deposits to First National Bank',
  },
  {
    code: 'LS',
    name: 'Lesotho',
    flagPath: '/assets/lesotho.png',
    subtitle: 'Deposits to First National Bank',
  },
  {
    code: 'BW',
    name: 'Botswana',
    flagPath: '/assets/botswana.png',
    subtitle: 'Deposits to First National Bank',
  },
]
