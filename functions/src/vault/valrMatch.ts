/**
 * Match VALR transfers to a Solana transaction or a bank confirmation.
 * A late or missing match leaves the cycle open.
 */
import { VALR_USDC_DEPOSIT_ADDRESS, type ValrCryptoDeposit, type ValrLedgerTx } from './valrTypes'

export type SolanaUsdcTransfer = {
  signature: string
  sourceOwner: string
  destinationOwner: string
  amountUsdc: number
  confirmed: boolean
}

export function matchUsdcDeposit(params: {
  deposits: ValrCryptoDeposit[]
  chain: SolanaUsdcTransfer | null
  expectedAmountUsdc: number
  depositAddress?: string
}): { matched: boolean; reason?: string; signature?: string } {
  if (!params.chain) return { matched: false, reason: 'Solana transaction missing' }
  if (!params.chain.confirmed) return { matched: false, reason: 'Solana transaction not confirmed' }
  const depositAddress = params.depositAddress || VALR_USDC_DEPOSIT_ADDRESS
  if (!params.chain.sourceOwner) {
    return { matched: false, reason: 'Solana source is missing' }
  }
  if (params.chain.sourceOwner === depositAddress) {
    return { matched: false, reason: 'Solana source is the VALR deposit address' }
  }
  if (params.chain.destinationOwner !== depositAddress) {
    return { matched: false, reason: 'Solana destination is not the VALR deposit address' }
  }
  if (Math.abs(params.chain.amountUsdc - params.expectedAmountUsdc) > 0.000001) {
    return { matched: false, reason: 'Solana amount does not match' }
  }
  const deposit = params.deposits.find(
    (row) =>
      row.transactionHash === params.chain!.signature &&
      row.confirmed &&
      Math.abs(Number(row.amount) - params.expectedAmountUsdc) <= 0.000001
  )
  if (!deposit) return { matched: false, reason: 'VALR deposit missing or unconfirmed' }
  return { matched: true, signature: params.chain.signature }
}

export function matchZarTransfer(params: {
  ledger: ValrLedgerTx[]
  bankConfirmation: string
  amountZar: number
  direction: 'deposit' | 'withdrawal'
}): { matched: boolean; reason?: string; ledgerId?: string } {
  if (!String(params.bankConfirmation || '').trim()) {
    return { matched: false, reason: 'bank confirmation missing' }
  }
  const wanted = params.direction === 'deposit' ? 'FIAT_DEPOSIT' : 'FIAT_WITHDRAWAL'
  const rows = params.ledger.filter((item) => {
    if (item.transactionType?.type !== wanted) return false
    const value = Number(
      params.direction === 'deposit' ? item.creditValue || 0 : item.debitValue || 0
    )
    return Math.abs(value - params.amountZar) <= 0.02
  })
  if (rows.length !== 1) {
    return { matched: false, reason: 'VALR rand transfer missing or unmatched' }
  }
  return { matched: true, ledgerId: rows[0]!.id }
}
