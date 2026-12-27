import { describe, expect, it, vi } from 'vitest'
import { DartMultiplier } from '@open-dart/game/types/dart'
import { GameModeId } from '@open-dart/game/types/gameMode'
import { PlayerKind } from '@open-dart/game/types/player'
import { createGameController } from '@open-dart/game/game/createSession'
import { createPlayer } from '@open-dart/game/game/playerFactory'
import { numberDart } from '@open-dart/game/testHelpers'
import { notifyAfterVisitCommit } from './notifyAfterVisitCommit'

describe('notifyAfterVisitCommit', () => {
  const smith = createPlayer('Smith', PlayerKind.Human, 'smith')
  const jones = createPlayer('Jones', PlayerKind.Human, 'jones')

  it('announces the visit, then the next turn', () => {
    const current = createGameController({
      mode: GameModeId.X01,
      players: [smith, jones],
      matchFormat: { legsToWin: 2, startingPlayerIndex: 0 },
    })
    const next = current.recordVisitScore(60)
    const visit = next.session.visits.at(-1)
    const onVisitCommitted = vi.fn()
    const onTurnStarted = vi.fn()
    const onLegStarted = vi.fn()

    if (visit === undefined) {
      throw new Error('expected a committed visit')
    }

    notifyAfterVisitCommit(current, next, visit, {
      onVisitCommitted,
      onTurnStarted,
      onLegStarted,
    })

    expect(onVisitCommitted).toHaveBeenCalledWith(visit, next)
    expect(onTurnStarted).toHaveBeenCalledWith(next)
    expect(onLegStarted).not.toHaveBeenCalled()
  })

  it('announces the visit, then the next leg, and skips the turn callback', () => {
    const current = createGameController({
      mode: GameModeId.X01,
      config: { startScore: 40, doubleIn: false, doubleOut: true },
      players: [smith, jones],
      matchFormat: { legsToWin: 2, startingPlayerIndex: 0 },
    })
    const next = current.recordDart(numberDart(20, DartMultiplier.Double))
    const visit = next.session.visits.at(-1)
    const onVisitCommitted = vi.fn()
    const onTurnStarted = vi.fn()
    const onLegStarted = vi.fn()

    if (visit === undefined) {
      throw new Error('expected a committed visit')
    }

    notifyAfterVisitCommit(current, next, visit, {
      onVisitCommitted,
      onTurnStarted,
      onLegStarted,
    })

    expect(onVisitCommitted).toHaveBeenCalledWith(visit, next)
    expect(onLegStarted).toHaveBeenCalledWith(next)
    expect(onTurnStarted).not.toHaveBeenCalled()
  })
})
