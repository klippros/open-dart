import { describe, expect, it } from 'vitest'
import { GameModeId } from '@open-dart/game/types/gameMode'
import { ASYNC_VISIT_STALL_MS } from './startAsyncEligibility'
import { computeTurnTimerTiming, resolveSyncTurnTimer } from './syncTurnTimer'
import { MatchStatus, PlayMode } from './types'

const baseInput = () => ({
  status: MatchStatus.Active,
  playMode: PlayMode.Synchronous,
  mode: GameModeId.X01,
  pendingFinalization: false,
  activePlayerId: 'player-1',
  startedAt: 10_000,
  players: [{ lastVisitAt: null }, { lastVisitAt: null }],
})

describe('resolveSyncTurnTimer', () => {
  it('returns the match-start anchor before the first visit in X01', () => {
    expect(resolveSyncTurnTimer(baseInput())).toEqual({
      playerId: 'player-1',
      anchorMs: 10_000,
      durationMs: ASYNC_VISIT_STALL_MS,
    })
  })

  it('uses the latest player lastVisitAt as the turn anchor in Bull Run', () => {
    expect(
      resolveSyncTurnTimer({
        ...baseInput(),
        mode: GameModeId.BullRun,
        activePlayerId: 'player-2',
        players: [{ lastVisitAt: 25_000 }, { lastVisitAt: 18_000 }],
      }),
    ).toEqual({
      playerId: 'player-2',
      anchorMs: 25_000,
      durationMs: ASYNC_VISIT_STALL_MS,
    })
  })

  it('returns null for modes without async mode (Hunter and Claim the Board)', () => {
    expect(resolveSyncTurnTimer({ ...baseInput(), mode: GameModeId.Hunter })).toBeNull()
    expect(resolveSyncTurnTimer({ ...baseInput(), mode: GameModeId.ClaimTheBoard })).toBeNull()
  })

  it('returns null when the match is not active or not in sync mode', () => {
    expect(resolveSyncTurnTimer({ ...baseInput(), status: MatchStatus.Waiting })).toBeNull()
    expect(resolveSyncTurnTimer({ ...baseInput(), status: MatchStatus.Completed })).toBeNull()
    expect(resolveSyncTurnTimer({ ...baseInput(), status: MatchStatus.Cancelled })).toBeNull()
    expect(resolveSyncTurnTimer({ ...baseInput(), playMode: PlayMode.Asynchronous })).toBeNull()
  })

  it('returns null during pending finalization or when activePlayerId / anchor is missing', () => {
    expect(resolveSyncTurnTimer({ ...baseInput(), pendingFinalization: true })).toBeNull()
    expect(resolveSyncTurnTimer({ ...baseInput(), activePlayerId: null })).toBeNull()
    expect(resolveSyncTurnTimer({ ...baseInput(), startedAt: null })).toBeNull()
  })
})

describe('computeTurnTimerTiming', () => {
  it('clamps negative skew to zero elapsed', () => {
    expect(computeTurnTimerTiming({ anchorMs: 10_000, durationMs: 60_000 }, 8_500)).toEqual({
      elapsedMs: 0,
      remainingMs: 60_000,
    })
  })

  it('computes elapsed and remaining mid-turn', () => {
    expect(computeTurnTimerTiming({ anchorMs: 10_000, durationMs: 60_000 }, 25_000)).toEqual({
      elapsedMs: 15_000,
      remainingMs: 45_000,
    })
  })

  it('clamps elapsed to duration once the 60s window expires', () => {
    expect(computeTurnTimerTiming({ anchorMs: 10_000, durationMs: 60_000 }, 95_000)).toEqual({
      elapsedMs: 60_000,
      remainingMs: 0,
    })
  })
})
