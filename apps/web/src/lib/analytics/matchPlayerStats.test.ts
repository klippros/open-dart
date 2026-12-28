import { describe, expect, it } from 'vitest'
import { GameModeId, GameStatus } from '@open-dart/game/types/gameMode'
import type { GameSession } from '@open-dart/game/types/gameSession'
import { PlayerKind } from '@open-dart/game/types/player'
import { DartMultiplier } from '@open-dart/game/types/dart'
import { numberDart } from '@open-dart/game/testHelpers'
import {
  computeLegPlayerStats,
  computeMatchPlayerStats,
  computePlayerStatsForVisits,
  getLiveMatchDoubleCheckoutByPlayer,
} from './matchPlayerStats'
import { getPlayedLegNumbers } from '@open-dart/game/game/matchLegs'

const visit = (
  overrides: Partial<GameSession['visits'][number]> = {},
): GameSession['visits'][number] => ({
  visitIndex: 0,
  playerId: 'player-1',
  darts: [numberDart(20, DartMultiplier.Triple), numberDart(20, DartMultiplier.Triple)],
  visitScore: 120,
  scoreBefore: 501,
  scoreAfter: 381,
  bust: false,
  checkout: false,
  ...overrides,
})

const sampleSession = (overrides: Partial<GameSession> = {}): GameSession => ({
  id: 'session-1',
  mode: GameModeId.X01,
  config: { startScore: 501, doubleIn: false, doubleOut: true },
  players: [
    { id: 'player-1', name: 'Alice', kind: PlayerKind.Human },
    { id: 'player-2', name: 'Bob', kind: PlayerKind.Human },
  ],
  visits: [],
  status: GameStatus.Completed,
  startedAt: '2026-01-01T10:00:00.000Z',
  completedAt: '2026-01-10T10:00:00.000Z',
  ...overrides,
})

describe('matchPlayerStats', () => {
  it('aggregates visit score stats for a player', () => {
    const stats = computePlayerStatsForVisits(
      [
        visit({ visitScore: 180, scoreBefore: 501, scoreAfter: 321 }),
        visit({
          visitIndex: 1,
          visitScore: 0,
          scoreBefore: 321,
          scoreAfter: 321,
          bust: true,
          darts: [numberDart(20, DartMultiplier.Triple), numberDart(20, DartMultiplier.Triple)],
        }),
        visit({
          visitIndex: 2,
          visitScore: 121,
          scoreBefore: 121,
          scoreAfter: 0,
          checkout: true,
          darts: [numberDart(20, DartMultiplier.Triple), numberDart(20, DartMultiplier.Triple)],
        }),
      ],
      { doubleIn: false, doubleOut: true },
    )

    expect(stats.thrown180).toBe(1)
    expect(stats.thrown140Plus).toBe(0)
    expect(stats.thrown100Plus).toBe(1)
    expect(stats.highestVisit).toBe(180)
    expect(stats.highestCheckout).toBe(121)
    expect(stats.checkouts100Plus).toBe(1)
    expect(stats.threeDartAverage).toBeCloseTo(112.88, 1)
    expect(stats.threeDartAverageUntil170).toBe(90)
    expect(stats.threeDartAverageUntilDouble).toBeCloseTo(112.88, 1)
  })

  it('excludes checkout-range visits from the average until 170', () => {
    const stats = computePlayerStatsForVisits(
      [
        visit({ visitScore: 100, scoreBefore: 501, scoreAfter: 401 }),
        visit({ visitIndex: 1, visitScore: 80, scoreBefore: 401, scoreAfter: 321 }),
        visit({ visitIndex: 2, visitScore: 50, scoreBefore: 160, scoreAfter: 110 }),
        visit({
          visitIndex: 3,
          visitScore: 110,
          scoreBefore: 110,
          scoreAfter: 0,
          checkout: true,
        }),
      ],
      { doubleIn: false, doubleOut: true },
    )

    expect(stats.threeDartAverage).toBeCloseTo(92.73, 1)
    expect(stats.threeDartAverageUntil170).toBe(90)
    expect(stats.threeDartAverageUntilDouble).toBeCloseTo(92.73, 1)
  })

  it('excludes visits that start on a one-dart double from the average until double', () => {
    const stats = computePlayerStatsForVisits(
      [
        visit({ visitScore: 100, scoreBefore: 501, scoreAfter: 401 }),
        visit({ visitIndex: 1, visitScore: 80, scoreBefore: 401, scoreAfter: 321 }),
        visit({
          visitIndex: 2,
          visitScore: 29,
          scoreBefore: 61,
          scoreAfter: 32,
          darts: [numberDart(20, DartMultiplier.Single)],
        }),
        visit({
          visitIndex: 3,
          visitScore: 0,
          scoreBefore: 32,
          scoreAfter: 32,
          darts: [numberDart(16, DartMultiplier.Single)],
        }),
        visit({
          visitIndex: 4,
          visitScore: 0,
          scoreBefore: 32,
          scoreAfter: 32,
          darts: [numberDart(8, DartMultiplier.Single)],
        }),
        visit({
          visitIndex: 5,
          visitScore: 32,
          scoreBefore: 32,
          scoreAfter: 0,
          checkout: true,
          darts: [numberDart(16, DartMultiplier.Double)],
        }),
      ],
      { doubleIn: false, doubleOut: true },
    )

    expect(stats.threeDartAverageUntil170).toBe(90)
    expect(stats.threeDartAverageUntilDouble).toBeCloseTo(69.67, 1)
  })

  it('includes visits after slipping off a double', () => {
    const stats = computePlayerStatsForVisits(
      [
        visit({ visitScore: 100, scoreBefore: 501, scoreAfter: 401 }),
        visit({
          visitIndex: 1,
          visitScore: 1,
          scoreBefore: 32,
          scoreAfter: 31,
          darts: [numberDart(1, DartMultiplier.Single)],
        }),
        visit({
          visitIndex: 2,
          visitScore: 15,
          scoreBefore: 31,
          scoreAfter: 16,
          darts: [numberDart(15, DartMultiplier.Single)],
        }),
        visit({
          visitIndex: 3,
          visitScore: 16,
          scoreBefore: 16,
          scoreAfter: 0,
          checkout: true,
          darts: [numberDart(8, DartMultiplier.Double)],
        }),
      ],
      { doubleIn: false, doubleOut: true },
    )

    // 100 (501) + 15 (31) = 115 / 2; visits starting on 32 and 16 are excluded
    expect(stats.threeDartAverageUntilDouble).toBe(57.5)
  })

  it('returns null average until double for straight-out', () => {
    const stats = computePlayerStatsForVisits(
      [
        visit({ visitScore: 100, scoreBefore: 501, scoreAfter: 401 }),
        visit({
          visitIndex: 1,
          visitScore: 40,
          scoreBefore: 40,
          scoreAfter: 0,
          checkout: true,
        }),
      ],
      { doubleIn: false, doubleOut: false },
    )

    expect(stats.threeDartAverageUntilDouble).toBeNull()
  })

  it('counts 180, 140+, and 100+ in exclusive tiers', () => {
    const stats = computePlayerStatsForVisits(
      [
        visit({ visitScore: 180 }),
        visit({ visitIndex: 1, visitScore: 150 }),
        visit({ visitIndex: 2, visitScore: 120 }),
        visit({ visitIndex: 3, visitScore: 99 }),
      ],
      { doubleIn: false, doubleOut: true },
    )

    expect(stats.thrown180).toBe(1)
    expect(stats.thrown140Plus).toBe(1)
    expect(stats.thrown100Plus).toBe(1)
  })

  it('returns stats per player for a match', () => {
    const statsByPlayer = computeMatchPlayerStats(
      sampleSession({
        visits: [
          visit({ playerId: 'player-1', visitScore: 180, scoreBefore: 501, scoreAfter: 321 }),
          visit({
            visitIndex: 1,
            playerId: 'player-2',
            visitScore: 100,
            scoreBefore: 501,
            scoreAfter: 401,
            darts: [numberDart(20, DartMultiplier.Triple)],
          }),
        ],
      }),
    )

    expect(statsByPlayer['player-1']?.thrown180).toBe(1)
    expect(statsByPlayer['player-2']?.thrown180).toBe(0)
    expect(statsByPlayer['player-2']?.thrown100Plus).toBe(1)
  })

  it('ignores voided visits in match stats', () => {
    const statsByPlayer = computeMatchPlayerStats(
      sampleSession({
        visits: [
          visit({ playerId: 'player-1', visitScore: 60, scoreBefore: 501, scoreAfter: 441 }),
          visit({
            visitIndex: 1,
            playerId: 'player-1',
            visitScore: 180,
            scoreBefore: 441,
            scoreAfter: 261,
            voided: true,
          }),
        ],
      }),
    )

    expect(statsByPlayer['player-1']?.thrown180).toBe(0)
    expect(statsByPlayer['player-1']?.highestVisit).toBe(60)
    expect(statsByPlayer['player-1']?.threeDartAverage).toBe(60)
  })

  it('filters stats by leg', () => {
    const statsByPlayer = computeLegPlayerStats(
      sampleSession({
        visits: [
          visit({
            legIndex: 1,
            playerId: 'player-1',
            visitScore: 180,
            scoreBefore: 501,
            scoreAfter: 321,
          }),
          visit({
            visitIndex: 1,
            legIndex: 2,
            playerId: 'player-1',
            visitScore: 140,
            scoreBefore: 501,
            scoreAfter: 361,
            darts: [
              numberDart(20, DartMultiplier.Triple),
              numberDart(20, DartMultiplier.Triple),
              numberDart(20, DartMultiplier.Double),
            ],
          }),
        ],
      }),
      2,
    )

    expect(statsByPlayer['player-1']?.thrown180).toBe(0)
    expect(statsByPlayer['player-1']?.thrown140Plus).toBe(1)
    expect(statsByPlayer['player-1']?.highestVisit).toBe(140)
  })

  it('lists played leg numbers', () => {
    expect(
      getPlayedLegNumbers([
        visit({ legIndex: 1 }),
        visit({ visitIndex: 1, legIndex: 2 }),
        visit({ visitIndex: 2, legIndex: 1 }),
      ]),
    ).toEqual([1, 2])
  })

  it('counts live match checkout attempts across legs for each player', () => {
    const checkoutByPlayer = getLiveMatchDoubleCheckoutByPlayer(
      [{ id: 'player-1' }, { id: 'player-2' }],
      [
        visit({
          playerId: 'player-1',
          legIndex: 1,
          scoreBefore: 32,
          darts: [numberDart(16, DartMultiplier.Single)],
          visitScore: 16,
          scoreAfter: 16,
        }),
        visit({
          playerId: 'player-2',
          visitIndex: 1,
          legIndex: 1,
          scoreBefore: 40,
          darts: [numberDart(20, DartMultiplier.Double)],
          visitScore: 40,
          scoreAfter: 0,
          checkout: true,
        }),
        visit({
          playerId: 'player-1',
          visitIndex: 2,
          legIndex: 2,
          scoreBefore: 32,
          darts: [numberDart(16, DartMultiplier.Double)],
          visitScore: 32,
          scoreAfter: 0,
          checkout: true,
        }),
      ],
      { doubleIn: false, doubleOut: true },
    )

    expect(checkoutByPlayer).toEqual({
      'player-1': {
        doubleCheckout: { attempts: 2, successes: 1 },
        doubleCheckoutUnavailable: false,
      },
      'player-2': {
        doubleCheckout: { attempts: 1, successes: 1 },
        doubleCheckoutUnavailable: false,
      },
    })
  })
})
