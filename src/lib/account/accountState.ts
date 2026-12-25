import type { ActivityItem } from '@/store/activity'
import type { VaultPosition } from '@/store/vault'
import { formatPhoneDisplay } from '@/lib/phone/formatPhoneDisplay'
import type { AppLanguage } from '@/store/useAppLanguage'

const MONTHS_EN = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]
const MONTHS_PT = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
]

export function joinedLabel(creationTime: string | undefined, language: AppLanguage): string {
  const at = Date.parse(creationTime || '')
  if (!Number.isFinite(at)) return language === 'pt' ? 'Entrou' : 'Joined'
  const date = new Date(at)
  const month = language === 'pt' ? MONTHS_PT[date.getMonth()] : MONTHS_EN[date.getMonth()]
  const year = date.getFullYear()
  return language === 'pt' ? `Entrou em ${month} de ${year}` : `Joined ${month} ${year}`
}

export function accountPhoneLines(phone: string | null | undefined): { full: string; top: string; bottom: string } {
  const full = formatPhoneDisplay(phone) || ''
  const parts = full.split(' ').filter(Boolean)
  if (parts.length >= 2) return { full, top: parts[0], bottom: parts.slice(1).join(' ') }
  return { full, top: full, bottom: '' }
}

export function paymentInProgress(items: ActivityItem[]): boolean {
  return items.some((item) => {
    if (item.simulated) return false
    if (item.payoutScheduled === true) return true
    if (item.journeyId && !item.payoutPaidAtMs && !item.payoutArrivedAtMs) return true
    const status = String(item.status || '').toLowerCase()
    if (!['pending', 'processing', 'in_progress', 'expected', 'active'].includes(status)) return false
    const kind = String(item.kind || '')
    return Boolean(item.txId) || /payment|payout|deposit|withdraw|conversion|transfer|mzn|zar/i.test(kind)
  })
}

export function moneyStillInvested(position: VaultPosition): boolean {
  return (
    Number(position.suppliedUsdc) > 0 ||
    Number(position.usedUsdc) > 0 ||
    Number(position.offeredUsdc) > 0 ||
    Number(position.committedUsdc) > 0 ||
    Number(position.redemptionRequestedUsdc) > 0 ||
    Boolean(position.pendingSupply)
  )
}
