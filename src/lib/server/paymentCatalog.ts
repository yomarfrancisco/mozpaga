/**
 * Server-only payment labels and accounts.
 * Client bundles must not import this file.
 */

export type FundMznAccount = {
  id: 'MOZA' | 'FNB' | 'BIM' | 'STANDARD'
  bankShort: string
  bankFull: string
  tileKey: 'moza' | 'fnb' | 'bim' | 'standard' | 'generic'
  recipient: string
  nib: string
  refCode: string
  referencePrefix: string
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

export const FUND_MZN_ACCOUNTS: FundMznAccount[] = [
  {
    id: 'MOZA',
    bankShort: 'MOZA',
    bankFull: 'Moza Banco',
    tileKey: 'moza',
    recipient: 'WOLF DIGITAL, LDA.',
    nib: '000800006256068410128',
    refCode: 'MOZA',
    referencePrefix: 'WOLFMOZA',
  },
  {
    id: 'FNB',
    bankShort: 'FNB',
    bankFull: 'FNB Moz',
    tileKey: 'fnb',
    recipient: 'BRICS AI, EI',
    nib: '001400004829002310141',
    refCode: 'FNB',
    referencePrefix: 'WOLFFNB',
  },
  {
    id: 'BIM',
    bankShort: 'BIM',
    bankFull: 'Millennium BIM',
    tileKey: 'bim',
    recipient: 'YGOR OMAR FRANCISCO',
    nib: '000100000125482294457',
    refCode: 'BIM',
    referencePrefix: 'WOLFBIM',
  },
  {
    id: 'STANDARD',
    bankShort: 'Standard',
    bankFull: 'Standard Bank',
    tileKey: 'standard',
    recipient: 'GESTAO DA IND NAC DE VIDROS LDA',
    nib: '000301170437590101592',
    refCode: 'STD',
    referencePrefix: 'WOLFSTD',
  },
]

export const DEFAULT_CARDS: NamedResource[] = [
  { id: 1, name: 'Ginav Standard Bank', shortName: 'Ginav', aliases: ['ginav standard bank', 'ginav'] },
  { id: 2, name: 'Vidrotec BIM', shortName: 'Vidrotec', aliases: ['vidrotec bim', 'vidrotec'] },
  { id: 3, name: 'BRICS AI EI FNB', shortName: 'BRICS AI', aliases: ['brics ai ei fnb', 'brics ai', 'brics'] },
  { id: 4, name: 'Goblin BCI', shortName: 'Goblin', aliases: ['goblin bci', 'goblin'] },
  { id: 5, name: 'Wolf BCI', shortName: 'Wolf', aliases: ['wolf bci', 'wolf'] },
]

export const DEFAULT_MACHINES: NamedResource[] = [
  { id: 1, name: 'FNB BRICS', shortName: 'FNB BRICS', aliases: ['fnb brics'] },
  { id: 2, name: 'Capitec BRICS', shortName: 'Capitec BRICS', aliases: ['capitec brics', 'capitec'] },
  { id: 3, name: 'FNB IMANI', shortName: 'FNB IMANI', aliases: ['fnb imani', 'imani'] },
  { id: 4, name: 'FNB Wolf', shortName: 'FNB Wolf', aliases: ['fnb wolf'] },
]

export const DEFAULT_FORBIDDEN_PAIRS: Array<{ cardId: number; machineId: number }> = [
  { cardId: 3, machineId: 1 },
  { cardId: 3, machineId: 2 },
  { cardId: 5, machineId: 4 },
]

export const MOZAMBIQUE_BANK_ACCOUNTS: Record<MozambiqueBank, BankAccountDetails> = {
  BCI: {
    countryCode: 'MZ',
    countryName: 'Mozambique',
    recipient: 'MULTI - INVESTIMENTOS',
    bankName: 'BCI',
    accountNumber: '2009  8312  8100  01',
    accountType: 'Current / Cheque',
    swift: 'CGDIMZMA',
    referencePrefix: 'BRICS4DC7RB',
  },
  ABSA: {
    countryCode: 'MZ',
    countryName: 'Mozambique',
    recipient: 'GINAV LDA',
    bankName: 'ABSA',
    accountNumber: '0038104000117',
    accountType: 'Current / Cheque',
    swift: 'ABMZMZMA',
    referencePrefix: 'BRICSABSA7K2X9',
  },
  FNB: {
    countryCode: 'MZ',
    countryName: 'Mozambique',
    recipient: 'BRICS AI, EI',
    bankName: 'FNB Mozambique',
    accountNumber: '4829002310001',
    accountType: 'Business current account',
    swift: 'FIRNMZMX',
    referencePrefix: 'BRICSFNBMZ4P8K',
  },
  MOZA: {
    countryCode: 'MZ',
    countryName: 'Mozambique',
    recipient: 'WOLF DIGITAL LDA',
    bankName: 'Moza Banco',
    accountNumber: '000800006256068410128',
    accountType: 'Empresa',
    swift: 'MOZAMZMA',
    referencePrefix: 'BRICSMOZA6Q3N',
  },
  VISTA: {
    countryCode: 'MZ',
    countryName: 'Mozambique',
    recipient: 'BRICS AI EI',
    bankName: 'Vista Bank',
    accountNumber: '1000014687',
    accountType: 'MZN current account',
    swift: 'VSTBMZMA',
    referencePrefix: 'BRICSVISTA5R2M',
  },
  BIM: {
    countryCode: 'MZ',
    countryName: 'Mozambique',
    recipient: 'YGOR OMAR FRANCISCO',
    bankName: 'Millennium BIM',
    accountNumber: '1254815863',
    accountType: 'Current account',
    swift: 'BIMOMZMXXXX',
    referencePrefix: 'BRICSBIM8T4W',
  },
}

export const SOUTH_AFRICA_BANK_ACCOUNTS: Record<'FNB', BankAccountDetails> = {
  FNB: {
    countryCode: 'ZA',
    countryName: 'South Africa',
    recipient: 'BRICS AI (PTY) LTD',
    bankName: 'FNB',
    accountNumber: '63183630649',
    accountType: 'GOLD BUSINESS ACCOUNT',
    swift: 'FIRNZAJJ',
    referencePrefix: 'BRICSFNB7X1Z',
  },
}

export const DEPOSIT_BANK_ACCOUNTS: Record<CountryCode, BankAccountDetails> = {
  MZ: MOZAMBIQUE_BANK_ACCOUNTS.BCI,
  ZA: SOUTH_AFRICA_BANK_ACCOUNTS.FNB,
  ZM: {
    countryCode: 'ZM',
    countryName: 'Zambia',
    recipient: 'GoBankless (FNB)',
    bankName: 'First National Bank',
    accountNumber: '6200  0000  0000',
    accountType: 'Cheque',
    swift: 'FIRNZAJJ',
    referencePrefix: 'GBLSZAMB',
  },
  ZW: {
    countryCode: 'ZW',
    countryName: 'Zimbabwe',
    recipient: 'GoBankless (FNB)',
    bankName: 'First National Bank',
    accountNumber: '6200  0000  0000',
    accountType: 'Cheque',
    swift: 'FIRNZAJJ',
    referencePrefix: 'GBLSZWIM',
  },
  NA: {
    countryCode: 'NA',
    countryName: 'Namibia',
    recipient: 'GoBankless (FNB)',
    bankName: 'First National Bank',
    accountNumber: '6200  0000  0000',
    accountType: 'Cheque',
    swift: 'FIRNZAJJ',
    referencePrefix: 'GBLSNAMI',
  },
  MU: {
    countryCode: 'MU',
    countryName: 'Mauritius',
    recipient: 'GoBankless (FNB)',
    bankName: 'First National Bank',
    accountNumber: '6200  0000  0000',
    accountType: 'Cheque',
    swift: 'FIRNZAJJ',
    referencePrefix: 'GBLSMAUR',
  },
  MW: {
    countryCode: 'MW',
    countryName: 'Malawi',
    recipient: 'GoBankless (FNB)',
    bankName: 'First National Bank',
    accountNumber: '6200  0000  0000',
    accountType: 'Cheque',
    swift: 'FIRNZAJJ',
    referencePrefix: 'GBLSMALA',
  },
  LS: {
    countryCode: 'LS',
    countryName: 'Lesotho',
    recipient: 'GoBankless (FNB)',
    bankName: 'First National Bank',
    accountNumber: '6200  0000  0000',
    accountType: 'Cheque',
    swift: 'FIRNZAJJ',
    referencePrefix: 'GBLSLESO',
  },
  BW: {
    countryCode: 'BW',
    countryName: 'Botswana',
    recipient: 'GoBankless (FNB)',
    bankName: 'First National Bank',
    accountNumber: '6200  0000  0000',
    accountType: 'Cheque',
    swift: 'FIRNZAJJ',
    referencePrefix: 'GBLSBOTS',
  },
}

export const MERCHANT_TOKENS = ['BRICS AI', 'BRICS', 'IMANI', 'ECONOMETRICA', 'LEMON', 'WOLF']

export function getDepositBankDetails(
  countryCode: CountryCode,
  bank?: SelectedBank
): BankAccountDetails {
  if (countryCode === 'MZ' && bank && bank in MOZAMBIQUE_BANK_ACCOUNTS) {
    return MOZAMBIQUE_BANK_ACCOUNTS[bank as MozambiqueBank]
  }
  if (countryCode === 'ZA' && bank === 'FNB') {
    return SOUTH_AFRICA_BANK_ACCOUNTS.FNB
  }
  return DEPOSIT_BANK_ACCOUNTS[countryCode]
}

function textMentions(text: string, resource: NamedResource): boolean {
  const lower = text.toLowerCase()
  if (lower.includes(resource.shortName.toLowerCase()) || lower.includes(resource.name.toLowerCase())) {
    return true
  }
  return resource.aliases.some((alias) => lower.includes(alias))
}

export function routingLabelsForText(text: string): {
  cards: NamedResource[]
  machines: NamedResource[]
} {
  return {
    cards: DEFAULT_CARDS.filter((row) => textMentions(text, row)),
    machines: DEFAULT_MACHINES.filter((row) => textMentions(text, row)),
  }
}
