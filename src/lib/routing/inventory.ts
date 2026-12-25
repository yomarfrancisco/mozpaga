import {
  getRoutingCards,
  getRoutingForbiddenPairs,
  getRoutingMachines,
} from '@/lib/routing/inventoryRuntime'
import type { NamedResource } from '@/lib/paymentCatalogTypes'

export type { NamedResource }

export const CARD_FLAG = '🇲🇿'
export const MACHINE_FLAG = '🇿🇦'

function cards(): NamedResource[] {
  return getRoutingCards()
}

function machines(): NamedResource[] {
  return getRoutingMachines()
}

export function cardLabel(id: number): string {
  const name = cards().find((row) => row.id === id)?.shortName || `Card ${id}`
  return `${CARD_FLAG} ${name}`
}

export function machineLabel(id: number): string {
  const name = machines().find((row) => row.id === id)?.shortName || `Machine ${id}`
  return `${MACHINE_FLAG} ${name}`
}

export function isForbiddenPair(cardId: number, machineId: number): boolean {
  return getRoutingForbiddenPairs().some(
    (row) => row.cardId === cardId && row.machineId === machineId
  )
}

function matchAliases(
  text: string,
  resources: NamedResource[],
  consumed: Array<{ start: number; end: number }>
): number[] {
  const lower = text.toLowerCase()
  const ranked = [...resources].sort((a, b) => {
    const aLen = Math.max(...a.aliases.map((alias) => alias.length), 0)
    const bLen = Math.max(...b.aliases.map((alias) => alias.length), 0)
    return bLen - aLen
  })
  const ids: number[] = []
  for (const resource of ranked) {
    for (const alias of [...resource.aliases].sort((a, b) => b.length - a.length)) {
      const index = lower.indexOf(alias)
      if (index < 0) continue
      const end = index + alias.length
      const overlaps = consumed.some((span) => index < span.end && end > span.start)
      if (overlaps) continue
      const before = index === 0 ? ' ' : lower[index - 1]
      const after = end >= lower.length ? ' ' : lower[end]
      if (/\w/.test(before) || /\w/.test(after)) continue
      consumed.push({ start: index, end })
      if (!ids.includes(resource.id)) ids.push(resource.id)
      break
    }
  }
  return ids
}

function numberIds(text: string, pattern: RegExp, existing: number[]): number[] {
  const ids: number[] = []
  const cloned = new RegExp(pattern.source, pattern.flags)
  let match: RegExpExecArray | null
  while ((match = cloned.exec(text))) {
    const id = Number(match[1])
    if (Number.isFinite(id) && !existing.includes(id) && !ids.includes(id)) ids.push(id)
  }
  return ids
}

export function resolveNamedResources(text: string): { cardIds: number[]; machineIds: number[] } {
  const consumed: Array<{ start: number; end: number }> = []
  const machineIds = matchAliases(text, machines(), consumed)
  const cardIds = matchAliases(text, cards(), consumed)
  return {
    cardIds: [...cardIds, ...numberIds(text, /\b(?:card|c)\s*(\d+)\b/gi, cardIds)],
    machineIds: [...machineIds, ...numberIds(text, /\b(?:machine|m)\s*(\d+)\b/gi, machineIds)],
  }
}

export function resolveNamedCardIds(text: string): number[] {
  return resolveNamedResources(text).cardIds
}

export function resolveNamedMachineIds(text: string): number[] {
  return resolveNamedResources(text).machineIds
}

export function inventoryPromptList(): string {
  const cardRows = cards()
  const machineRows = machines()
  const cardText = cardRows.map((row) => `${row.shortName} (card ${row.id}, ${row.name})`).join('; ')
  const machineText = machineRows
    .map((row) => `${row.shortName} (machine ${row.id}, ${row.name})`)
    .join('; ')
  const banned = getRoutingForbiddenPairs()
    .map((row) => `${cardLabel(row.cardId)} cannot use ${machineLabel(row.machineId)}`)
    .join('; ')
  return `Cards are Mozambique ${CARD_FLAG}: ${cardText}.\nMachines are South Africa ${MACHINE_FLAG}: ${machineText}.\nPermanent pairing bans: ${banned}. Never assign a banned pair. Use the flags in summaries.`
}
