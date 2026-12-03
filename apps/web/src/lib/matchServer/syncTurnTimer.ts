import { supportsOnlineAsyncPlay } from '@open-dart/game/game/onlineMatchSetup'
import type { GameModeId } from '@open-dart/game/types/gameMode'
import { ASYNC_VISIT_STALL_MS, resolveTurnAnchorMs } from './startAsyncEligibility'
import { MatchStatus, PlayMode } from './types'

export interface SyncTurnTimer {
  playerId: string
  anchorMs: number
  durationMs: number
}

export interface ResolveSyncTurnTimerInput {
  status: MatchStatus
  playMode: PlayMode
  mode: GameModeId
  pendingFinalization: boolean
  activePlayerId: string | null
  startedAt: number | null
  players: readonly { lastVisitAt: number | null }[]
}

/**
 * Resolves the active 60s turn timer shown during live synchronous online play
 * for game modes that can transition to async mode.
 */
export const resolveSyncTurnTimer = (input: ResolveSyncTurnTimerInput): SyncTurnTimer | null => {
  if (
    input.status !== MatchStatus.Active ||
    input.playMode !== PlayMode.Synchronous ||
    !supportsOnlineAsyncPlay(input.mode) ||
    input.pendingFinalization ||
    input.activePlayerId === null
  ) {
    return null
  }

  const anchorMs = resolveTurnAnchorMs(input.startedAt, input.players)

  if (anchorMs === null) {
    return null
  }

  return {
    playerId: input.activePlayerId,
    anchorMs,
    durationMs: ASYNC_VISIT_STALL_MS,
  }
}

export interface TurnTimerAnimationTiming {
  elapsedMs: number
  remainingMs: number
}

/**
 * Computes clamped elapsed/remaining milliseconds for animating the turn outline
 * from a wall-clock timestamp.
 */
export const computeTurnTimerTiming = (
  timer: Pick<SyncTurnTimer, 'anchorMs' | 'durationMs'>,
  nowMs: number,
): TurnTimerAnimationTiming => {
  const elapsedMs = Math.min(timer.durationMs, Math.max(0, nowMs - timer.anchorMs))

  return {
    elapsedMs,
    remainingMs: timer.durationMs - elapsedMs,
  }
}
