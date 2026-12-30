/**
 * Offline retrain of a shadow speed controller. Does not replace live weights.
 */
import { runEpisode } from './corridorSim'
import { policyC } from '../control/policies'
import { LIVE_SAC_WEIGHTS } from '../control/sacLiveWeights'
import {
  controllerAction,
  encodeState,
  rewardFromCycle,
  trainSac,
  type SacWeights,
} from '../control/sac'

function rolloutFactory(seedBase: number) {
  return (weights: SacWeights, rng: () => number) => {
    const transitions: Array<{
      state: number[]
      proposed: number[]
      corrected: number[]
      reward: number
      nextState: number[]
      done: boolean
    }> = []
    let previous: {
      state: number[]
      proposed: number[]
      corrected: number[]
      reward: number
      projectionDistance: number
    } | null = null
    runEpisode({
      seed: seedBase + Math.floor(rng() * 1000),
      startDate: '2026-11-02',
      cycles: 6,
      deliveryHours: 'varied',
      choose: (view) => {
        const drawn = controllerAction(weights, view, rng)
        const state = encodeState(view)
        if (previous) {
          transitions.push({
            ...previous,
            nextState: state,
            done: false,
          })
        }
        previous = {
          state,
          proposed: drawn.projection.proposed,
          corrected: drawn.projection.corrected,
          reward: 0,
          projectionDistance: drawn.projection.distance,
        }
        return drawn.action
      },
      onCycle: (_view, action, result) => {
        if (!previous) return
        previous.reward = rewardFromCycle({
          settledOnTime: result.settledOnTime,
          refunds: result.refunds,
          missedDeadlines: result.missedDeadlines,
          projectionDistance: previous.projectionDistance,
          replenishCost: action.replenish.reduce((sum, row) => sum + row.amount * 0.004, 0),
        })
      },
    })
    const last = previous as {
      state: number[]
      proposed: number[]
      corrected: number[]
      reward: number
      projectionDistance: number
    } | null
    if (last) {
      transitions.push({
        ...last,
        nextState: last.state,
        done: true,
      })
    }
    return transitions
  }
}

export function trainSpeedController(seed = 17, steps = 40): SacWeights {
  const trained = trainSac({
    steps,
    seed,
    rollout: rolloutFactory(seed),
    initialWeights: { ...LIVE_SAC_WEIGHTS, version: 'sac-shadow-speed-1' },
  })
  return { ...trained.weights, version: 'sac-shadow-speed-1' }
}

if (require.main === module) {
  const weights = trainSpeedController()
  const frozen = `import type { SacWeights } from './sac'\n\n/** Shadow speed controller. Live routing keeps LIVE_SAC_WEIGHTS. */\nexport const SPEED_SAC_WEIGHTS: SacWeights = ${JSON.stringify(weights, null, 2)}\n`
  require('fs').writeFileSync(`${__dirname}/../control/sacSpeedWeights.ts`, frozen)
  const current = runEpisode({
    seed: 11,
    startDate: '2026-12-01',
    cycles: 6,
    deliveryHours: 'varied',
    choose: policyC(LIVE_SAC_WEIGHTS, () => 0.3),
  })
  process.stdout.write(`trained ${weights.version}; current simulated on-time share ${current.onTimeShare.toFixed(3)}\n`)
}
