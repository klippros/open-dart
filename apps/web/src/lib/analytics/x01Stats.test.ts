import { describe, expect, it } from 'vitest'
import { GameModeId, GameStatus } from '@open-dart/game/types/gameMode'
import type { GameSession } from '@open-dart/game/types/gameSession'
import { PlayerKind } from '@open-dart/game/types/player'
import { DartMultiplier } from '@open-dart/game/types/dart'
import { VisitInputMode } from '@open-dart/game/types/visit'
import { bullDart, numberDart } from '@open-dart/game/testHelpers'
import { computeX01Stats, FIVE_OH_ONE_START_SCORE } from '@open-dart/analytics/x01Stats'

const sampleVisit = (
  overrides: Partial<GameSession['visits'][number]> = {},
): GameSession['visits'][number] => ({
  visitIndex: 0,
  playerId: 'player-1',
  darts: [numberDart(20, DartMultiplier.Triple)],
  visitScore: 60,
  scoreBefore: 501,
  scoreAfter: 441,
  bust: false,
  checkout: false,
  ...overrides,
})

const sampleSession = (overrides: Partial<GameSession> = {}): GameSession => ({
  id: 'session-1',
  mode: GameModeId.X01,
  config: { startScore: 501, doubleIn: false, doubleOut: true },
  players: [{ id: 'player-1', name: 'You', kind: PlayerKind.Human }],
  visits: [sampleVisit()],
  status: GameStatus.Completed,
  startedAt: '2026-01-01T10:00:00.000Z',
  completedAt: '2026-01-10T10:00:00.000Z',
  ...overrides,
})

describe('x01Stats', () => {
  it('calculates scoring average until 170 separately from full leg average', () => {
    const stats = computeX01Stats([
      sampleSession({
        visits: [
          sampleVisit({
            visitScore: 100,
            scoreBefore: 501,
            scoreAfter: 401,
            darts: [numberDart(20, DartMultiplier.Triple), numberDart(20, DartMultiplier.Triple)],
          }),
          sampleVisit({
            visitIndex: 1,
            visitScore: 80,
            scoreBefore: 401,
            scoreAfter: 321,
            darts: [numberDart(20, DartMultiplier.Triple)],
          }),
          sampleVisit({
            visitIndex: 2,
            visitScore: 50,
            scoreBefore: 160,
            scoreAfter: 110,
            darts: [numberDart(20, DartMultiplier.Triple)],
          }),
          sampleVisit({
            visitIndex: 3,
            visitScore: 110,
            scoreBefore: 110,
            scoreAfter: 0,
            checkout: true,
            darts: [numberDart(20, DartMultiplier.Triple), numberDart(20, DartMultiplier.Triple)],
          }),
        ],
      }),
    ])

    expect(stats.fiveOhOne.threeDartAverage).toBeCloseTo(92.73, 1)
    expect(stats.fiveOhOne.threeDartAverageUntil170).toBe(90)
    expect(stats.fiveOhOne.threeDartAverageUntilDouble).toBeCloseTo(92.73, 1)
    expect(stats.fiveOhOne.bestLegAverage).toBeCloseTo(92.73, 1)
    expect(stats.fiveOhOne.checkoutLegCount).toBe(1)
    expect(stats.oneSeventy.legCount).toBe(0)
    expect(stats.all.legCount).toBe(1)
  })

  it('keeps 501 and 170 x01 stats separate and rolls other starts into all', () => {
    const stats = computeX01Stats([
      sampleSession({
        config: { startScore: FIVE_OH_ONE_START_SCORE, doubleIn: false, doubleOut: true },
        visits: [
          sampleVisit({ visitScore: 100, scoreBefore: 501, scoreAfter: 401 }),
          sampleVisit({
            visitIndex: 1,
            checkout: true,
            scoreAfter: 0,
            scoreBefore: 50,
            visitScore: 50,
            darts: [numberDart(20, DartMultiplier.Triple), numberDart(20, DartMultiplier.Triple)],
          }),
        ],
      }),
      sampleSession({
        id: '170',
        config: { startScore: 170, doubleIn: false, doubleOut: true },
        visits: [
          sampleVisit({
            checkout: true,
            scoreAfter: 0,
            scoreBefore: 170,
            visitScore: 170,
            darts: [
              numberDart(20, DartMultiplier.Triple),
              numberDart(20, DartMultiplier.Triple),
              bullDart(),
            ],
          }),
        ],
      }),
      sampleSession({
        id: '301',
        config: { startScore: 301, doubleIn: false, doubleOut: true },
        visits: [
          sampleVisit({ visitScore: 20, scoreBefore: 301, scoreAfter: 281 }),
          sampleVisit({
            visitIndex: 1,
            checkout: true,
            scoreAfter: 0,
            scoreBefore: 40,
            visitScore: 40,
            darts: [numberDart(20, DartMultiplier.Double)],
          }),
        ],
      }),
    ])

    expect(stats.fiveOhOne.legCount).toBe(1)
    expect(stats.fiveOhOne.threeDartAverage).toBe(90)
    expect(stats.fiveOhOne.bestLegAverage).toBe(90)
    expect(stats.fiveOhOne.avgDarts).toBe(3)
    expect(stats.fiveOhOne.lastPlayedAt).toBe('2026-01-01T10:00:00.000Z')

    expect(stats.oneSeventy.legCount).toBe(1)
    expect(stats.oneSeventy.avgDarts).toBe(3)
    expect(stats.oneSeventy.lastPlayedAt).toBe('2026-01-01T10:00:00.000Z')

    expect(stats.all.legCount).toBe(3)
  })

  it('calculates average until double excluding visits that start on a double', () => {
    const stats = computeX01Stats([
      sampleSession({
        visits: [
          sampleVisit({
            visitScore: 100,
            scoreBefore: 501,
            scoreAfter: 401,
            darts: [numberDart(20, DartMultiplier.Triple), numberDart(20, DartMultiplier.Triple)],
          }),
          sampleVisit({
            visitIndex: 1,
            visitScore: 80,
            scoreBefore: 401,
            scoreAfter: 321,
            darts: [numberDart(20, DartMultiplier.Triple)],
          }),
          sampleVisit({
            visitIndex: 2,
            visitScore: 29,
            scoreBefore: 61,
            scoreAfter: 32,
            darts: [numberDart(20, DartMultiplier.Single)],
          }),
          sampleVisit({
            visitIndex: 3,
            visitScore: 0,
            scoreBefore: 32,
            scoreAfter: 32,
            darts: [numberDart(16, DartMultiplier.Single)],
          }),
          sampleVisit({
            visitIndex: 4,
            visitScore: 32,
            scoreBefore: 32,
            scoreAfter: 0,
            checkout: true,
            darts: [numberDart(16, DartMultiplier.Double)],
          }),
        ],
      }),
    ])

    expect(stats.fiveOhOne.threeDartAverageUntil170).toBe(90)
    expect(stats.fiveOhOne.threeDartAverageUntilDouble).toBeCloseTo(69.67, 1)
  })

  it('leaves average until double empty for straight-out legs', () => {
    const stats = computeX01Stats([
      sampleSession({
        config: { startScore: 501, doubleIn: false, doubleOut: false },
        visits: [
          sampleVisit({ visitScore: 100, scoreBefore: 501, scoreAfter: 401 }),
          sampleVisit({
            visitIndex: 1,
            checkout: true,
            scoreAfter: 0,
            scoreBefore: 40,
            visitScore: 40,
          }),
        ],
      }),
    ])

    expect(stats.fiveOhOne.threeDartAverageUntilDouble).toBeNull()
  })

  it('tracks the best single-leg 3-dart average', () => {
    const stats = computeX01Stats([
      sampleSession({
        id: 'hot-leg',
        visits: [
          sampleVisit({ visitScore: 100, scoreBefore: 501, scoreAfter: 401 }),
          sampleVisit({ visitIndex: 1, visitScore: 100, scoreBefore: 401, scoreAfter: 301 }),
          sampleVisit({
            visitIndex: 2,
            checkout: true,
            visitScore: 100,
            scoreBefore: 100,
            scoreAfter: 0,
          }),
        ],
      }),
      sampleSession({
        id: 'cold-leg',
        visits: [
          sampleVisit({ visitScore: 40, scoreBefore: 501, scoreAfter: 461 }),
          sampleVisit({
            visitIndex: 1,
            checkout: true,
            visitScore: 40,
            scoreBefore: 40,
            scoreAfter: 0,
          }),
        ],
      }),
    ])

    expect(stats.fiveOhOne.threeDartAverage).toBeCloseTo(103.64, 1)
    expect(stats.fiveOhOne.bestLegAverage).toBeCloseTo(128.57, 1)
  })

  it('averages darts for checked-out legs within each x01 group', () => {
    const stats = computeX01Stats([
      sampleSession({
        config: { startScore: FIVE_OH_ONE_START_SCORE, doubleIn: false, doubleOut: true },
        visits: [
          sampleVisit({
            darts: [
              numberDart(20, DartMultiplier.Triple),
              numberDart(20, DartMultiplier.Triple),
              numberDart(20, DartMultiplier.Triple),
            ],
          }),
          sampleVisit({
            visitIndex: 1,
            checkout: true,
            scoreAfter: 0,
            scoreBefore: 50,
            visitScore: 50,
            darts: [numberDart(20, DartMultiplier.Triple), numberDart(20, DartMultiplier.Triple)],
          }),
        ],
      }),
      sampleSession({
        id: 'early-finish',
        finishedEarly: true,
        visits: [sampleVisit()],
      }),
    ])

    expect(stats.fiveOhOne.avgDarts).toBe(5)
    expect(stats.fiveOhOne.checkoutLegCount).toBe(1)
    expect(stats.fiveOhOne.legCount).toBe(2)
  })

  it('aggregates multi-leg matches as individual legs', () => {
    const stats = computeX01Stats([
      sampleSession({
        id: 'best-of-three',
        visits: [
          sampleVisit({
            visitScore: 100,
            scoreBefore: 501,
            scoreAfter: 401,
            legIndex: 1,
            darts: [numberDart(20, DartMultiplier.Triple), numberDart(20, DartMultiplier.Triple)],
          }),
          sampleVisit({
            visitIndex: 1,
            visitScore: 100,
            scoreBefore: 401,
            scoreAfter: 301,
            legIndex: 1,
          }),
          sampleVisit({
            visitIndex: 2,
            checkout: true,
            visitScore: 100,
            scoreBefore: 100,
            scoreAfter: 0,
            legIndex: 1,
            darts: [numberDart(20, DartMultiplier.Triple), numberDart(20, DartMultiplier.Triple)],
          }),
          sampleVisit({
            visitIndex: 3,
            visitScore: 40,
            scoreBefore: 501,
            scoreAfter: 461,
            legIndex: 2,
            darts: [numberDart(20, DartMultiplier.Single), numberDart(20, DartMultiplier.Single)],
          }),
          sampleVisit({
            visitIndex: 4,
            checkout: true,
            visitScore: 40,
            scoreBefore: 40,
            scoreAfter: 0,
            legIndex: 2,
            darts: [numberDart(20, DartMultiplier.Double)],
          }),
        ],
      }),
    ])

    // 380 points over 12 effective darts: (380 / 12) * 3 = 95
    expect(stats.fiveOhOne.threeDartAverage).toBe(95)
    expect(stats.fiveOhOne.legCount).toBe(2)
    expect(stats.fiveOhOne.checkoutLegCount).toBe(2)
    // Hot leg: 300 points over 8 effective darts = 112.5
    expect(stats.fiveOhOne.bestLegAverage).toBe(112.5)
    // Leg 1: 2+1+2 = 5 darts; leg 2: 2+1 = 3 darts → avg 4
    expect(stats.fiveOhOne.avgDarts).toBe(4)
  })

  it('excludes visit-score checkout legs from double checkout but keeps averages and dart counts', () => {
    const stats = computeX01Stats([
      sampleSession({
        visits: [
          sampleVisit({
            visitScore: 100,
            scoreBefore: 501,
            scoreAfter: 401,
            darts: [],
            inputMode: VisitInputMode.VisitScore,
          }),
          sampleVisit({
            visitIndex: 1,
            visitScore: 100,
            scoreBefore: 100,
            scoreAfter: 0,
            checkout: true,
            darts: [],
            inputMode: VisitInputMode.VisitScore,
          }),
        ],
      }),
    ])

    expect(stats.fiveOhOne.threeDartAverage).toBe(100)
    expect(stats.fiveOhOne.avgDarts).toBe(6)
    expect(stats.fiveOhOne.doubleCheckout).toEqual({ attempts: 0, successes: 0 })
    expect(stats.fiveOhOne.doubleCheckoutUnavailable).toBe(true)
    expect(stats.fiveOhOne.checkoutLegCount).toBe(1)
  })

  it('averages double checkout only from legs whose finish darts were logged', () => {
    const stats = computeX01Stats([
      sampleSession({
        id: 'mixed-finishes',
        visits: [
          sampleVisit({
            legIndex: 1,
            scoreBefore: 32,
            visitScore: 32,
            scoreAfter: 0,
            checkout: true,
            darts: [numberDart(16, DartMultiplier.Double)],
          }),
          sampleVisit({
            legIndex: 2,
            visitIndex: 1,
            scoreBefore: 40,
            visitScore: 40,
            scoreAfter: 0,
            checkout: true,
            darts: [],
            inputMode: VisitInputMode.VisitScore,
          }),
          sampleVisit({
            legIndex: 3,
            visitIndex: 2,
            scoreBefore: 32,
            visitScore: 32,
            scoreAfter: 0,
            checkout: true,
            darts: [numberDart(16, DartMultiplier.Double)],
          }),
          sampleVisit({
            legIndex: 4,
            visitIndex: 3,
            scoreBefore: 40,
            visitScore: 40,
            scoreAfter: 0,
            checkout: true,
            darts: [],
            inputMode: VisitInputMode.VisitScore,
          }),
          sampleVisit({
            legIndex: 5,
            visitIndex: 4,
            scoreBefore: 16,
            visitScore: 16,
            scoreAfter: 0,
            checkout: true,
            darts: [numberDart(8, DartMultiplier.Double)],
          }),
        ],
      }),
    ])

    expect(stats.fiveOhOne.doubleCheckout).toEqual({ attempts: 3, successes: 3 })
    expect(stats.fiveOhOne.doubleCheckoutUnavailable).toBe(false)
    expect(stats.fiveOhOne.legCount).toBe(5)
  })

  it('keeps double checkout available after visit totals above 170', () => {
    const stats = computeX01Stats([
      sampleSession({
        visits: [
          sampleVisit({
            visitScore: 180,
            scoreBefore: 501,
            scoreAfter: 321,
            darts: [],
            inputMode: VisitInputMode.VisitScore,
          }),
          sampleVisit({
            visitIndex: 1,
            visitScore: 40,
            scoreBefore: 40,
            scoreAfter: 0,
            checkout: true,
            darts: [numberDart(20, DartMultiplier.Double)],
          }),
        ],
      }),
    ])

    expect(stats.fiveOhOne.doubleCheckout).toEqual({ attempts: 1, successes: 1 })
    expect(stats.fiveOhOne.doubleCheckoutUnavailable).toBe(false)
  })

  it('limits every stat to legs that were checked out', () => {
    const sessions = [
      sampleSession({
        id: 'checked-out',
        visits: [
          sampleVisit({ visitScore: 100, scoreBefore: 501, scoreAfter: 401 }),
          sampleVisit({
            visitIndex: 1,
            checkout: true,
            visitScore: 40,
            scoreBefore: 40,
            scoreAfter: 0,
            darts: [numberDart(20, DartMultiplier.Double)],
          }),
        ],
      }),
      sampleSession({
        id: 'abandoned',
        startedAt: '2026-03-01T10:00:00.000Z',
        visits: [
          sampleVisit({
            visitScore: 180,
            scoreBefore: 501,
            scoreAfter: 321,
            darts: [
              numberDart(20, DartMultiplier.Triple),
              numberDart(20, DartMultiplier.Triple),
              numberDart(20, DartMultiplier.Triple),
            ],
          }),
          sampleVisit({
            visitIndex: 1,
            visitScore: 16,
            scoreBefore: 32,
            scoreAfter: 16,
            darts: [numberDart(16, DartMultiplier.Single)],
          }),
        ],
      }),
      sampleSession({
        id: '301-checkout',
        config: { startScore: 301, doubleIn: false, doubleOut: true },
        visits: [
          sampleVisit({
            checkout: true,
            visitScore: 40,
            scoreBefore: 40,
            scoreAfter: 0,
            darts: [numberDart(20, DartMultiplier.Double)],
          }),
        ],
      }),
    ]

    const filtered = computeX01Stats(sessions, { checkedOutOnly: true })

    expect(filtered.fiveOhOne.legCount).toBe(1)
    expect(filtered.fiveOhOne.checkoutLegCount).toBe(1)
    expect(filtered.fiveOhOne.threeDartAverage).toBe(105)
    expect(filtered.fiveOhOne.bestLegAverage).toBe(105)
    expect(filtered.fiveOhOne.thrown180).toBe(0)
    expect(filtered.fiveOhOne.highestVisit).toBe(100)
    expect(filtered.fiveOhOne.highestCheckout).toBe(40)
    expect(filtered.fiveOhOne.avgDarts).toBe(2)
    expect(filtered.fiveOhOne.doubleCheckout).toEqual({ attempts: 1, successes: 1 })
    expect(filtered.fiveOhOne.lastPlayedAt).toBe('2026-01-01T10:00:00.000Z')
    expect(filtered.oneSeventy.legCount).toBe(0)
    expect(filtered.all.legCount).toBe(2)

    const unfiltered = computeX01Stats(sessions)

    expect(unfiltered.fiveOhOne.legCount).toBe(2)
    expect(unfiltered.fiveOhOne.thrown180).toBe(1)
    expect(unfiltered.fiveOhOne.highestVisit).toBe(180)
    expect(unfiltered.fiveOhOne.doubleCheckout).toEqual({ attempts: 2, successes: 1 })
    expect(unfiltered.all.legCount).toBe(3)
  })
})
