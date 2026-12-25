import type { ActivityItem } from '@/store/activity'
import {
  getFundMznAccounts,
  indexForFundAccountNumber,
} from '@/lib/notifications/fundMznAccounts'
import { MZN_PER_ZAR, sellMznPerZar, zarToMzn } from '@/lib/mznZar'
import {
  formatDeskMajorMzn,
  formatDeskMinorZar,
  formatDeskRateMtPerZar,
} from '@/lib/desk/deskMoneyFormat'

export type FundIntroLocale = 'en' | 'pt'

const NBSP = '\u00a0'

export type FundIntroCopyOpts = {
  bankFull?: string
  sellMznPerZar?: number | null
  instantCapZar?: number
  /** True when we can claim this inbound is the fastest among options. */
  claimFastest?: boolean
}

function resolveWireAmounts(
  item: ActivityItem,
  sellMznPerZarProp: number | null
): { zar: number; mzn: number } {
  const liveSell =
    typeof sellMznPerZarProp === 'number' && sellMznPerZarProp > 0
      ? sellMznPerZar(sellMznPerZarProp)
      : sellMznPerZar(MZN_PER_ZAR)
  const zar =
    typeof item.fundTargetZar === 'number' && item.fundTargetZar > 0
      ? item.fundTargetZar
      : typeof item.amount?.value === 'number'
        ? item.amount.value
        : 0
  const mzn =
    typeof item.fundTargetMzn === 'number' && item.fundTargetMzn > 0
      ? item.fundTargetMzn
      : zarToMzn(zar, liveSell)
  return { zar, mzn }
}

function resolveLiveSell(sellMznPerZarProp?: number | null): number {
  return typeof sellMznPerZarProp === 'number' && sellMznPerZarProp > 0
    ? sellMznPerZar(sellMznPerZarProp)
    : sellMznPerZar(MZN_PER_ZAR)
}

/** The part of a pay-in paid straight away (matches the backend immediate cap). */
export const IMMEDIATE_PAYOUT_ZAR = 10_000

/** Instant cap as board 51.1: "R10 000" with non-breaking spaces. */
export function formatFundIntroInstantCap(zar = IMMEDIATE_PAYOUT_ZAR): string {
  const n = Math.round(Math.max(0, Number(zar) || 0))
  const grouped = String(n).replace(/\B(?=(\d{3})+(?!\d))/g, NBSP)
  return `R${grouped}`
}

export function fundIntroTitle(
  locale: FundIntroLocale,
  item?: ActivityItem,
  opts?: FundIntroCopyOpts
): string {
  if (item?.routingAction === 'fund_wire') {
    const { mzn } = resolveWireAmounts(item, opts?.sellMznPerZar ?? null)
    if (mzn > 0) {
      return locale === 'pt'
        ? `Envie ${formatDeskMajorMzn(mzn)}.`
        : `Send ${formatDeskMajorMzn(mzn)}.`
    }
  }
  const accounts = getFundMznAccounts()
  const bank =
    opts?.bankFull ||
    accounts[indexForFundAccountNumber(item?.fundAccountNumber)]?.bankFull ||
    accounts[0]?.bankFull ||
    ''
  if (!bank) return locale === 'pt' ? 'Envie MZN.' : 'Send MZN.'
  return locale === 'pt' ? `Envie MZN para ${bank}.` : `Send MZN to ${bank}.`
}

export function fundIntroLine(
  locale: FundIntroLocale,
  item?: ActivityItem,
  opts?: FundIntroCopyOpts
): string {
  if (item?.routingAction === 'fund_wire') {
    const { zar } = resolveWireAmounts(item, opts?.sellMznPerZar ?? null)
    if (zar > 0) {
      return locale === 'pt'
        ? `Recebe cerca de ${formatDeskMinorZar(zar)}.`
        : `You get about ${formatDeskMinorZar(zar)}.`
    }
  }

  const rate = formatDeskRateMtPerZar(resolveLiveSell(opts?.sellMznPerZar))
  const cap = formatFundIntroInstantCap(opts?.instantCapZar ?? IMMEDIATE_PAYOUT_ZAR)
  const claimFastest =
    typeof opts?.claimFastest === 'boolean'
      ? opts.claimFastest
      : getFundMznAccounts().length > 1
  const restEn = `${cap} is instant; the rest follows in parts, at fixed times.`
  const restPt = `${cap} é instantâneo; o resto segue em partes, a horas fixas.`

  if (locale === 'pt') {
    return claimFastest
      ? `A via mais rápida hoje, a ${rate}. ${restPt}`
      : `Taxa de hoje ${rate}. ${restPt}`
  }
  return claimFastest
    ? `Fastest way in today, at ${rate}. ${restEn}`
    : `Today's rate ${rate}. ${restEn}`
}

export function fundIntroPrimaryLabel(locale: FundIntroLocale, watching: boolean): string {
  if (locale === 'pt') return watching ? 'A acompanhar a transferência' : 'Já enviei'
  return watching ? 'Watching for your transfer' : "I've sent it"
}

/** Shared by FundMznIntroCard wire amounts. */
export { resolveWireAmounts }
