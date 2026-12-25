export type FundMznAccount = {
  id: 'MOZA' | 'FNB' | 'BIM' | 'STANDARD'
  bankShort: string
  bankFull: string
  tileKey: 'moza' | 'fnb' | 'bim' | 'standard' | 'generic'
  recipient: string
  nib: string
  refCode: string
  referencePrefix?: string
}

export type NamedResource = {
  id: number
  name: string
  shortName: string
  aliases: string[]
}

export type CountryCode =
  | 'MZ'
  | 'ZA'
  | 'ZM'
  | 'ZW'
  | 'NA'
  | 'MU'
  | 'MW'
  | 'LS'
  | 'BW'

export type BankAccountDetails = {
  countryCode: CountryCode
  countryName: string
  recipient: string
  bankName: string
  accountNumber: string
  accountType: string
  swift: string
  referencePrefix: string
}

export type MozambiqueBank = 'BCI' | 'ABSA' | 'FNB' | 'MOZA' | 'VISTA' | 'BIM'
export type SouthAfricaBank = 'FNB'
export type SelectedBank = MozambiqueBank | SouthAfricaBank
