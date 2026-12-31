/**
 * Validated invoice ledger for continuous-demand experiments.
 * Existing corridorSim environments stay unchanged.
 *
 * Time is absolute hours from episode start. Customer payment and float
 * recovery keep their invoice identity across day and cycle boundaries.
 */

export type InvoiceClass =
  | 'refused'
  | 'queued'
  | 'unfunded'
  | 'on-time'
  | 'late'
  | 'outstanding'
  | 'failed'
  | 'censored'

export type LedgerInvoice = {
  id: string
  amount: number
  arriveAt: number
  deadlineAt: number
  acceptedAt: number | null
  refused: boolean
  funded: number
  settled: number
  customerPaidAt: number | null
  recoveredAt: number | null
  pathId: string | null
  bankDeclined: number
  recoveredAmount?: number
}

export type PaymentEvent = {
  at: number
  invoiceId: string
  amount: number
  pathId: string
}

export type RecoveryEvent = {
  at: number
  invoiceId: string
  amount: number
}

export type DemandScore = {
  presented: number
  accepted: number
  refused: number
  queued: number
  funded: number
  declinedCapacity: number
  onTime: number
  late: number
  outstanding: number
  failed: number
  censored: number
  unfunded: number
  capitalHours: number
  idleCapital: number
  reuse: number
}

export function absHour(cycle: number, hour: number): number {
  return cycle * 24 + hour
}

export function splitAbs(at: number): { cycle: number; hour: number } {
  const cycle = Math.floor(at / 24)
  return { cycle, hour: at - cycle * 24 }
}

export function classifyInvoice(invoice: LedgerInvoice, horizon: number): InvoiceClass {
  if (invoice.refused) return 'refused'
  if (invoice.acceptedAt == null) {
    return horizon + 1e-9 >= invoice.arriveAt ? 'queued' : 'queued'
  }
  const funded = invoice.funded + 1e-9 >= invoice.amount
  if (!funded) {
    if (horizon + 1e-9 >= invoice.deadlineAt) return 'unfunded'
    return 'outstanding'
  }
  if (invoice.customerPaidAt != null) {
    return invoice.customerPaidAt <= invoice.deadlineAt + 1e-9 ? 'on-time' : 'late'
  }
  if (horizon + 1e-9 < invoice.deadlineAt) return 'outstanding'
  return 'failed'
}

export function scoreLedger(
  invoices: LedgerInvoice[],
  horizon: number,
  extras?: Partial<DemandScore>,
  options?: { fullInvoice?: boolean }
): DemandScore {
  const score: DemandScore = {
    presented: 0,
    accepted: 0,
    refused: 0,
    queued: 0,
    funded: 0,
    declinedCapacity: 0,
    onTime: 0,
    late: 0,
    outstanding: 0,
    failed: 0,
    censored: 0,
    unfunded: 0,
    capitalHours: extras?.capitalHours ?? 0,
    idleCapital: extras?.idleCapital ?? 0,
    reuse: extras?.reuse ?? 0,
  }
  for (const invoice of invoices) {
    if (invoice.arriveAt > horizon + 1e-9) continue
    score.presented += invoice.amount
    const kind = classifyInvoice(invoice, horizon)
    if (kind === 'refused') {
      score.refused += invoice.amount
      continue
    }
    if (invoice.acceptedAt == null) {
      score.queued += invoice.amount
      continue
    }
    score.accepted += invoice.amount
    score.funded += invoice.funded
    const unfunded = Math.max(0, invoice.amount - invoice.funded)
    score.unfunded += unfunded
    score.declinedCapacity += unfunded
    if (invoice.settled > 0 && invoice.customerPaidAt != null) {
      const complete = invoice.settled + 1e-9 >= invoice.amount && invoice.funded + 1e-9 >= invoice.amount
      const credit = options?.fullInvoice ? (complete ? invoice.amount : 0) : invoice.settled
      if (invoice.customerPaidAt <= invoice.deadlineAt + 1e-9) score.onTime += credit
      else score.late += options?.fullInvoice ? (complete ? invoice.amount : 0) : invoice.settled
    }
    const unsettledFunded = Math.max(0, invoice.funded - invoice.settled)
    if (unsettledFunded > 1e-9) {
      if (horizon + 1e-9 < invoice.deadlineAt) score.outstanding += unsettledFunded
      else score.failed += unsettledFunded
    }
    if (unfunded > 1e-9 && horizon + 1e-9 < invoice.deadlineAt) score.outstanding += unfunded
  }
  return score
}

export function reconcileDemand(score: DemandScore): { ok: boolean; presented: number; parts: number; gap: number } {
  const parts = score.accepted + score.refused + score.queued
  const gap = score.presented - parts
  return { ok: Math.abs(gap) < 1e-6, presented: score.presented, parts, gap }
}

export function applyDueEvents(input: {
  now: number
  invoices: Map<string, LedgerInvoice>
  payments: PaymentEvent[]
  recoveries: RecoveryEvent[]
  liquid: number
  latestPayment?: boolean
  partRecovery?: boolean
}): { liquid: number; reuse: number } {
  let liquid = input.liquid
  let reuse = 0
  for (const payment of input.payments) {
    if (payment.amount <= 0 || payment.at > input.now + 1e-9) continue
    const invoice = input.invoices.get(payment.invoiceId)
    if (!invoice) continue
    invoice.settled += payment.amount
    invoice.customerPaidAt = input.latestPayment
      ? Math.max(invoice.customerPaidAt ?? 0, payment.at)
      : payment.at
    payment.amount = 0
  }
  for (const recovery of input.recoveries) {
    if (recovery.amount <= 0 || recovery.at > input.now + 1e-9) continue
    liquid += recovery.amount
    reuse += recovery.amount
    const invoice = input.invoices.get(recovery.invoiceId)
    if (invoice) {
      if (input.partRecovery) {
        invoice.recoveredAmount = (invoice.recoveredAmount ?? 0) + recovery.amount
        if (invoice.recoveredAmount + 1e-9 >= invoice.funded && invoice.funded > 0) {
          invoice.recoveredAt = recovery.at
        }
      } else {
        invoice.recoveredAt = recovery.at
      }
    }
    recovery.amount = 0
  }
  return { liquid, reuse }
}

/** Deterministic operating rule used by the classification tests. */
export function classifyDeterministicCase(input: {
  arriveAt: number
  acceptAt: number
  customerHours: number
  recoveryHours: number
  deadlineAt: number
  horizon: number
}): InvoiceClass {
  const invoice: LedgerInvoice = {
    id: 'det',
    amount: 10,
    arriveAt: input.arriveAt,
    deadlineAt: input.deadlineAt,
    acceptedAt: input.acceptAt,
    refused: false,
    funded: 10,
    settled: 0,
    customerPaidAt: null,
    recoveredAt: null,
    pathId: 'path',
    bankDeclined: 0,
  }
  const paidAt = input.acceptAt + input.customerHours
  const recoveredAt = input.acceptAt + input.recoveryHours
  if (paidAt <= input.horizon + 1e-9) {
    invoice.settled = 10
    invoice.customerPaidAt = paidAt
  }
  if (recoveredAt <= input.horizon + 1e-9) invoice.recoveredAt = recoveredAt
  if (invoice.customerPaidAt == null && input.horizon + 1e-9 < paidAt && input.horizon + 1e-9 < input.deadlineAt) {
    return 'outstanding'
  }
  if (invoice.customerPaidAt == null && input.horizon + 1e-9 < paidAt && input.horizon + 1e-9 >= input.deadlineAt) {
    return 'censored'
  }
  return classifyInvoice(invoice, input.horizon)
}
