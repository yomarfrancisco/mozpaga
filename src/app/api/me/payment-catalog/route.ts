import { NextRequest, NextResponse } from 'next/server'
import { getDb } from '@/lib/firebase-admin'
import { isNextResponse, requireUser } from '@/lib/server/requireUser'
import { isPaymentCatalogAdmin } from '@/lib/server/adminUids'
import {
  DEFAULT_CARDS,
  DEFAULT_FORBIDDEN_PAIRS,
  DEFAULT_MACHINES,
  DEPOSIT_BANK_ACCOUNTS,
  FUND_MZN_ACCOUNTS,
  MERCHANT_TOKENS,
  MOZAMBIQUE_BANK_ACCOUNTS,
  SOUTH_AFRICA_BANK_ACCOUNTS,
  routingLabelsForText,
  type NamedResource,
  type SelectedBank,
} from '@/lib/server/paymentCatalog'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function uniqueResources(rows: NamedResource[]): NamedResource[] {
  const seen = new Set<number>()
  const out: NamedResource[] = []
  for (const row of rows) {
    if (seen.has(row.id)) continue
    seen.add(row.id)
    out.push(row)
  }
  return out
}

function activityText(data: Record<string, unknown>): string {
  return [data.title, data.body, data.deskSentence, data.dropdownBody]
    .filter((value) => typeof value === 'string')
    .join('\n')
}

export async function GET(request: NextRequest) {
  const auth = await requireUser(request)
  if (isNextResponse(auth)) return auth

  const db = getDb()
  const admin = isPaymentCatalogAdmin(auth.uid)
  const userRef = db.collection('users').doc(auth.uid)
  const [userSnap, activitySnap, proofSnap] = await Promise.all([
    userRef.get(),
    userRef.collection('activityEvents').limit(200).get(),
    userRef.collection('depositProofs').limit(20).get(),
  ])

  const userData = (userSnap.data() || {}) as Record<string, unknown>
  const texts = activitySnap.docs.map((doc) => activityText((doc.data() || {}) as Record<string, unknown>))
  const blob = texts.join('\n')
  const mentioned = routingLabelsForText(blob)
  const hasRouting = mentioned.cards.length > 0 || mentioned.machines.length > 0 || /card\s+\d+/i.test(blob)

  const cycle = userData.depositBankCycle as
    | Record<string, { assignedBank?: SelectedBank }>
    | undefined
  const assignedMz = cycle?.MZ?.assignedBank
  const assignedZa = cycle?.ZA?.assignedBank
  const hasDeposit =
    Boolean(assignedMz || assignedZa) ||
    !proofSnap.empty ||
    activitySnap.docs.some((doc) => {
      const kind = String(doc.data()?.kind || '')
      return kind.startsWith('DEPOSIT_')
    })

  const cards = admin ? DEFAULT_CARDS : mentioned.cards
  const machines = admin ? DEFAULT_MACHINES : mentioned.machines

  const mozambiqueBanks: Partial<typeof MOZAMBIQUE_BANK_ACCOUNTS> = {}
  if (admin) {
    Object.assign(mozambiqueBanks, MOZAMBIQUE_BANK_ACCOUNTS)
  } else if (assignedMz && assignedMz in MOZAMBIQUE_BANK_ACCOUNTS) {
    mozambiqueBanks[assignedMz as keyof typeof MOZAMBIQUE_BANK_ACCOUNTS] =
      MOZAMBIQUE_BANK_ACCOUNTS[assignedMz as keyof typeof MOZAMBIQUE_BANK_ACCOUNTS]
  }

  const southAfricaBanks: Partial<typeof SOUTH_AFRICA_BANK_ACCOUNTS> = {}
  if (admin || assignedZa === 'FNB') {
    southAfricaBanks.FNB = SOUTH_AFRICA_BANK_ACCOUNTS.FNB
  }

  return NextResponse.json({
    fundAccounts: FUND_MZN_ACCOUNTS,
    cards: uniqueResources(cards),
    machines: uniqueResources(machines),
    forbiddenPairs: admin ? DEFAULT_FORBIDDEN_PAIRS : [],
    merchantTokens: hasRouting || admin ? MERCHANT_TOKENS : [],
    mozambiqueBanks: hasDeposit || admin ? mozambiqueBanks : {},
    southAfricaBanks: hasDeposit || admin ? southAfricaBanks : {},
    depositBanks: hasDeposit || admin ? DEPOSIT_BANK_ACCOUNTS : {},
  })
}
