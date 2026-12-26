/**
 * Shadow decision record. Nothing here writes a balance or marks settlement.
 */

import type { ObservableCycle, SimAction } from '../simulator/corridorSim'

export type ShadowRecord = {
  modelVersion: string
  seen: {
    cycle: number
    date: string
    demand: number
    freeZar: number
    regime: [number, number, number]
  }
  proposed: SimAction
  corrected: SimAction
  ran: null
  propensity: number
  reasonIfFallback: string | null
}

export function shadowRecord(input: {
  view: ObservableCycle
  proposed: SimAction
  corrected: SimAction
  propensity: number
  modelVersion: string
  reasonIfFallback?: string | null
}): ShadowRecord {
  return {
    modelVersion: input.modelVersion,
    seen: {
      cycle: input.view.cycle,
      date: input.view.date,
      demand: input.view.demand,
      freeZar: input.view.freeZar,
      regime: input.view.belief.regime,
    },
    proposed: input.proposed,
    corrected: input.corrected,
    ran: null,
    propensity: input.propensity,
    reasonIfFallback: input.reasonIfFallback ?? null,
  }
}

export const CONTROLLER_SWITCH = {
  enabled: true,
  mode: 'live' as 'off' | 'replay' | 'shadow' | 'live',
}
