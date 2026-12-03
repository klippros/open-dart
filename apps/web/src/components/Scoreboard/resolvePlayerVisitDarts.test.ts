import { describe, expect, it } from 'vitest'
import { DartMultiplier } from '@open-dart/game/types/dart'
import { VisitInputMode } from '@open-dart/game/types/visit'
import type { Visit } from '@open-dart/game/types/visit'
import { numberDart } from '@open-dart/game/testHelpers'
import { resolvePlayerVisitDarts } from './resolvePlayerVisitDarts'

const visit = (overrides: Partial<Visit> = {}): Visit => ({
  visitIndex: 0,
  playerId: 'p1',
  darts: [
    numberDart(20, DartMultiplier.Triple),
    numberDart(20, DartMultiplier.Triple),
    numberDart(20, DartMultiplier.Triple),
  ],
  visitScore: 180,
  scoreBefore: 501,
  scoreAfter: 321,
  bust: false,
  checkout: false,
  ...overrides,
})

describe('resolvePlayerVisitDarts', () => {
  it('shows pending darts for the active player when slots are visible', () => {
    const pending = [numberDart(20, DartMultiplier.Single)]

    expect(
      resolvePlayerVisitDarts({
        isActive: true,
        pendingDarts: pending,
        visits: [],
        playerId: 'p1',
        hideVisitDartSlots: false,
      }),
    ).toEqual({
      showSlots: true,
      darts: pending,
      suggestCheckout: true,
    })
  })

  it('hides active slots in visit-score mode with no pending darts', () => {
    expect(
      resolvePlayerVisitDarts({
        isActive: true,
        pendingDarts: [],
        visits: [visit()],
        playerId: 'p1',
        hideVisitDartSlots: true,
      }),
    ).toEqual({
      showSlots: false,
      darts: [],
      suggestCheckout: false,
    })
  })

  it('retains the inactive player last visit darts until their turn', () => {
    const last = visit({ playerId: 'p2', visitIndex: 1, inputMode: VisitInputMode.PerDart })

    expect(
      resolvePlayerVisitDarts({
        isActive: false,
        pendingDarts: [numberDart(5, DartMultiplier.Single)],
        visits: [visit({ playerId: 'p1' }), last],
        playerId: 'p2',
        hideVisitDartSlots: false,
      }),
    ).toEqual({
      showSlots: true,
      darts: last.darts,
      suggestCheckout: false,
    })
  })

  it('does not show empty retained slots when the inactive player has no visits', () => {
    expect(
      resolvePlayerVisitDarts({
        isActive: false,
        pendingDarts: [],
        visits: [],
        playerId: 'p2',
        hideVisitDartSlots: false,
      }).showSlots,
    ).toBe(false)
  })
})
