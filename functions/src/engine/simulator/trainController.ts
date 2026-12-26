import { runEpisode } from './corridorSim'
import { policyB, policyC } from '../control/policies'
import {
  AMOUNT_SCALE,
  controllerAction,
  createWeights,
  encodeState,
  fitActorMeans,
  rewardFromCycle,
  trainSac,
  type SacWeights,
} from '../control/sac'
import { evaluatePolicies, formatScores } from './evaluate'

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

function clonePolicyB(seed: number): SacWeights {
  const weights = createWeights(seed, 'sac-live-3')
  const samples: Array<{ state: number[]; proposed: number[] }> = []
  for (const episodeSeed of [21, 22, 23, 24, 25, 26]) {
    runEpisode({
      seed: episodeSeed,
      startDate: '2026-11-02',
      cycles: 8,
      choose: (view) => {
        const action = policyB(view)
        samples.push({
          state: encodeState(view),
          proposed: [
            (action.reserve.zar || 0) / AMOUNT_SCALE,
            (action.budgets['bank-a'] || 0) / AMOUNT_SCALE,
            (action.budgets['bank-b'] || 0) / AMOUNT_SCALE,
            (action.budgets.rail || 0) / AMOUNT_SCALE,
            (action.replenish[0]?.amount || 0) / AMOUNT_SCALE,
            (action.vaultUse || 0) / AMOUNT_SCALE,
          ],
        })
        return action
      },
    })
  }
  fitActorMeans(weights, samples, 240)
  return weights
}

if (require.main === module) {
  const cloned = clonePolicyB(17)
  const trained = trainSac({
    steps: 120,
    seed: 17,
    rollout: rolloutFactory(17),
    initialWeights: cloned,
  })
  const seeds = [11, 12, 13, 14, 15, 16]
  const baseline = evaluatePolicies(seeds, '2026-12-01', 8)
  const trainedC = seeds.map((seed) =>
    runEpisode({
      seed,
      startDate: '2026-12-01',
      cycles: 8,
      choose: policyC(trained.weights, () => 0.3),
    })
  )
  const b = seeds.map((seed) =>
    runEpisode({
      seed,
      startDate: '2026-12-01',
      cycles: 8,
      choose: policyB,
    })
  )

  const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length
  const cScore = mean(trainedC.map((episode) => episode.settledOnTime / episode.committedCapital))
  const bScore = mean(b.map((episode) => episode.settledOnTime / episode.committedCapital))

  if (cScore > 0.372) {
    const freezePath = `${__dirname}/../control/sacLiveWeights.ts`
    const frozen = { ...trained.weights, version: 'sac-live-3' }
    require('fs').writeFileSync(
      freezePath,
      `import type { SacWeights } from '../control/sac'\n\n/** Frozen offline SAC weights. Production does not train on live money. */\nexport const LIVE_SAC_WEIGHTS: SacWeights = ${JSON.stringify(frozen, null, 2)}\n`
    )
  }

  process.stdout.write(
    [
      formatScores(baseline),
      `trained C settled/capital ${cScore.toFixed(3)}`,
      `B settled/capital ${bScore.toFixed(3)}`,
      `proposed entropy ${trained.proposedEntropy.toFixed(3)}`,
      `corrected variety ${trained.correctedVariety.toFixed(3)}`,
      `alpha ${trained.alpha.toFixed(3)}`,
      cScore > bScore ? 'C beat B on this run' : 'C did not beat B on this run',
      '',
    ].join('\n')
  )
}
