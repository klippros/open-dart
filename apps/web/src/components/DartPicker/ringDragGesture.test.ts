import { describe, expect, it } from 'vitest'
import { DartMultiplier } from '@open-dart/game/types/dart'
import { resolveRingDragRelease } from './ringDragGesture'

describe('resolveRingDragRelease', () => {
  it('records the number under the pointer with the armed multiplier', () => {
    expect(resolveRingDragRelease({ number: 18 }, DartMultiplier.Double)).toEqual({
      type: 'recordNumber',
      value: 18,
      multiplier: DartMultiplier.Double,
    })
  })

  it('records a single when no modifier is armed', () => {
    expect(resolveRingDragRelease({ number: 4 }, DartMultiplier.Single)).toEqual({
      type: 'recordNumber',
      value: 4,
      multiplier: DartMultiplier.Single,
    })
  })

  it('cancels when released outside the number ring', () => {
    expect(resolveRingDragRelease({ number: null }, DartMultiplier.Triple)).toEqual({
      type: 'cancel',
    })
  })
})
