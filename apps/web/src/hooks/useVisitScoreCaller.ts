import { useCallback, useEffect, useMemo, useRef } from 'react'
import type { AppGameController } from '@open-dart/game/game/createSession'
import { supportsScoreCaller } from '@open-dart/game/game/gameModeDefinitions'
import type { GameModeId } from '@open-dart/game/types/gameMode'
import {
  announceCalloutOnce,
  clearAnnouncedCallouts,
  visitEndCalloutKey,
} from '../lib/scoreCaller/announceCallout'
import { announceLegStartCallout } from '../lib/scoreCaller/announceLegStartCallout'
import {
  announceVisitStartCallout,
  isSoloPracticeSession,
} from '../lib/scoreCaller/announceVisitStartCallout'
import {
  buildVisitEndCallout,
  createVisitEndCalloutContext,
} from '../lib/scoreCaller/buildVisitEndCallout'
import { cancelCallouts } from '../lib/scoreCaller/speakCallout'
import type { ScoreCallerCallbacks } from '../lib/scoreCaller/notifyAfterVisitCommit'
import { useSettings } from './settingsContext'

export type { ScoreCallerCallbacks }

export interface VisitScoreCallerOptions {
  /** When set, "You require" is spoken only for this player's turn. */
  requireForPlayerId?: string
}

export const useVisitScoreCaller = (
  mode: GameModeId,
  options: VisitScoreCallerOptions = {},
): ScoreCallerCallbacks => {
  const { scoreCallerEnabled } = useSettings()
  const { requireForPlayerId } = options

  const handleUndo = useCallback((sessionId: string) => {
    cancelCallouts()

    if (sessionId !== '') {
      clearAnnouncedCallouts(sessionId)
    }
  }, [])

  return useMemo((): ScoreCallerCallbacks => {
    if (!scoreCallerEnabled || !supportsScoreCaller(mode)) {
      return {
        onUndo: handleUndo,
      }
    }

    const shouldAnnounceRequire = (controller: AppGameController): boolean =>
      requireForPlayerId === undefined || controller.activePlayerId === requireForPlayerId

    return {
      onVisitCommitted: (visit, controller) => {
        const endPhrase = buildVisitEndCallout(
          visit,
          controller.session,
          createVisitEndCalloutContext(controller.session, controller.isComplete),
        )
        announceCalloutOnce(
          visitEndCalloutKey(controller.session.id, visit.visitIndex, visit.playerId),
          endPhrase,
        )

        if (!controller.isComplete && isSoloPracticeSession(controller.session)) {
          announceVisitStartCallout(controller)
        }
      },
      onTurnStarted: (controller) => {
        if (shouldAnnounceRequire(controller)) {
          announceVisitStartCallout(controller)
        }
      },
      onLegStarted: (controller) => {
        announceLegStartCallout(controller, { includeRequire: shouldAnnounceRequire(controller) })
      },
      onUndo: handleUndo,
    }
  }, [handleUndo, mode, requireForPlayerId, scoreCallerEnabled])
}

export const useScoreCallerInitialLeg = (
  controller: AppGameController,
  loadReady: boolean,
): void => {
  const { scoreCallerEnabled } = useSettings()
  const sessionContextRef = useRef<{ sessionId: string; hadVisits: boolean } | null>(null)
  const mode = controller.session.mode

  useEffect(() => {
    if (!scoreCallerEnabled || !supportsScoreCaller(mode) || !loadReady) {
      return
    }

    const { matchProgress, visits, id: sessionId } = controller.session

    if (sessionContextRef.current?.sessionId !== sessionId) {
      sessionContextRef.current = { sessionId, hadVisits: visits.length > 0 }
    } else if (visits.length > 0) {
      sessionContextRef.current.hadVisits = true
    }

    const hadVisits = sessionContextRef.current.hadVisits

    if (hadVisits) {
      return
    }

    if (matchProgress === undefined) {
      announceVisitStartCallout(controller)
      return
    }

    if (matchProgress.currentLeg !== 1) {
      return
    }

    announceLegStartCallout(controller)
  }, [
    controller,
    controller.session.id,
    controller.session.matchProgress?.currentLeg,
    controller.session.visits.length,
    loadReady,
    mode,
    scoreCallerEnabled,
  ])
}
