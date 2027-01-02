export type TreasurySnapshot = {
  heldOnSolana: number | null
  outFundingPayments: number | null
  owedToProviders: number | null
}

export type TreasuryView =
  | { kind: 'error' }
  | { kind: 'empty' }
  | { kind: 'covered' | 'short'; heldOnSolana: number; outFundingPayments: number; owedToProviders: number }

function readable(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

export function treasuryView(snapshot: TreasurySnapshot): TreasuryView {
  if (
    !readable(snapshot.heldOnSolana) ||
    !readable(snapshot.outFundingPayments) ||
    !readable(snapshot.owedToProviders)
  ) {
    return { kind: 'error' }
  }
  if (snapshot.owedToProviders === 0) return { kind: 'empty' }
  const covered = snapshot.heldOnSolana + snapshot.outFundingPayments >= snapshot.owedToProviders
  return {
    kind: covered ? 'covered' : 'short',
    heldOnSolana: snapshot.heldOnSolana,
    outFundingPayments: snapshot.outFundingPayments,
    owedToProviders: snapshot.owedToProviders,
  }
}

export function formatUsdc(value: number, digits = 2): string {
  return value.toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).replace(/,/g, ' ')
}

export function formatSnapshotTime(atMs: number | null | undefined): string | null {
  if (!atMs || !Number.isFinite(atMs)) return null
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Johannesburg',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date(atMs))
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value || ''
  return `${get('day')} ${get('month')} ${get('year')}, ${get('hour')}:${get('minute')}`
}
