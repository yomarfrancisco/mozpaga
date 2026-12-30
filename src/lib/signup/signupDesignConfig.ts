/**
 * Sign-up design configuration.
 * Controls which sign-up tile layout is active.
 */

export type SignupDesign = 'single' | 'two-tile'

/** Which side of the two-tile design is currently open */
export type SignupSide = 'settle' | 'supply'

/**
 * Current active sign-up design.
 * - 'single': Original single video tile design
 * - 'two-tile': New stacked Settle/Supply tiles with swap animation
 */
export const SIGNUP_DESIGN: SignupDesign = 'two-tile'

/**
 * Determine which side should open first based on visitor's country.
 * Settle for Mozambique visitors, Supply for everyone else.
 */
export function resolveInitialSignupSide(ipCountry?: string | null): SignupSide {
  if (!ipCountry) return 'settle'
  return ipCountry.toUpperCase() === 'MZ' ? 'settle' : 'supply'
}

/** Copy for each side of the sign-up tiles */
export const SIGNUP_TILE_COPY = {
  settle: {
    headline: ['Meticais in.', 'Dollars out.'],
    lead: 'For FX operators.',
    rest: "Dollars delivered where banks and stablecoins can't reach.",
  },
  supply: {
    headline: ['USDC in.', 'Imports paid.'],
    lead: 'For agents.',
    rest: 'Programmable liquidity for closed-currency markets.',
  },
} as const
