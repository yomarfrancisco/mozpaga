import {
  deskExamples,
  payoutRulesExample,
  vaultExamples,
} from '../docs/agentApiFixtures'

export const SANDBOX_CODE = 'SANDBOX'
export const SANDBOX_API_KEY = 'sandbox_demo'
export const SANDBOX_PAYMENT_REFERENCE = 'SANDBOX-REF'
export const SANDBOX_DONE_REFERENCE = 'SANDBOX-DONE'
export const SANDBOX_PROOF_ID = 'SANDBOX-PROOF-1'
export const SANDBOX_DONE_PROOF_ID = 'SANDBOX-PROOF-DONE'

const PROOF_NOTE =
  'Published proofs use the same public fields as GET /api/public/payout-proof. Unpublished means the part is paid and no public proof record exists yet. get_payments does not return a proof identifier. If more than one journey shares this paymentReference, read journeys[] rather than parts[].'

const sandboxAccount = {
  id: 'SANDBOX',
  bankShort: 'BANK',
  bankFull: 'Example Bank',
  recipient: 'SANDBOX RECIPIENT',
  accountNumber: 'SANDBOX_ACCOUNT',
}

const paidSlot = {
  id: 'sandbox-journey-imm',
  kind: 'immediate',
  status: 'paid',
  amountZar: 10000,
  paidZar: 10000,
  atMs: 1797426000000,
  atLabel: 'Wed 16 Dec 15:00 SAST',
  paidAtMs: 1797426600000,
  paidAtLabel: 'Wed 16 Dec 15:10 SAST',
}

const movedSlot = {
  id: 'sandbox-journey-s1',
  kind: 'slot',
  status: 'moved',
  amountZar: 7000,
  paidZar: 0,
  atMs: 1797505200000,
  atLabel: 'Thu 17 Dec 13:00 SAST',
  paidAtMs: null,
  paidAtLabel: null,
}

const plannedSlot = {
  id: 'sandbox-journey-s2',
  kind: 'slot',
  status: 'planned',
  amountZar: 5000,
  paidZar: 0,
  atMs: 1797512400000,
  atLabel: 'Thu 17 Dec 15:00 SAST',
  paidAtMs: null,
  paidAtLabel: null,
}

export const sandboxPartialJourney = {
  journeyId: 'SANDBOX-JOURNEY-1',
  paymentReference: SANDBOX_PAYMENT_REFERENCE,
  acceptedAtMs: 1797422400000,
  acceptedAtLabel: 'Wed 16 Dec 14:00 SAST',
  mznAccepted: 93500,
  sellRate: 4.25,
  totalZar: 22000,
  immediateZar: 10000,
  paidZar: 10000,
  remainingZar: 12000,
  complete: false,
  nextLandingAtMs: 1797505200000,
  nextLandingLabel: 'Thu 17 Dec 13:00 SAST',
  payoutBankTag: 'ABSA',
  slots: [paidSlot, movedSlot, plannedSlot],
}

export const sandboxDoneJourney = {
  journeyId: 'SANDBOX-JOURNEY-DONE',
  paymentReference: SANDBOX_DONE_REFERENCE,
  acceptedAtMs: 1797422400000,
  acceptedAtLabel: 'Wed 16 Dec 14:00 SAST',
  mznAccepted: 42500,
  sellRate: 4.25,
  totalZar: 10000,
  immediateZar: 10000,
  paidZar: 10000,
  remainingZar: 0,
  complete: true,
  nextLandingAtMs: null,
  nextLandingLabel: null,
  payoutBankTag: 'ABSA',
  slots: [
    {
      ...paidSlot,
      id: 'sandbox-done-imm',
    },
  ],
}

/** Recorded sandbox history used only by get_events. get_payments stays the current snapshot. */
export const sandboxEventJourneys = [
  {
    ...sandboxPartialJourney,
    slots: sandboxPartialJourney.slots.map((slot) =>
      slot.id === 'sandbox-journey-s1'
        ? {
            ...slot,
            moves: [
              {
                eventId: 'sandbox-move-1',
                fromMs: 1797498000000,
                toMs: 1797505200000,
                atMs: 1797501600000,
              },
            ],
          }
        : slot,
    ),
  },
  {
    ...sandboxDoneJourney,
    completedAtMs: 1797426600000,
  },
]

function publicProof(params: {
  id: string
  documentNo: string
  paymentReference: string
  payinId: string
  partNo: number
  partTotal: number
  amountZar: number
}) {
  return {
    id: params.id,
    documentNo: params.documentNo,
    statusLabel: 'Paid',
    payoutAmountLabel:
      params.amountZar === 10000 ? 'R 10 000.00' : params.amountZar === 7000 ? 'R 7 000.00' : 'R 5 000.00',
    payoutAmountZar: params.amountZar,
    beneficiaryName: 'EXAMPLE HOLDER',
    payoutBankName: 'Example Bank',
    payoutAccountLast4: '1234',
    paidAtLabel: 'Wed 16 Dec · 15:10',
    paymentReference: params.paymentReference,
    payinId: params.payinId,
    partNo: params.partNo,
    partTotal: params.partTotal,
    issuedAtMs: 1797426600000,
  }
}

const partialProof = publicProof({
  id: SANDBOX_PROOF_ID,
  documentNo: 'POP-SANDBOX',
  paymentReference: SANDBOX_PAYMENT_REFERENCE,
  payinId: 'SANDBOX-PAYIN',
  partNo: 1,
  partTotal: 3,
  amountZar: 10000,
})

const doneProof = publicProof({
  id: SANDBOX_DONE_PROOF_ID,
  documentNo: 'POP-SANDBOX-DONE',
  paymentReference: SANDBOX_DONE_REFERENCE,
  payinId: 'SANDBOX-PAYIN-DONE',
  partNo: 1,
  partTotal: 1,
  amountZar: 10000,
})

export const sandboxProofs: Record<string, typeof partialProof> = {
  [SANDBOX_PROOF_ID]: partialProof,
  [SANDBOX_DONE_PROOF_ID]: doneProof,
}

type ProofPartStatus = 'published' | 'unpublished' | 'not_paid' | 'delayed'
type ProofLookupStatus = ProofPartStatus | 'partial' | 'not_found'

function slotFullyPaid(slot: { status: string; amountZar: number; paidZar: number } | undefined): boolean {
  if (!slot) return false
  if (slot.status === 'paid') return true
  return slot.amountZar > 0 && slot.paidZar >= slot.amountZar
}

function overallStatus(parts: Array<{ proofStatus: ProofPartStatus }>): ProofLookupStatus {
  if (!parts.length) return 'not_found'
  const published = parts.filter((part) => part.proofStatus === 'published').length
  const unpublished = parts.filter((part) => part.proofStatus === 'unpublished').length
  const delayed = parts.filter((part) => part.proofStatus === 'delayed').length
  const notPaid = parts.filter((part) => part.proofStatus === 'not_paid').length
  if (published === parts.length) return 'published'
  if (published > 0) return 'partial'
  if (unpublished > 0 && delayed === 0 && notPaid === 0) return 'unpublished'
  if (unpublished > 0) return 'partial'
  if (delayed > 0 && notPaid === 0) return 'delayed'
  if (delayed > 0) return 'partial'
  return 'not_paid'
}

type SandboxJourney = typeof sandboxPartialJourney | typeof sandboxDoneJourney

function partsForJourney(
  journey: SandboxJourney,
  proofs: Array<typeof partialProof>,
  requestedPart: number | null,
) {
  const slots = journey.slots
  const parts = []
  for (let index = 0; index < slots.length; index += 1) {
    const partNo = index + 1
    if (requestedPart != null && partNo !== requestedPart) continue
    const slot = slots[index]
    const proofRow = proofs.find((proof) => proof.partNo === partNo) || null
    const paid = slotFullyPaid(slot) || Boolean(proofRow)
    let proofStatus: ProofPartStatus = 'not_paid'
    if (proofRow) proofStatus = 'published'
    else if (paid) proofStatus = 'unpublished'
    else if (slot.status === 'due' || slot.status === 'moved') proofStatus = 'delayed'
    parts.push({
      partNo,
      partTotal: slots.length,
      slotStatus: slot.status,
      amountZar: slot.amountZar,
      paidZar: slot.paidZar,
      proofStatus,
      proof: proofRow,
    })
  }
  return parts
}

export const sandboxDesk = {
  pair: {
    ok: true,
    api_key: SANDBOX_API_KEY,
    agent_name: 'Sandbox',
    scopes: ['corridor.read', 'vault.allocate'],
    desk_mandate: deskExamples.pair.desk_mandate,
    vault_mandate: {
      maxAllocationUsdc: 5000,
      maxCommitmentHours: 48,
      corridors: ['MZN_ZAR'],
      redeemToWallet: null,
      minReturnPct: 2.5,
    },
    mcp_server: 'https://www.mozpaga.xyz/api/sandbox/mcp',
    desk_rest: 'https://www.mozpaga.xyz/api/sandbox/desk',
    vault_rest: 'https://www.mozpaga.xyz/api/sandbox/vault/rest/v1',
    note: 'Sandbox key. Synthetic data only. No live pay-in, payout, or vault transfer. Sandbox pairing includes vault.allocate so capital reads work without a wallet signature.',
  },
  get_rates: {
    ...deskExamples.get_rates,
    payInAccounts: [sandboxAccount],
    note: 'Sandbox sell quote. Synthetic values. Not the live corridor rate.',
  },
  get_payments: {
    ...deskExamples.get_payments,
    paymentReference: SANDBOX_PAYMENT_REFERENCE,
    fundAccountNumber: 'SANDBOX_ACCOUNT',
    fundBankShort: 'BANK',
    payInAccounts: [sandboxAccount],
    payoutRules: payoutRulesExample,
    journeys: [sandboxPartialJourney, sandboxDoneJourney],
    thisPayment: sandboxPartialJourney,
    lastPayIn: {
      routingAction: 'mzn_received',
      amountValue: 93500,
      amountCurrency: 'MZN',
      createdAtMs: 1797422400000,
      title: 'Pay-in received',
      body: null,
    },
    note: 'Sandbox journeys. Match paymentReference. lastPayIn has no paymentReference. SANDBOX-REF is the current snapshot: first part paid, remainder moved then planned. Follow the recorded routing replay at GET /api/sandbox/scenario.',
  },
  get_linked_banks: {
    ok: true,
    banks: [
      {
        linkedBankId: 'SANDBOX_BANK',
        bankName: 'Example Bank',
        accountLast4: '1234',
        status: 'verified',
      },
    ],
  },
  get_mandate: {
    ok: true,
    mandate: deskExamples.pair.desk_mandate,
    desk_mandate: deskExamples.pair.desk_mandate,
    vault_mandate: {
      maxAllocationUsdc: 5000,
      maxCommitmentHours: 48,
      corridors: ['MZN_ZAR'],
      redeemToWallet: null,
      minReturnPct: 2.5,
    },
    scopes: ['corridor.read', 'vault.allocate'],
    status: 'active',
    name: 'Sandbox',
    authMode: 'sandbox',
    note: 'Sandbox pairing. Payouts disabled. No live capital.',
  },
}

export function sandboxProofLookup(paymentReference: string, partNo: number | null) {
  const journey =
    paymentReference === SANDBOX_DONE_REFERENCE
      ? sandboxDoneJourney
      : paymentReference === SANDBOX_PAYMENT_REFERENCE
        ? sandboxPartialJourney
        : null
  const proofs = Object.values(sandboxProofs).filter((proof) => proof.paymentReference === paymentReference)

  if (!journey && !proofs.length) {
    return {
      ok: true,
      paymentReference,
      partNo,
      status: 'not_found',
      journeyCount: 0,
      parts: [],
      journeys: [],
      note: PROOF_NOTE,
    }
  }

  const activeJourney = journey || sandboxPartialJourney
  const parts = partsForJourney(activeJourney, proofs, partNo)
  if (partNo != null && !parts.length) {
    return {
      ok: true,
      paymentReference,
      partNo,
      status: 'not_found',
      journeyCount: journey ? 1 : 0,
      parts: [],
      journeys: [],
      note: PROOF_NOTE,
    }
  }

  const status = overallStatus(parts)
  return {
    ok: true,
    paymentReference,
    partNo,
    status,
    journeyCount: 1,
    parts,
    journeys: [
      {
        journeyId: activeJourney.journeyId,
        acceptedAtMs: activeJourney.acceptedAtMs,
        acceptedAtLabel: activeJourney.acceptedAtLabel,
        complete: activeJourney.complete,
        status,
        parts,
      },
    ],
    note: PROOF_NOTE,
  }
}

export const sandboxVault: Record<string, unknown> = {
  mandate: {
    ok: true,
    sandbox: true,
    mandate: sandboxDesk.get_mandate.vault_mandate,
    note: 'Sandbox vault mandate. No live USDC.',
  },
  'cycle-risk': {
    ...vaultExamples.get_cycle_risk,
    ok: true,
    sandbox: true,
    cycles: [
      {
        ...vaultExamples.get_cycle_risk.cycles[0],
        filledUsdc: 1500,
        demandUsdc: 2000,
        capitalDeployed: true,
      },
    ],
    indicators: {
      ...vaultExamples.get_cycle_risk.indicators,
      remainingDemandUsdc: {
        ...vaultExamples.get_cycle_risk.indicators.remainingDemandUsdc,
        value: 500,
      },
      vaultUtilisationPct: {
        ...vaultExamples.get_cycle_risk.indicators.vaultUtilisationPct,
        value: 80,
        status: 'observed',
        kind: 'observed',
      },
    },
  },
  capacity: {
    ...vaultExamples.get_capacity,
    sandbox: true,
    note: 'Sandbox capacity. Residual USDC demand is synthetic. Bank liquidity and proprietary float are not vault balances.',
  },
  position: {
    ...vaultExamples.get_position,
    sandbox: true,
  },
  terms: {
    ...vaultExamples.get_terms,
    sandbox: true,
  },
  cycles: {
    ...vaultExamples.get_cycle_history,
    sandbox: true,
  },
  statement: {
    ...vaultExamples.get_cycle_statement,
    sandbox: true,
  },
  proof: {
    ...vaultExamples.get_cycle_statement_proof,
    sandbox: true,
  },
  commitments: {
    ...vaultExamples.get_cycle_commitments,
    sandbox: true,
  },
  opportunity: {
    ...vaultExamples.get_opportunity,
    sandbox: true,
  },
}
