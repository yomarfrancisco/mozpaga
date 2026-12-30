/**
 * Where the payout form gets its details, and when a payout must wait.
 * A saved account that already matches is not asked again.
 * An account already paid for this client goes straight through.
 */
import { oneClearAccount, type InvoiceRead } from './invoiceRead'

export type PayoutAccount = {
  bankName: string
  accountNumber: string
  accountHolderName: string
}

export function digits(value: string): string {
  return String(value || '').replace(/\D/g, '')
}

export function formPrefillFromInvoices(reads: InvoiceRead[]): PayoutAccount | null {
  const clear = oneClearAccount(reads)
  if (!clear?.accountNumber) return null
  return {
    bankName: clear.bankName || '',
    accountNumber: clear.accountNumber,
    accountHolderName: clear.accountHolderName || clear.supplierName || '',
  }
}

export function savedAccountMatches(
  saved: PayoutAccount | null,
  prefill: PayoutAccount | null
): boolean {
  if (!saved || !prefill) return false
  return digits(saved.accountNumber) === digits(prefill.accountNumber)
}

export function payoutHoldReason(input: {
  chosen: PayoutAccount
  invoiceReads: InvoiceRead[]
  previouslyPaidAccounts: string[]
}): 'not_on_invoice' | 'first_time' | null {
  const chosen = digits(input.chosen.accountNumber)
  const paid = input.previouslyPaidAccounts.map(digits)
  if (paid.includes(chosen)) return null
  const onInvoice = input.invoiceReads.some((row) => digits(row.accountNumber || '') === chosen)
  if (!onInvoice) return 'not_on_invoice'
  return 'first_time'
}

export function invoiceCoversAmount(reads: InvoiceRead[], amountZar: number): boolean {
  const total = reads.reduce((sum, row) => sum + (row.totalZar || 0), 0)
  return amountZar > 0 && total + 0.5 >= amountZar
}

export function duplicateInvoiceNumber(
  invoiceNumber: string | null,
  seen: string[]
): boolean {
  const key = String(invoiceNumber || '').trim().toUpperCase()
  if (!key) return false
  return seen.map((row) => row.trim().toUpperCase()).includes(key)
}
