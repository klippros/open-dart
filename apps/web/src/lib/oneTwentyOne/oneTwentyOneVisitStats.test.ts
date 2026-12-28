import { describe, expect, it } from 'vitest'
import { DartMultiplier } from '@open-dart/game/types/dart'
import { GameModeId, GameStatus } from '@open-dart/game/types/gameMode'
import type { GameSession } from '@open-dart/game/types/gameSession'
import { PlayerKind } from '@open-dart/game/types/player'
import type { Visit } from '@open-dart/game/types/visit'
import { numberDart } from '@open-dart/game/testHelpers'
import {
  computeOneTwentyOneSingleSessionStats,
  getHighestOneTwentyOneCheckoutTarget,
  getOneTwentyOneCheckoutRate,
  getSessionCheckoutCount,
} from '@open-dart/analytics/oneTwentyOneVisitStats'

const visit = (overrides: Partial<Visit>): Visit => ({
  visitIndex: 0,
  playerId: 'p1',
  darts: [numberDart(20, DartMultiplier.Double)],
  visitScore: 40,
  scoreBefore: 121,
  scoreAfter: 81,
  bust: false,
  checkout: false,
  ...overrides,
})

const session = (visits: Visit[]): GameSession => ({
  id: 'session-1',
  mode: GameModeId.OneTwentyOne,
  config: {
    startScore: 121,
    increment: 1,
    startingLives: 3,
    maxVisitsPerTarget: 3,
    doubleOut: true,
  },
  players: [{ id: 'p1', name: 'You', kind: PlayerKind.Human }],
  visits,
  status: GameStatus.Completed,
  startedAt: '2026-01-01T10:00:00.000Z',
  completedAt: '2026-01-01T10:30:00.000Z',
})

describe('oneTwentyOneVisitStats', () => {
  it('counts successful checkouts in a session', () => {
    expect(
      getSessionCheckoutCount(
        session([
          visit({ checkout: true, scoreBefore: 121, scoreAfter: 122, visitScore: 121 }),
          visit({
            visitIndex: 1,
            checkout: false,
            bust: true,
            scoreBefore: 122,
            scoreAfter: 122,
            visitScore: 0,
          }),
          visit({
            visitIndex: 2,
            checkout: true,
            scoreBefore: 122,
            scoreAfter: 123,
            visitScore: 122,
          }),
        ]),
      ),
    ).toBe(2)
  })

  it('uses the round target for highest checkout, not remaining score', () => {
    expect(
      getHighestOneTwentyOneCheckoutTarget([
        visit({
          checkout: true,
          scoreBefore: 40,
          scoreAfter: 141,
          visitScore: 40,
          metadata: { roundTarget: 140 },
        }),
        visit({
          visitIndex: 1,
          checkout: true,
          scoreBefore: 121,
          scoreAfter: 122,
          visitScore: 121,
          metadata: { roundTarget: 121 },
        }),
      ]),
    ).toBe(140)
  })

  it('computes checkout rate from resolved targets, not every visit', () => {
    expect(
      getOneTwentyOneCheckoutRate([
        visit({
          checkout: false,
          scoreBefore: 121,
          scoreAfter: 81,
          visitScore: 40,
          metadata: { roundTarget: 121 },
        }),
        visit({
          visitIndex: 1,
          checkout: true,
          scoreBefore: 81,
          scoreAfter: 122,
          visitScore: 81,
          metadata: { roundTarget: 121 },
        }),
        visit({
          visitIndex: 2,
          checkout: false,
          bust: true,
          scoreBefore: 122,
          scoreAfter: 121,
          visitScore: 0,
          metadata: { roundTarget: 122, roundFailed: true },
        }),
      ]),
    ).toBe(50)
  })

  it('computes single-session summary stats with successful highest checkout', () => {
    expect(
      computeOneTwentyOneSingleSessionStats(
        session([
          visit({
            checkout: true,
            scoreBefore: 121,
            scoreAfter: 122,
            visitScore: 121,
            metadata: { roundTarget: 121 },
          }),
          visit({
            visitIndex: 1,
            checkout: true,
            scoreBefore: 140,
            scoreAfter: 141,
            visitScore: 140,
            metadata: { roundTarget: 140 },
          }),
        ]),
      ),
    ).toEqual({
      checkouts: 2,
      checkoutAttempts: 2,
      visitCount: 2,
      threeDartAverage: 391.5,
      checkoutRate: 100,
      highestCheckout: 140,
    })
  })

  it('reports 0% checkout rate when every resolved target failed', () => {
    expect(
      computeOneTwentyOneSingleSessionStats(
        session([
          visit({
            checkout: false,
            bust: true,
            scoreBefore: 121,
            scoreAfter: 121,
            visitScore: 0,
            metadata: { roundTarget: 121, roundFailed: true },
          }),
        ]),
      ),
    ).toEqual({
      checkouts: 0,
      checkoutAttempts: 1,
      visitCount: 1,
      threeDartAverage: 0,
      checkoutRate: 0,
      highestCheckout: null,
    })
  })

  it('keeps checkout attempts at zero when no target has resolved', () => {
    expect(
      computeOneTwentyOneSingleSessionStats(
        session([
          visit({
            checkout: false,
            scoreBefore: 121,
            scoreAfter: 81,
            visitScore: 40,
            metadata: { roundTarget: 121 },
          }),
        ]),
      ),
    ).toMatchObject({
      checkouts: 0,
      checkoutAttempts: 0,
      checkoutRate: null,
    })
  })

  it('returns null for non-121 sessions', () => {
    expect(
      computeOneTwentyOneSingleSessionStats({
        ...session([]),
        mode: GameModeId.Bob27,
        config: { startScore: 27 },
      }),
    ).toBeNull()
  })
})
