import type { NamedResource } from '@/lib/paymentCatalogTypes'

let cards: NamedResource[] = []
let machines: NamedResource[] = []
let forbiddenPairs: Array<{ cardId: number; machineId: number }> = []

export function setRoutingInventory(next: {
  cards?: NamedResource[]
  machines?: NamedResource[]
  forbiddenPairs?: Array<{ cardId: number; machineId: number }>
}) {
  cards = next.cards || []
  machines = next.machines || []
  forbiddenPairs = next.forbiddenPairs || []
}

export function getRoutingCards(): NamedResource[] {
  return cards
}

export function getRoutingMachines(): NamedResource[] {
  return machines
}

export function getRoutingForbiddenPairs(): Array<{ cardId: number; machineId: number }> {
  return forbiddenPairs
}
