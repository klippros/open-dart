import { describe, expect, it } from 'vitest'
import { GameModeId, GameStatus } from '@open-dart/game/types/gameMode'
import type { GameSession } from '@open-dart/game/types/gameSession'
import { PlayerKind } from '@open-dart/game/types/player'
import { DartMultiplier } from '@open-dart/game/types/dart'
import { AroundTheClockAimMode } from '@open-dart/game/types/aroundTheClock'
import { numberDart, bullDart } from '@open-dart/game/testHelpers'
import { computePracticeStats } from '@open-dart/analytics/practiceStats'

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

describe('practiceStats', () => {
  it('summarizes checkout practice modes by visit checkout rate', () => {
    const stats = computePracticeStats([
      sampleSession({
        mode: GameModeId.OneTwentyOne,
        config: {
          startScore: 121,
          increment: 1,
          startingLives: 3,
          maxVisitsPerTarget: 3,
          doubleOut: true,
        },
        startedAt: '2026-01-05T10:00:00.000Z',
        visits: [
          sampleVisit({
            checkout: true,
            scoreBefore: 121,
            scoreAfter: 122,
            visitScore: 121,
            metadata: { roundTarget: 121 },
          }),
          sampleVisit({
            visitIndex: 1,
            checkout: false,
            scoreBefore: 122,
            scoreAfter: 121,
            visitScore: 0,
            bust: true,
            metadata: { roundTarget: 122, roundFailed: true },
          }),
        ],
      }),
    ])

    expect(stats.checkout).toEqual([
      expect.objectContaining({
        mode: GameModeId.OneTwentyOne,
        checkoutRate: 50,
        checkoutSuccesses: 1,
        checkoutAttempts: 2,
        gameCount: 1,
        visitCount: 2,
        avgCheckoutsPerGame: 1,
        bestCheckoutsPerGame: 1,
        highestCheckout: 121,
        lastPlayedAt: '2026-01-05T10:00:00.000Z',
      }),
    ])
  })

  it('uses per-visit checkout rate for 10 up 1 down', () => {
    const stats = computePracticeStats([
      sampleSession({
        mode: GameModeId.TenUpOneDown,
        config: {
          startScore: 60,
          incrementUp: 10,
          decrementDown: 1,
          minScore: 2,
          doubleOut: true,
        },
        startedAt: '2026-01-05T10:00:00.000Z',
        visits: [
          sampleVisit({
            checkout: true,
            scoreBefore: 60,
            scoreAfter: 70,
            visitScore: 60,
          }),
          sampleVisit({
            visitIndex: 1,
            checkout: false,
            scoreBefore: 70,
            scoreAfter: 69,
            visitScore: 0,
            bust: true,
          }),
        ],
      }),
    ])

    expect(stats.checkout).toEqual([
      expect.objectContaining({
        mode: GameModeId.TenUpOneDown,
        checkoutRate: 50,
        checkoutSuccesses: 1,
        checkoutAttempts: 2,
        highestCheckout: 60,
      }),
    ])
  })

  it('tracks best checkouts and highest completed target across 121 sessions', () => {
    const stats = computePracticeStats([
      sampleSession({
        mode: GameModeId.OneTwentyOne,
        config: {
          startScore: 121,
          increment: 1,
          startingLives: 3,
          maxVisitsPerTarget: 3,
          doubleOut: true,
        },
        startedAt: '2026-01-05T10:00:00.000Z',
        visits: [
          sampleVisit({
            checkout: true,
            scoreBefore: 121,
            scoreAfter: 122,
            visitScore: 121,
            metadata: { roundTarget: 121 },
          }),
          sampleVisit({
            visitIndex: 1,
            checkout: true,
            scoreBefore: 40,
            scoreAfter: 131,
            visitScore: 40,
            metadata: { roundTarget: 130 },
          }),
        ],
      }),
      sampleSession({
        id: 'session-2',
        mode: GameModeId.OneTwentyOne,
        config: {
          startScore: 121,
          increment: 1,
          startingLives: 3,
          maxVisitsPerTarget: 3,
          doubleOut: true,
        },
        startedAt: '2026-01-06T10:00:00.000Z',
        visits: [
          sampleVisit({
            checkout: true,
            scoreBefore: 40,
            scoreAfter: 141,
            visitScore: 40,
            metadata: { roundTarget: 140 },
          }),
        ],
      }),
    ])

    expect(stats.checkout).toEqual([
      expect.objectContaining({
        mode: GameModeId.OneTwentyOne,
        gameCount: 2,
        avgCheckoutsPerGame: 1.5,
        bestCheckoutsPerGame: 2,
        highestCheckout: 140,
        lastPlayedAt: '2026-01-06T10:00:00.000Z',
      }),
    ])
  })

  it('summarizes bob27 with final scores and hit rate', () => {
    const stats = computePracticeStats([
      sampleSession({
        mode: GameModeId.Bob27,
        config: { startScore: 27 },
        visits: [
          sampleVisit({
            scoreAfter: 54,
            visitScore: 27,
            metadata: { targetLabel: 'D1', hit: true, hitCount: 1 },
          }),
        ],
      }),
      sampleSession({
        id: 'session-2',
        mode: GameModeId.Bob27,
        config: { startScore: 27 },
        visits: [
          sampleVisit({
            scoreAfter: -4,
            visitScore: -8,
            metadata: { targetLabel: 'D4', hit: false, hitCount: 0 },
          }),
        ],
      }),
    ])

    expect(stats.other).toEqual([
      expect.objectContaining({
        mode: GameModeId.Bob27,
        gameCount: 2,
        avgFinalScore: 25,
        bestFinalScore: 54,
        hitRate: 50,
        avgHitsPerVisit: 0.5,
        bestHitsPerVisit: 1,
        avgDoublesPerGame: 0.5,
        bestDoublesPerGame: 1,
      }),
    ])
  })

  it('summarizes claim the board hit and field stats', () => {
    const stats = computePracticeStats([
      sampleSession({
        mode: GameModeId.ClaimTheBoard,
        config: { aimMode: AroundTheClockAimMode.Any },
        visits: [
          sampleVisit({
            visitScore: 20,
            scoreAfter: 20,
            metadata: { hitCount: 1, hit: true, targetLabel: '20' },
          }),
          sampleVisit({
            visitIndex: 1,
            visitScore: 40,
            scoreAfter: 60,
            metadata: { hitCount: 2, hit: true, targetLabel: '19' },
          }),
          sampleVisit({
            visitIndex: 2,
            visitScore: 0,
            scoreAfter: 60,
            metadata: { hitCount: 0, hit: false, targetLabel: '18' },
          }),
        ],
      }),
      sampleSession({
        id: 'session-2',
        mode: GameModeId.ClaimTheBoard,
        config: { aimMode: AroundTheClockAimMode.Any },
        visits: [
          sampleVisit({
            visitScore: 60,
            scoreAfter: 60,
            metadata: { hitCount: 3, hit: true, targetLabel: '20' },
          }),
        ],
      }),
    ])

    expect(stats.other).toEqual([
      expect.objectContaining({
        mode: GameModeId.ClaimTheBoard,
        gameCount: 2,
        avgHitsPerVisit: 1.5,
        avgFieldsClaimedPerGame: 1.5,
        avgFieldsHitOncePerGame: 0.5,
        avgFieldsHitTwicePerGame: 0.5,
        avgFieldsHitThricePerGame: 0.5,
        avgFinalScore: 60,
      }),
    ])
  })

  it('summarizes around the clock per aim mode with per-target stats', () => {
    const stats = computePracticeStats([
      sampleSession({
        mode: GameModeId.AroundTheClock,
        config: { finishOnBull: true, aimMode: AroundTheClockAimMode.Any },
        startedAt: '2026-01-01T10:00:00.000Z',
        visits: [
          sampleVisit({
            scoreBefore: 0,
            scoreAfter: 1,
            darts: [
              numberDart(1, DartMultiplier.Single),
              numberDart(1, DartMultiplier.Single),
              numberDart(1, DartMultiplier.Single),
            ],
          }),
          sampleVisit({
            visitIndex: 1,
            checkout: true,
            scoreBefore: 20,
            scoreAfter: 21,
            darts: [bullDart()],
          }),
        ],
      }),
      sampleSession({
        id: 'early',
        mode: GameModeId.AroundTheClock,
        config: { finishOnBull: true, aimMode: AroundTheClockAimMode.Any },
        startedAt: '2026-01-03T10:00:00.000Z',
        finishedEarly: true,
        visits: [
          sampleVisit({
            darts: [numberDart(1, DartMultiplier.Single), numberDart(1, DartMultiplier.Single)],
          }),
        ],
      }),
      sampleSession({
        id: 'doubles',
        mode: GameModeId.AroundTheClock,
        config: { finishOnBull: true, aimMode: AroundTheClockAimMode.Doubles },
        startedAt: '2026-01-10T10:00:00.000Z',
        finishedEarly: true,
        visits: [
          sampleVisit({
            scoreBefore: 0,
            scoreAfter: 0,
            darts: [numberDart(1, DartMultiplier.Single)],
          }),
        ],
      }),
    ])

    const anyStats = stats.other.find(
      (entry) =>
        entry.mode === GameModeId.AroundTheClock &&
        'aimMode' in entry &&
        entry.aimMode === AroundTheClockAimMode.Any,
    )
    const doublesStats = stats.other.find(
      (entry) =>
        entry.mode === GameModeId.AroundTheClock &&
        'aimMode' in entry &&
        entry.aimMode === AroundTheClockAimMode.Doubles,
    )

    expect(anyStats).toEqual(
      expect.objectContaining({
        mode: GameModeId.AroundTheClock,
        aimMode: AroundTheClockAimMode.Any,
        gameCount: 2,
        completedCount: 1,
        completionRate: 50,
        avgDartsFullRun: 4,
        bestDartsFullRun: 4,
        lastPlayedAt: '2026-01-03T10:00:00.000Z',
      }),
    )
    expect(anyStats && 'targets' in anyStats && anyStats.targets[0]).toMatchObject({
      label: '1',
      attemptCount: 1,
      hitCount: 1,
      bestDarts: 1,
    })
    expect(doublesStats).toEqual(
      expect.objectContaining({
        aimMode: AroundTheClockAimMode.Doubles,
        gameCount: 1,
        completedCount: 0,
        completionRate: 0,
        lastPlayedAt: '2026-01-10T10:00:00.000Z',
      }),
    )
  })

  it('groups legacy sessions without aim mode as any', () => {
    const stats = computePracticeStats([
      sampleSession({
        mode: GameModeId.AroundTheClock,
        config: { finishOnBull: true },
        visits: [
          sampleVisit({
            scoreBefore: 0,
            scoreAfter: 1,
            darts: [numberDart(1, DartMultiplier.Single)],
          }),
        ],
      }),
    ])

    expect(stats.other).toEqual([
      expect.objectContaining({
        mode: GameModeId.AroundTheClock,
        aimMode: AroundTheClockAimMode.Any,
        gameCount: 1,
      }),
    ])
  })
})
