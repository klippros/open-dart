import { describe, expect, it } from 'vitest'
import { GameModeId, GameStatus } from '@open-dart/game/types/gameMode'
import type { GameSession } from '@open-dart/game/types/gameSession'
import { PlayerKind } from '@open-dart/game/types/player'
import { DartMultiplier } from '@open-dart/game/types/dart'
import { AroundTheClockAimMode } from '@open-dart/game/types/aroundTheClock'
import { numberDart, missDart, outerBullDart } from '@open-dart/game/testHelpers'
import type { AroundTheClockTargetAttempt } from '@open-dart/analytics/aroundTheClockTargetHits'
import {
  computeAroundTheClockSingleSessionStats,
  computeAroundTheClockSingleSessionTargets,
  aggregatePerTargetStats,
  aggregateAroundTheClockSessionStats,
  formatAroundTheClockLiveStatsLabel,
  getAroundTheClockLiveStats,
} from '@open-dart/analytics/aroundTheClockStats'

const sampleSession = (overrides: Partial<GameSession> = {}): GameSession => ({
  id: 'session-1',
  mode: GameModeId.AroundTheClock,
  config: { finishOnBull: true, aimMode: AroundTheClockAimMode.Any },
  players: [{ id: 'player-1', name: 'You', kind: PlayerKind.Human }],
  visits: [],
  status: GameStatus.Completed,
  startedAt: '2026-01-01T10:00:00.000Z',
  completedAt: '2026-01-10T10:00:00.000Z',
  ...overrides,
})

describe('aroundTheClockStats', () => {
  it('aggregates per-target stats from attempts', () => {
    const attempts: AroundTheClockTargetAttempt[] = [
      { targetIndex: 0, label: '1', dartsToHit: 1, hit: true },
      { targetIndex: 0, label: '1', dartsToHit: 3, hit: true },
      { targetIndex: 1, label: '2', dartsToHit: null, hit: false },
      { targetIndex: 1, label: '2', dartsToHit: 2, hit: true },
    ]

    const targets = aggregatePerTargetStats(attempts)

    expect(targets[0]).toMatchObject({
      label: '1',
      attemptCount: 2,
      hitCount: 2,
      avgDartsPerHit: 2,
      bestDarts: 1,
    })
    expect(targets[1]).toMatchObject({
      label: '2',
      attemptCount: 2,
      hitCount: 1,
      avgDartsPerHit: 2,
      bestDarts: 2,
    })
    expect(targets[2]).toMatchObject({
      label: '3',
      attemptCount: 0,
      hitCount: 0,
      avgDartsPerHit: null,
      bestDarts: null,
    })
  })

  it('tracks live darts thrown, current-target darts, and average per completed target', () => {
    const visits = [
      {
        visitIndex: 0,
        playerId: 'player-1',
        darts: [numberDart(1, DartMultiplier.Single), missDart(), missDart()],
        visitScore: 1,
        scoreBefore: 0,
        scoreAfter: 1,
        bust: false,
        checkout: false,
      },
    ]

    const stats = getAroundTheClockLiveStats(
      visits,
      'player-1',
      1,
      [numberDart(2, DartMultiplier.Single)],
      AroundTheClockAimMode.Any,
      true,
    )

    expect(stats).toEqual({
      dartsThrown: 4,
      dartsOnCurrentTarget: 0,
      avgDartsPerTarget: 2,
    })
    expect(formatAroundTheClockLiveStatsLabel(stats)).toBe('0 on target · 2.0 avg')
  })

  it('counts pending misses toward the current target', () => {
    const visits = [
      {
        visitIndex: 0,
        playerId: 'player-1',
        darts: [numberDart(1, DartMultiplier.Single), missDart(), missDart()],
        visitScore: 1,
        scoreBefore: 0,
        scoreAfter: 1,
        bust: false,
        checkout: false,
      },
    ]

    const stats = getAroundTheClockLiveStats(
      visits,
      'player-1',
      1,
      [missDart(), missDart()],
      AroundTheClockAimMode.Any,
      true,
    )

    expect(stats).toEqual({
      dartsThrown: 5,
      dartsOnCurrentTarget: 4,
      avgDartsPerTarget: 5,
    })
    expect(formatAroundTheClockLiveStatsLabel(stats)).toBe('4 on target · 5.0 avg')
  })

  it('computes per-target darts for a single session', () => {
    const targets = computeAroundTheClockSingleSessionTargets(
      sampleSession({
        visits: [
          {
            visitIndex: 0,
            playerId: 'player-1',
            darts: [
              numberDart(1, DartMultiplier.Single),
              missDart(),
              numberDart(2, DartMultiplier.Single),
            ],
            visitScore: 3,
            scoreBefore: 0,
            scoreAfter: 2,
            bust: false,
            checkout: false,
          },
        ],
      }),
    )

    expect(targets?.[0]).toMatchObject({
      label: '1',
      attemptCount: 1,
      hitCount: 1,
      avgDartsPerHit: 1,
      bestDarts: 1,
    })
    expect(targets?.[1]).toMatchObject({
      label: '2',
      attemptCount: 2,
      hitCount: 1,
      avgDartsPerHit: 2,
      bestDarts: 2,
    })
    expect(targets?.[2]).toMatchObject({
      label: '3',
      attemptCount: 0,
      hitCount: 0,
      avgDartsPerHit: null,
      bestDarts: null,
    })
  })

  it('returns null per-target stats outside Around the Clock', () => {
    expect(
      computeAroundTheClockSingleSessionTargets(
        sampleSession({
          mode: GameModeId.X01,
        }),
      ),
    ).toBeNull()
  })

  it('computes avg darts per field from total darts and completed fields', () => {
    const stats = computeAroundTheClockSingleSessionStats(
      sampleSession({
        visits: [
          {
            visitIndex: 0,
            playerId: 'player-1',
            darts: [
              numberDart(1, DartMultiplier.Single),
              numberDart(2, DartMultiplier.Single),
              numberDart(3, DartMultiplier.Single),
            ],
            visitScore: 6,
            scoreBefore: 0,
            scoreAfter: 3,
            bust: false,
            checkout: false,
          },
        ],
      }),
    )

    expect(stats).toMatchObject({
      dartsThrown: 3,
      fieldsCompleted: 3,
      totalFields: 21,
      avgDartsPerField: 1,
      isComplete: false,
      currentTargetLabel: '4',
    })
  })

  it('computes avg darts per field for a partial session', () => {
    const stats = computeAroundTheClockSingleSessionStats(
      sampleSession({
        finishedEarly: true,
        visits: [
          {
            visitIndex: 0,
            playerId: 'player-1',
            darts: [
              numberDart(1, DartMultiplier.Single),
              numberDart(2, DartMultiplier.Single),
              numberDart(3, DartMultiplier.Single),
            ],
            visitScore: 6,
            scoreBefore: 0,
            scoreAfter: 3,
            bust: false,
            checkout: false,
          },
          {
            visitIndex: 1,
            playerId: 'player-1',
            darts: [missDart(), missDart()],
            visitScore: 0,
            scoreBefore: 3,
            scoreAfter: 3,
            bust: false,
            checkout: false,
          },
        ],
      }),
    )

    expect(stats).toMatchObject({
      dartsThrown: 5,
      fieldsCompleted: 3,
      avgDartsPerField: 5 / 3,
      isComplete: false,
      currentTargetLabel: '4',
    })
  })

  it('computes avg darts per field for a completed session', () => {
    const darts = [
      ...Array.from({ length: 20 }, (_, index) => numberDart(index + 1, DartMultiplier.Single)),
      outerBullDart(DartMultiplier.Single),
    ]

    const stats = computeAroundTheClockSingleSessionStats(
      sampleSession({
        visits: [
          {
            visitIndex: 0,
            playerId: 'player-1',
            darts,
            visitScore: 21,
            scoreBefore: 0,
            scoreAfter: 21,
            bust: false,
            checkout: true,
          },
        ],
      }),
    )

    expect(stats).toMatchObject({
      dartsThrown: 21,
      fieldsCompleted: 21,
      avgDartsPerField: 1,
      isComplete: true,
    })
  })

  it('aggregates best darts per field as the lowest session average', () => {
    const sessions = [
      sampleSession({
        id: 'session-complete',
        visits: [
          {
            visitIndex: 0,
            playerId: 'player-1',
            darts: [
              numberDart(1, DartMultiplier.Single),
              numberDart(2, DartMultiplier.Single),
              numberDart(3, DartMultiplier.Single),
              numberDart(4, DartMultiplier.Single),
            ],
            visitScore: 10,
            scoreBefore: 0,
            scoreAfter: 4,
            bust: false,
            checkout: true,
          },
        ],
      }),
      sampleSession({
        id: 'session-partial',
        finishedEarly: true,
        visits: [
          {
            visitIndex: 0,
            playerId: 'player-1',
            darts: [numberDart(1, DartMultiplier.Single), numberDart(2, DartMultiplier.Single)],
            visitScore: 3,
            scoreBefore: 0,
            scoreAfter: 2,
            bust: false,
            checkout: false,
          },
        ],
      }),
    ]

    const aggregated = aggregateAroundTheClockSessionStats(sessions, AroundTheClockAimMode.Any)

    expect(aggregated).toMatchObject({
      avgDartsPerField: (1 + 1) / 2,
      bestDartsPerField: 1,
    })
  })

  it('aggregates per-target attempt count and best darts across visits', () => {
    const aggregated = aggregateAroundTheClockSessionStats(
      [
        sampleSession({
          visits: [
            {
              visitIndex: 0,
              playerId: 'player-1',
              darts: [missDart(), missDart(), missDart()],
              visitScore: 0,
              scoreBefore: 0,
              scoreAfter: 0,
              bust: false,
              checkout: false,
            },
            {
              visitIndex: 1,
              playerId: 'player-1',
              darts: [numberDart(1, DartMultiplier.Single)],
              visitScore: 1,
              scoreBefore: 0,
              scoreAfter: 1,
              bust: false,
              checkout: false,
            },
          ],
        }),
      ],
      AroundTheClockAimMode.Any,
    )

    expect(aggregated.targets[0]).toMatchObject({
      label: '1',
      attemptCount: 4,
      hitCount: 1,
      bestDarts: 4,
      avgDartsPerHit: 4,
    })
  })
})
