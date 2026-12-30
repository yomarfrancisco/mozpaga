/**
 * Join capital-recovery time and customer-settlement time for one payment.
 * floatFree is when working float is reusable. customerPaid is when the beneficiary is paid.
 */
import type { RouteEvidence } from '../belief/types'
import type { JoinedPayment } from './learn'

export type CustomerPayoutClock = {
  eventId?: string | null
  deskPaymentId?: string | null
  paymentReference?: string | null
  clocks?: {
    customerPaid?: { at?: string | null; source?: string | null }
  }
}

export type JoinedPaymentClocks = {
  paymentId: string
  capitalRecoveryHours: number | null
  customerSettlementHours: number | null
  clocksJoined: boolean
  clocksCoincide: boolean | null
  customerPaidAt: string | null
  floatFreeAt: string | null
}

function hoursBetween(start: string | null | undefined, end: string | null | undefined): number | null {
  if (!start || !end) return null
  const a = Date.parse(start)
  const b = Date.parse(end)
  if (!Number.isFinite(a) || !Number.isFinite(b) || b < a) return null
  return (b - a) / 3_600_000
}

function bankStartAt(payment: JoinedPayment): string | null {
  const row = payment.bankStart || payment.start
  if (row?.clocks?.bankInstructed?.source === 'bank_stated') return row.clocks.bankInstructed.at
  if (row?.clocks?.accepted?.source === 'bank_stated') return row.clocks.accepted.at
  return null
}

export function matchCustomerPayoutClock(
  payment: JoinedPayment,
  payouts: CustomerPayoutClock[]
): CustomerPayoutClock | null {
  const refs = new Set(
    [payment.paymentId, payment.start?.pagaCode, payment.finish?.pagaCode, payment.bankStart?.pagaCode]
      .map((value) => String(value || '').trim())
      .filter(Boolean)
  )
  return (
    payouts.find((row) => refs.has(String(row.deskPaymentId || '').trim())) ||
    payouts.find((row) => refs.has(String(row.paymentReference || '').trim())) ||
    payouts.find((row) => refs.has(String(row.eventId || '').trim())) ||
    null
  )
}

export function joinPaymentClocks(payment: JoinedPayment, payouts: CustomerPayoutClock[] = []): JoinedPaymentClocks {
  const start = bankStartAt(payment)
  const floatFreeAt =
    payment.finish?.clocks?.floatFree?.source === 'bank_stated' ? payment.finish.clocks.floatFree.at : null
  const payout = matchCustomerPayoutClock(payment, payouts)
  const customerPaidAt = payout?.clocks?.customerPaid?.at || payment.finish?.clocks?.customerPaid?.at || null
  const capitalRecoveryHours = hoursBetween(start, floatFreeAt)
  const customerSettlementHours = hoursBetween(start, customerPaidAt)
  const clocksJoined = capitalRecoveryHours != null && customerSettlementHours != null
  return {
    paymentId: payment.paymentId,
    capitalRecoveryHours,
    customerSettlementHours,
    clocksJoined,
    clocksCoincide: clocksJoined ? Math.abs((capitalRecoveryHours || 0) - (customerSettlementHours || 0)) < 1 / 60 : null,
    customerPaidAt,
    floatFreeAt,
  }
}

export function payoutClockFromEvidence(row: RouteEvidence): CustomerPayoutClock {
  return {
    eventId: row.observationId,
    deskPaymentId: row.economicPaymentId,
    paymentReference: row.pagaCode || null,
    clocks: { customerPaid: row.clocks?.customerPaid },
  }
}
