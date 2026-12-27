/**
 * Print one local capital-cycle replay.
 *
 *   pnpm replay:cycle
 */
import { formatReplayOutput } from './replayCapitalCycle'

process.stdout.write(formatReplayOutput())
