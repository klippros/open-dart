import type { ArmedMultiplier } from '../../lib/dartKeyboardInput'
import { DartMultiplier } from '@open-dart/game/types/dart'

export interface RingDragReleaseTarget {
  number: number | null
}

export type RingDragAction =
  { type: 'recordNumber'; value: number; multiplier: DartMultiplier } | { type: 'cancel' }

export const resolveRingDragRelease = (
  release: RingDragReleaseTarget,
  armedMultiplier: ArmedMultiplier,
): RingDragAction => {
  if (release.number === null) {
    return { type: 'cancel' }
  }

  const multiplier =
    armedMultiplier === DartMultiplier.Single ? DartMultiplier.Single : armedMultiplier

  return { type: 'recordNumber', value: release.number, multiplier }
}
