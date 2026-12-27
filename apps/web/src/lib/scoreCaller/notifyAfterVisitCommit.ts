import type { AppGameController } from '@open-dart/game/game/createSession'
import type { Visit } from '@open-dart/game/types/visit'

export interface ScoreCallerCallbacks {
  onVisitCommitted?: (visit: Visit, controller: AppGameController) => void
  onTurnStarted?: (controller: AppGameController) => void
  onLegStarted?: (controller: AppGameController) => void
  onUndo?: (sessionId: string) => void
}

export const notifyAfterVisitCommit = (
  current: AppGameController,
  next: AppGameController,
  visit: Visit,
  callbacks: ScoreCallerCallbacks,
): void => {
  callbacks.onVisitCommitted?.(visit, next)

  const legAdvanced =
    next.session.matchProgress?.currentLeg !== current.session.matchProgress?.currentLeg

  if (legAdvanced) {
    callbacks.onLegStarted?.(next)
    return
  }

  const turnAdvanced = next.turnIndex !== current.turnIndex

  if (turnAdvanced) {
    callbacks.onTurnStarted?.(next)
  }
}
