/**
 * Corridor path universe scored by the settlement engine.
 * 8 buyer cards × 5 merchant rails × 14 days × 40 amount bands = 22,400 paths
 * across the 15 banks named in the published corridor.
 */

export const CORRIDOR_BANKS = [
  { id: 'bci', name: 'BCI', country: 'MZ' },
  { id: 'bim', name: 'Millennium BIM', country: 'MZ' },
  { id: 'fnb_mz', name: 'FNB Mozambique', country: 'MZ' },
  { id: 'standard_mz', name: 'Standard Bank Mozambique', country: 'MZ' },
  { id: 'moza', name: 'Moza Banco', country: 'MZ' },
  { id: 'absa_mz', name: 'Absa Mozambique', country: 'MZ' },
  { id: 'vista_mz', name: 'Vista Bank Mozambique', country: 'MZ' },
  { id: 'fnb_za', name: 'FNB', country: 'ZA' },
  { id: 'capitec', name: 'Capitec', country: 'ZA' },
  { id: 'absa_za', name: 'Absa', country: 'ZA' },
  { id: 'standard_za', name: 'Standard Bank', country: 'ZA' },
  { id: 'nedbank', name: 'Nedbank', country: 'ZA' },
  { id: 'investec', name: 'Investec', country: 'ZA' },
  { id: 'discovery', name: 'Discovery Bank', country: 'ZA' },
  { id: 'tyme', name: 'TymeBank', country: 'ZA' },
] as const

export const PATH_UNIVERSE_CARDS = 8
export const PATH_UNIVERSE_RAILS = 5
export const PATH_UNIVERSE_DAYS = 14
export const PATH_UNIVERSE_BANDS = 40
export const PATH_UNIVERSE_SIZE =
  PATH_UNIVERSE_CARDS * PATH_UNIVERSE_RAILS * PATH_UNIVERSE_DAYS * PATH_UNIVERSE_BANDS
export const AMOUNT_BAND_ZAR = 500

export type PotentialPath = {
  id: string
  cardId: number
  machineId: number
  day: number
  band: number
  amountZar: number
}

export function enumeratePotentialPaths(): PotentialPath[] {
  const paths: PotentialPath[] = []
  for (let cardId = 1; cardId <= PATH_UNIVERSE_CARDS; cardId++) {
    for (let machineId = 1; machineId <= PATH_UNIVERSE_RAILS; machineId++) {
      for (let day = 0; day < PATH_UNIVERSE_DAYS; day++) {
        for (let band = 1; band <= PATH_UNIVERSE_BANDS; band++) {
          paths.push({
            id: `c${cardId}-m${machineId}-d${day}-b${band}`,
            cardId,
            machineId,
            day,
            band,
            amountZar: band * AMOUNT_BAND_ZAR,
          })
        }
      }
    }
  }
  return paths
}

export function scorePotentialPaths(
  paths: PotentialPath[],
  deliveryOf: (path: PotentialPath) => number
): Array<PotentialPath & { delivery: number }> {
  return paths
    .map((path) => ({ ...path, delivery: deliveryOf(path) }))
    .sort((a, b) => b.delivery - a.delivery)
}
