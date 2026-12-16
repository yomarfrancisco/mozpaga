/**
 * Payout journey — every tunable rule in one place.
 */

/**
 * Release times (SAST, "HH:MM") at which ops may release a slot. Slots can ONLY
 * fall on these times. Order matters: the first entry is the cycle open and is
 * where the immediate part sits; the cycle runs from it to the same time next
 * day. Change the list here and nothing else needs to move.
 */
export const PAYOUT_RELEASE_TIMES_SAST: readonly string[] = ['09:00', '11:00', '13:00', '15:00', '17:00']

/** Budget committed (at acceptance) per 09:00→09:00 cycle, first come first served. */
export const DAILY_PAYOUT_BUDGET_ZAR = 10_000_000
/** Up to and including this, a pay-in is one immediate payout. */
export const IMMEDIATE_PAYOUT_CAP_ZAR = 10_000
/** Each slot is at least this, except a final leftover under it (a single slot). */
export const MIN_SLOT_ZAR = 1_000
/** Planning horizon. Anything beyond is recorded as unplaced, never dropped silently. */
export const MAX_PLAN_CYCLES = 60
/** A due slot ops has not confirmed "sent" within this long moves to the next release time. */
export const MOVE_UNCONFIRMED_AFTER_MIN = 60

/** Bank every pay-in lands at today (the Moza account in the fund instructions). Stored on the journey. */
export const PAY_IN_BANK = 'MOZA'
