import { Box, Flex, Stack, Text } from '@chakra-ui/react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { AppGameController } from '@open-dart/game/game/createSession'
import { resolveHumanPlayerName } from '@open-dart/game/game/playerFactory'
import type { DartThrow } from '@open-dart/game/types/dart'
import { isClaimTheBoardConfig } from '@open-dart/game/game/gameConfigGuards'
import { supportsVisitScoreInput } from '@open-dart/game/game/gameModeDefinitions'
import { GameModeId } from '@open-dart/game/types/gameMode'
import type { Visit } from '@open-dart/game/types/visit'
import { VisitInputMode } from '@open-dart/game/types/visit'
import {
  cameraWatchErrorCanRefresh,
  cameraWatchErrorMessage,
} from '../../lib/camera/cameraErrorCopy'
import type { IncomingCameraMessage, OutgoingCameraMessage } from '../../lib/camera/cameraProtocol'
import { resolveOnlinePickerRemaining } from '../../lib/camera/resolveOnlinePickerScore'
import { ContentContainer } from '../ContentContainer'
import { GameModeDartPicker } from '../DartPicker/GameModeDartPicker'
import { GameBoardLayout } from '../GameBoardLayout'
import { InputFlash } from '../InputFlash/InputFlash'
import { OpponentCameraView } from '../MatchCamera/OpponentCameraView'
import { ViewOpponentCameraButton } from '../MatchCamera/ViewOpponentCameraButton'
import { Scoreboard } from '../Scoreboard/Scoreboard'
import { buildInputFlashFromTransition } from '../../lib/inputFlash/buildInputFlashLabel'
import { toInputFlashSnapshot } from '../../lib/inputFlash/toInputFlashSnapshot'
import {
  getDartPickerHelpContent,
  getGameModePickerTargets,
} from '../../lib/game/getGameModePickerTargets'
import {
  resolveVisitEntryMode,
  shouldHideVisitDartSlots,
} from '../../lib/game/resolveVisitEntryMode'
import {
  dartsToPublicPayload,
  resolvePendingFinishPlayerId,
  restoreOnlineController,
  resolveCompletedOnlineSession,
} from '../../lib/matchServer/onlinePlay'
import {
  buildAsyncScoreboardOverlay,
  canAmendAsyncVisit,
  canPressAsyncUndo,
  canThrowInAsyncStream,
  getAsyncPlayerStream,
  getAsyncRemainingByPlayerId,
  getLastOwnAsyncVisit,
  mergeAsyncVisitHistory,
  parseAsyncPlayState,
  restoreAsyncEntryController,
  shouldClearAsyncLocalDraft,
} from '../../lib/matchServer/onlineAsyncPlay'
import {
  AmendOwnVisitKind,
  AmendOwnVisitVoiceActionKind,
  buildCorrectVisitDartsCommand,
  buildCorrectVisitScoreCommand,
  canAmendLastOwnVisit,
  canPressOnlineUndo,
  createCorrectionEntryController,
  getLastOwnCountingVisit,
  mergeCorrectionScoreboard,
  remainingDartsAfterPeelingLast,
  resolveAmendOwnVisitKind,
  resolveAmendOwnVisitVoiceAction,
  shouldClearOnlineLocalDraft,
  supportsOnlineVisitCorrection,
  visitsWithCorrectionRemoved,
} from '../../lib/matchServer/onlineVisitCorrection'
import { supportsOnlineAsyncPlay } from '@open-dart/game/game/onlineMatchSetup'
import { canStartAsyncFromInactivity } from '../../lib/matchServer/startAsyncEligibility'
import { resolveSyncTurnTimer } from '../../lib/matchServer/syncTurnTimer'
import { DeadlineKind, MatchCommandName, MatchStatus, PlayMode } from '../../lib/matchServer/types'
import type { MatchCommand, PublicMatchState } from '../../lib/matchServer/types'
import { isVoiceInputSupportedForMode } from '../../lib/voice/voiceModeSupport'
import { VoiceIntentKind } from '../../lib/voice/parseVoiceCommand'
import type { VoiceIntent } from '../../lib/voice/parseVoiceCommand'
import { useSetGameChrome } from '../../hooks/gameChromeContext'
import { useMatchCamera } from '../../hooks/matchCameraContext'
import { useSettings } from '../../hooks/settingsContext'
import { useInputFlash } from '../../hooks/useInputFlash'
import { useOnlineScoreCaller } from '../../hooks/useOnlineScoreCaller'
import { useVoiceRecognition } from '../../hooks/useVoiceRecognition'
import { OnlineMatchAbandonDialog } from './OnlineMatchAbandonDialog'
import { OnlineMatchAsyncDeadlineBanner } from './OnlineMatchAsyncDeadlineBanner'
import { OnlineMatchAsyncPrompt } from './OnlineMatchAsyncPrompt'
import { OnlineMatchCancelBanner } from './OnlineMatchCancelBanner'
import { OnlineMatchCompletedDialog } from './OnlineMatchCompletedDialog'
import { OnlineMatchFinishPrompt, OnlineMatchFinishWaitingPrompt } from './OnlineMatchFinishPrompt'

export interface OnlineMatchPlayBoardProps {
  state: PublicMatchState
  currentUserId: string
  viewerDisplayName: string | null | undefined
  opponentDisplayName: string | null | undefined
  sendCommand: (command: MatchCommand) => void
  sendCameraMessage: (message: OutgoingCameraMessage) => void
  cameraSignalEpoch: number
  takeCameraSignals: () => IncomingCameraMessage[]
  matchSocketConnected: boolean
}

export const OnlineMatchPlayBoard = ({
  state,
  currentUserId,
  viewerDisplayName,
  opponentDisplayName,
  sendCommand,
  sendCameraMessage,
  cameraSignalEpoch,
  takeCameraSignals,
  matchSocketConnected,
}: OnlineMatchPlayBoardProps) => {
  const { singleDartScoring } = useSettings()
  const setGameChrome = useSetGameChrome()
  const {
    bindMatchSession,
    opponentCameraAvailable,
    watchingOpponent,
    setWatchingOpponent,
    opponentRemoteStream,
    opponentTransmitPaused,
    watchError: cameraWatchError,
    refreshOpponentCameraConnection,
  } = useMatchCamera()
  const bindMatchSessionRef = useRef(bindMatchSession)
  bindMatchSessionRef.current = bindMatchSession
  const { flash: inputFlash, showFlash } = useInputFlash()
  const [pendingDarts, setPendingDarts] = useState<DartThrow[]>([])
  const [visitEntryModeOverride, setVisitEntryModeOverride] = useState<VisitInputMode | null>(null)
  const [correctingVisitIndex, setCorrectingVisitIndex] = useState<number | null>(null)
  const [correctionStartedEmpty, setCorrectionStartedEmpty] = useState(false)
  const [asyncPromptDismissed, setAsyncPromptDismissed] = useState(false)
  const [abandonOpen, setAbandonOpen] = useState(false)
  const [nowMs, setNowMs] = useState(() => Date.now())
  const [hasFullyUndoneVisitThisTurn, setHasFullyUndoneVisitThisTurn] = useState(false)

  const flashControllerTransition = useCallback(
    (before: AppGameController, after: AppGameController, didUndo = false) => {
      const label = buildInputFlashFromTransition(
        toInputFlashSnapshot(before),
        toInputFlashSnapshot(after),
        { didUndo },
      )

      if (label !== null) {
        showFlash(label)
      }
    },
    [showFlash],
  )

  const boardController = useMemo(
    () => restoreOnlineController(state, currentUserId, viewerDisplayName, [], opponentDisplayName),
    [currentUserId, opponentDisplayName, state, viewerDisplayName],
  )

  useOnlineScoreCaller({
    state,
    currentUserId,
    viewerDisplayName,
    opponentDisplayName,
  })

  const opponent = state.players.find((player) => player.userId !== currentUserId)
  const isAsync = state.playMode === PlayMode.Asynchronous
  const asyncPlay = useMemo(() => parseAsyncPlayState(state.asyncStateJson), [state.asyncStateJson])
  const ownStream = getAsyncPlayerStream(asyncPlay, currentUserId)
  const ownPendingFinalization = ownStream?.pendingFinalization === true

  const isMyTurnSync =
    state.status === MatchStatus.Active &&
    !state.pendingFinalization &&
    state.activePlayerId === currentUserId

  const canThrow = isAsync
    ? canThrowInAsyncStream({
        matchActive: state.status === MatchStatus.Active,
        stream: ownStream,
      })
    : isMyTurnSync

  const isCorrecting = !isAsync && correctingVisitIndex !== null

  const asyncEntryController = useMemo(() => {
    if (!isAsync || ownStream === undefined) {
      return null
    }

    return restoreAsyncEntryController({
      matchId: state.matchId,
      mode: state.mode,
      config: state.config,
      playerId: currentUserId,
      playerName: resolveHumanPlayerName(viewerDisplayName),
      stream: ownStream,
      pendingDarts: canThrow ? pendingDarts : [],
      treatPendingAsCompleted: ownPendingFinalization,
    })
  }, [
    canThrow,
    currentUserId,
    isAsync,
    ownPendingFinalization,
    ownStream,
    pendingDarts,
    state.config,
    state.matchId,
    state.mode,
    viewerDisplayName,
  ])

  const entryController = useMemo(() => {
    if (isAsync) {
      return asyncEntryController
    }

    if (boardController === null) {
      return null
    }

    if (correctingVisitIndex !== null) {
      return createCorrectionEntryController(
        boardController.session,
        correctingVisitIndex,
        currentUserId,
        pendingDarts,
      )
    }

    if (!canThrow) {
      return boardController
    }

    return restoreOnlineController(
      state,
      currentUserId,
      viewerDisplayName,
      pendingDarts,
      opponentDisplayName,
    )
  }, [
    asyncEntryController,
    boardController,
    canThrow,
    correctingVisitIndex,
    currentUserId,
    isAsync,
    opponentDisplayName,
    pendingDarts,
    state,
    viewerDisplayName,
  ])

  const controller = entryController ?? boardController

  useEffect(() => {
    if (isAsync) {
      if (
        shouldClearAsyncLocalDraft({
          matchActive: state.status === MatchStatus.Active,
          ownPendingFinalization,
        })
      ) {
        setPendingDarts([])
        setVisitEntryModeOverride(null)
        setCorrectingVisitIndex(null)
        setCorrectionStartedEmpty(false)
      }

      return
    }

    const visits = boardController?.session.visits ?? []
    const clear = shouldClearOnlineLocalDraft({
      correctingVisitIndex,
      visits,
      matchActive: state.status === MatchStatus.Active,
      pendingFinalization: state.pendingFinalization,
    })

    if (clear) {
      setPendingDarts([])
      setVisitEntryModeOverride(null)
      setCorrectingVisitIndex(null)
      setCorrectionStartedEmpty(false)
    }
  }, [
    boardController?.session.visits,
    correctingVisitIndex,
    isAsync,
    ownPendingFinalization,
    state.pendingFinalization,
    state.status,
    state.version,
  ])

  useEffect(() => {
    if (!isAsync) {
      return
    }

    setCorrectingVisitIndex(null)
    setCorrectionStartedEmpty(false)
    setHasFullyUndoneVisitThisTurn(false)
  }, [isAsync])

  useEffect(() => {
    const interval = window.setInterval(() => {
      setNowMs(Date.now())
    }, 1000)

    return () => {
      window.clearInterval(interval)
    }
  }, [])

  const asyncInactivityEligible =
    state.status === MatchStatus.Active &&
    state.playMode === PlayMode.Synchronous &&
    supportsOnlineAsyncPlay(state.mode) &&
    !state.pendingFinalization &&
    canStartAsyncFromInactivity({
      nowMs,
      matchStartedAt: state.startedAt,
      activePlayerId: state.activePlayerId,
      opponent:
        opponent === undefined
          ? null
          : {
              userId: opponent.userId,
              connected: opponent.connected,
              lastSeenAt: opponent.lastSeenAt,
            },
      players: state.players,
    })

  useEffect(() => {
    if (!asyncInactivityEligible) {
      setAsyncPromptDismissed(false)
    }
  }, [asyncInactivityEligible])

  const finalizeDeadline = state.deadlines.find(
    (deadline) => deadline.kind === DeadlineKind.FinalizeAt,
  )
  const syncSecondsLeft =
    finalizeDeadline === undefined
      ? null
      : Math.max(0, Math.ceil((finalizeDeadline.fireAt - nowMs) / 1000))
  const asyncOwnFinalizeSecondsLeft =
    ownPendingFinalization && ownStream?.finalizeAt !== null && ownStream !== undefined
      ? Math.max(0, Math.ceil((ownStream.finalizeAt - nowMs) / 1000))
      : null
  const finishSecondsLeft = isAsync ? asyncOwnFinalizeSecondsLeft : syncSecondsLeft

  const asyncDeadline = state.deadlines.find(
    (deadline) => deadline.kind === DeadlineKind.AsyncDeadlineAt,
  )
  const asyncSecondsLeft =
    state.playMode === PlayMode.Asynchronous &&
    state.status === MatchStatus.Active &&
    asyncDeadline !== undefined
      ? Math.max(0, Math.ceil((asyncDeadline.fireAt - nowMs) / 1000))
      : null

  const lastOwnSyncVisit =
    boardController === null
      ? undefined
      : getLastOwnCountingVisit(boardController.session.visits, currentUserId)
  const lastOwnAsyncVisit = getLastOwnAsyncVisit(ownStream)

  const canAmendLastVisit = isAsync
    ? canAmendAsyncVisit({
        matchActive: state.status === MatchStatus.Active,
        stream: ownStream,
        pendingDartCount: pendingDarts.length,
        lastOwnVisit: lastOwnAsyncVisit,
      })
    : canAmendLastOwnVisit({
        isActiveMatch: state.status === MatchStatus.Active,
        pendingFinalization: state.pendingFinalization,
        pendingDartCount: pendingDarts.length,
        lastOwnVisit: lastOwnSyncVisit,
        hasFullyUndoneVisitThisTurn,
        visits: boardController?.session.visits ?? [],
        playerId: currentUserId,
        supportsCorrection: supportsOnlineVisitCorrection(state.mode),
      })

  const undoAvailable = isAsync
    ? canPressAsyncUndo({
        pendingDartCount: pendingDarts.length,
        canAmend: canAmendLastVisit,
        ownPendingFinalization,
        hasLastOwnVisit: lastOwnAsyncVisit !== undefined,
      })
    : canPressOnlineUndo({
        pendingDartCount: pendingDarts.length,
        isCorrecting,
        correctionStartedEmpty,
        canAmendLastVisit,
        pendingFinalization: state.pendingFinalization,
        hasLastOwnVisit: lastOwnSyncVisit !== undefined,
      })

  useEffect(() => {
    if (isAsync || canThrow) {
      return
    }

    setHasFullyUndoneVisitThisTurn(false)
  }, [canThrow, isAsync])

  // Online: picker follows this device's score card, never the opponent's remaining.
  const localPrimaryScore = resolveOnlinePickerRemaining({
    localPlayerId: currentUserId,
    players: controller?.scoreboard.players ?? [],
  })

  const visitEntryMode =
    controller !== null && supportsVisitScoreInput(controller.session.mode)
      ? resolveVisitEntryMode(singleDartScoring, localPrimaryScore, visitEntryModeOverride)
      : VisitInputMode.PerDart

  const finishCorrection = useCallback(() => {
    setCorrectingVisitIndex(null)
    setCorrectionStartedEmpty(false)
    setPendingDarts([])
  }, [])

  const commitCorrectionDarts = useCallback(
    (visitIndex: number, darts: DartThrow[]) => {
      sendCommand(buildCorrectVisitDartsCommand(visitIndex, dartsToPublicPayload(darts)))
      setHasFullyUndoneVisitThisTurn(false)
      finishCorrection()
    },
    [finishCorrection, sendCommand],
  )

  const commitVisit = useCallback(
    (darts: DartThrow[]) => {
      if (correctingVisitIndex !== null) {
        commitCorrectionDarts(correctingVisitIndex, darts)
        return
      }

      sendCommand({
        name: MatchCommandName.RecordVisit,
        darts: dartsToPublicPayload(darts),
      })
      setHasFullyUndoneVisitThisTurn(false)
      setPendingDarts([])
    },
    [commitCorrectionDarts, correctingVisitIndex, sendCommand],
  )

  const recordDart = useCallback(
    (dart: DartThrow) => {
      if (controller === null) {
        return
      }

      if (!canThrow && correctingVisitIndex === null) {
        return
      }

      const next = controller.recordDart(dart)
      flashControllerTransition(controller, next)

      if (next.session.visits.length > controller.session.visits.length) {
        const committed = next.session.visits[next.session.visits.length - 1]
        if (committed !== undefined) {
          commitVisit(committed.darts)
        }
        return
      }

      setPendingDarts(next.pendingDarts)
    },
    [canThrow, commitVisit, controller, correctingVisitIndex, flashControllerTransition],
  )

  const recordDarts = useCallback(
    (darts: DartThrow[]) => {
      if (controller === null || darts.length === 0) {
        return
      }

      if (!canThrow && correctingVisitIndex === null) {
        return
      }

      const next = controller.recordDarts(darts)
      flashControllerTransition(controller, next)

      if (next.session.visits.length > controller.session.visits.length) {
        const committed = next.session.visits.at(-1)
        if (committed !== undefined) {
          commitVisit(committed.darts)
        }
        return
      }

      setPendingDarts(next.pendingDarts)
    },
    [canThrow, commitVisit, controller, correctingVisitIndex, flashControllerTransition],
  )

  const recordVisitScore = useCallback(
    (score: number) => {
      if (correctingVisitIndex !== null) {
        if (controller !== null) {
          flashControllerTransition(controller, controller.recordVisitScore(score))
        }
        sendCommand(buildCorrectVisitScoreCommand(correctingVisitIndex, score))
        setHasFullyUndoneVisitThisTurn(false)
        finishCorrection()
        return
      }

      if (!canThrow) {
        return
      }

      if (controller !== null) {
        flashControllerTransition(controller, controller.recordVisitScore(score))
      }

      sendCommand({ name: MatchCommandName.RecordVisitScore, score })
      setHasFullyUndoneVisitThisTurn(false)
      setPendingDarts([])
    },
    [
      canThrow,
      controller,
      correctingVisitIndex,
      finishCorrection,
      flashControllerTransition,
      sendCommand,
    ],
  )

  const startCorrection = useCallback((visitIndex: number, seedPending: DartThrow[] = []) => {
    setCorrectingVisitIndex(visitIndex)
    setCorrectionStartedEmpty(seedPending.length === 0)
    setPendingDarts(seedPending)
  }, [])

  const peelLastOwnVisitDart = useCallback(
    (ownVisit: Visit, options?: { limitToOnePerTurn?: boolean }) => {
      const remaining = remainingDartsAfterPeelingLast(ownVisit, {
        // Hit-count modes commit synthetic dart triples; undo the whole visit like local play.
        wholeVisit: state.mode === GameModeId.ClaimTheBoard || state.mode === GameModeId.Bob27,
      })

      if (boardController !== null) {
        const before = toInputFlashSnapshot(boardController)
        const after = {
          ...before,
          visits: before.visits.filter((visit) => visit.visitIndex !== ownVisit.visitIndex),
          pendingDarts: remaining,
        }
        const label = buildInputFlashFromTransition(before, after, { didUndo: true })
        if (label !== null) {
          showFlash(label)
        }
      }

      sendCommand({ name: MatchCommandName.UndoVisit })
      setPendingDarts(remaining)
      if (options?.limitToOnePerTurn !== false) {
        // One server visit undo per sync turn — further undos only peel local pending.
        setHasFullyUndoneVisitThisTurn(true)
      }
    },
    [boardController, sendCommand, showFlash, state.mode],
  )

  const undo = useCallback(() => {
    if (pendingDarts.length > 0) {
      if (controller !== null) {
        const before = toInputFlashSnapshot(controller)
        const after = {
          ...before,
          pendingDarts: before.pendingDarts.slice(0, -1),
        }
        const label = buildInputFlashFromTransition(before, after, { didUndo: true })
        if (label !== null) {
          showFlash(label)
        }
      }
      setPendingDarts((current) => current.slice(0, -1))
      return
    }

    if (isAsync) {
      if (lastOwnAsyncVisit === undefined) {
        return
      }

      peelLastOwnVisitDart(lastOwnAsyncVisit, { limitToOnePerTurn: false })
      return
    }

    if (correctingVisitIndex !== null) {
      if (correctionStartedEmpty) {
        finishCorrection()
      }
      return
    }

    if (state.pendingFinalization) {
      if (lastOwnSyncVisit !== undefined) {
        peelLastOwnVisitDart(lastOwnSyncVisit)
      }
      return
    }

    if (!canAmendLastVisit || lastOwnSyncVisit === undefined || boardController === null) {
      return
    }

    const kind = resolveAmendOwnVisitKind(
      boardController.session.visits,
      lastOwnSyncVisit,
      currentUserId,
    )

    if (kind === AmendOwnVisitKind.UndoVisit) {
      peelLastOwnVisitDart(lastOwnSyncVisit)
      return
    }

    if (!supportsOnlineVisitCorrection(state.mode)) {
      return
    }

    startCorrection(lastOwnSyncVisit.visitIndex, remainingDartsAfterPeelingLast(lastOwnSyncVisit))
  }, [
    boardController,
    canAmendLastVisit,
    controller,
    correctingVisitIndex,
    correctionStartedEmpty,
    currentUserId,
    finishCorrection,
    isAsync,
    lastOwnAsyncVisit,
    lastOwnSyncVisit,
    peelLastOwnVisitDart,
    pendingDarts.length,
    showFlash,
    startCorrection,
    state.mode,
    state.pendingFinalization,
  ])

  const tryHandleVoiceIntent = useCallback(
    (intent: VoiceIntent): boolean => {
      if (intent.kind === VoiceIntentKind.Undo) {
        if (!undoAvailable) {
          return true
        }

        undo()
        return true
      }

      if (isAsync || correctingVisitIndex !== null) {
        return false
      }

      if (canAmendLastVisit && boardController !== null && lastOwnSyncVisit !== undefined) {
        const action = resolveAmendOwnVisitVoiceAction({
          intent,
          visits: boardController.session.visits,
          playerId: currentUserId,
          lastOwnVisit: lastOwnSyncVisit,
        })

        if (action === null) {
          return false
        }

        if (action.kind === AmendOwnVisitVoiceActionKind.UndoVisit) {
          peelLastOwnVisitDart(lastOwnSyncVisit)
          return true
        }

        if (action.kind === AmendOwnVisitVoiceActionKind.EnterCorrection) {
          if (!supportsOnlineVisitCorrection(state.mode)) {
            return true
          }

          startCorrection(
            lastOwnSyncVisit.visitIndex,
            remainingDartsAfterPeelingLast(lastOwnSyncVisit),
          )
          return true
        }

        if (!supportsOnlineVisitCorrection(state.mode)) {
          return true
        }

        sendCommand(buildCorrectVisitScoreCommand(action.visitIndex, action.visitScore))
        setHasFullyUndoneVisitThisTurn(false)
        return true
      }

      return false
    },
    [
      boardController,
      canAmendLastVisit,
      correctingVisitIndex,
      currentUserId,
      isAsync,
      lastOwnSyncVisit,
      peelLastOwnVisitDart,
      sendCommand,
      startCorrection,
      state.mode,
      undo,
      undoAvailable,
    ],
  )

  const applyControllerTransaction = useCallback(
    (
      updater: (current: AppGameController) => {
        next: AppGameController
        scoreCallerBase?: AppGameController
        didUndo?: boolean
      } | null,
    ): void => {
      if (controller === null) {
        return
      }

      const result = updater(controller)

      if (result === null || result.next === controller) {
        return
      }

      if (result.didUndo === true) {
        undo()
        return
      }

      if (result.next.session.visits.length > controller.session.visits.length) {
        const committed = result.next.session.visits.at(-1)

        if (committed === undefined) {
          return
        }

        if (correctingVisitIndex !== null) {
          if (committed.inputMode === VisitInputMode.VisitScore) {
            sendCommand(buildCorrectVisitScoreCommand(correctingVisitIndex, committed.visitScore))
            setHasFullyUndoneVisitThisTurn(false)
            finishCorrection()
            return
          }

          commitCorrectionDarts(correctingVisitIndex, committed.darts)
          return
        }

        if (committed.inputMode === VisitInputMode.VisitScore) {
          sendCommand({ name: MatchCommandName.RecordVisitScore, score: committed.visitScore })
          setHasFullyUndoneVisitThisTurn(false)
          setPendingDarts([])
          return
        }

        commitVisit(committed.darts)
        return
      }

      setPendingDarts(result.next.pendingDarts)
    },
    [
      commitCorrectionDarts,
      commitVisit,
      controller,
      correctingVisitIndex,
      finishCorrection,
      sendCommand,
      undo,
    ],
  )

  const voiceInputAvailable =
    controller !== null &&
    state.status === MatchStatus.Active &&
    isVoiceInputSupportedForMode(controller.session.mode, { visitEntryMode })

  const inputDisabled =
    state.status !== MatchStatus.Active ||
    (isAsync ? !canThrow : state.pendingFinalization || (!canThrow && !isCorrecting))

  const undoDisabled = state.status !== MatchStatus.Active || !undoAvailable

  useVoiceRecognition({
    mode: controller?.session.mode ?? state.mode,
    sessionId: state.matchId,
    inputDisabled,
    visitEntryMode,
    applyControllerTransaction,
    tryHandleVoiceIntent,
  })

  const pickerTargets =
    controller === null
      ? {
          aroundTheClockTargetIndex: 0,
          claimTheBoardTargetIndex: 0,
          bob27TargetIndex: 0,
          hunterFieldNumber: 1,
        }
      : getGameModePickerTargets(
          controller.session.mode,
          controller.engineState,
          controller.activePlayerId,
        )

  const helpTargetIndex = pickerTargets.claimTheBoardTargetIndex ?? pickerTargets.bob27TargetIndex
  const helpAimMode =
    controller !== null &&
    controller.session.mode === GameModeId.ClaimTheBoard &&
    isClaimTheBoardConfig(controller.session.mode, controller.session.config)
      ? controller.session.config.aimMode
      : undefined

  const help = useMemo(
    () =>
      controller === null
        ? { title: 'Online match', paragraphs: [] }
        : getDartPickerHelpContent(
            controller.session.mode,
            helpTargetIndex,
            visitEntryMode,
            helpAimMode,
          ),
    [controller, helpTargetIndex, visitEntryMode, helpAimMode],
  )

  const canFinish = isAsync
    ? ownPendingFinalization
    : state.pendingFinalization &&
      boardController !== null &&
      resolvePendingFinishPlayerId(boardController.session) === currentUserId
  const waitingForFinishConfirm =
    !isAsync && state.pendingFinalization && !canFinish && boardController !== null

  useEffect(() => {
    if (controller === null || state.status !== MatchStatus.Active) {
      setGameChrome(null)
      return () => {
        setGameChrome(null)
      }
    }

    setGameChrome({
      active: true,
      canFinish,
      voiceInputAvailable,
      abortLabel: 'Abandon',
      onAbort: () => {
        setAbandonOpen(true)
      },
      onFinish: () => {
        sendCommand({ name: MatchCommandName.FinishMatch })
      },
      onProposeCancel:
        state.cancelProposalUserId === null
          ? () => {
              sendCommand({ name: MatchCommandName.ProposeCancel })
            }
          : undefined,
      help,
    })

    return () => {
      setGameChrome(null)
    }
  }, [
    canFinish,
    controller,
    help,
    sendCommand,
    setGameChrome,
    state.cancelProposalUserId,
    state.status,
    voiceInputAvailable,
  ])

  useEffect(() => {
    if (controller === null || state.status !== MatchStatus.Active) {
      bindMatchSession(null)
      return () => {
        bindMatchSession(null)
      }
    }

    bindMatchSession({
      matchId: state.matchId,
      currentUserId,
      isLocalTurn: canThrow,
      opponentUserId: opponent?.userId ?? null,
      sendCameraMessage,
      cameraSignalEpoch,
      takeCameraSignals,
      matchSocketConnected,
      matchActive: true,
      playModeSynchronous: !isAsync,
    })

    return () => {
      // Only clear when leaving the match; message updates rebind without teardown.
    }
  }, [
    bindMatchSession,
    cameraSignalEpoch,
    canThrow,
    controller,
    currentUserId,
    isAsync,
    matchSocketConnected,
    opponent?.userId,
    sendCameraMessage,
    state.matchId,
    state.status,
    takeCameraSignals,
  ])

  // Unmount only — do not depend on bindMatchSession identity. Opening a camera
  // preview used to recreate that callback and this cleanup tore the session down,
  // which instantly closed the camera menu.
  useEffect(
    () => () => {
      bindMatchSessionRef.current(null)
    },
    [],
  )

  const scoreboardController = useMemo(() => {
    if (boardController === null) {
      return null
    }

    if (isAsync && asyncPlay !== null) {
      const remainingByPlayerId = getAsyncRemainingByPlayerId({
        matchId: state.matchId,
        mode: state.mode,
        config: state.config,
        asyncPlay,
      })
      const visits = mergeAsyncVisitHistory(
        boardController.session.visits,
        asyncPlay,
        boardController.session.matchProgress?.currentLeg,
      )

      return {
        session: {
          ...boardController.session,
          visits,
        },
        scoreboard: buildAsyncScoreboardOverlay(
          boardController.scoreboard,
          remainingByPlayerId,
          canThrow ? currentUserId : null,
        ),
        pendingDarts: canThrow ? pendingDarts : [],
      }
    }

    if (isCorrecting && entryController !== null && correctingVisitIndex !== null) {
      return {
        session: {
          ...boardController.session,
          visits: visitsWithCorrectionRemoved(boardController.session.visits, correctingVisitIndex),
        },
        scoreboard: mergeCorrectionScoreboard(
          entryController.scoreboard,
          boardController.scoreboard,
          currentUserId,
        ),
        pendingDarts: entryController.pendingDarts,
      }
    }

    // Only attach uncommitted darts while it is still our turn so an opponent
    // amend that steals the turn does not paint our draft onto their column.
    const scoreboardPending = canThrow ? pendingDarts : []
    const restored =
      restoreOnlineController(
        state,
        currentUserId,
        viewerDisplayName,
        scoreboardPending,
        opponentDisplayName,
      ) ?? boardController

    return {
      session: restored.session,
      scoreboard: restored.scoreboard,
      pendingDarts: restored.pendingDarts,
    }
  }, [
    asyncPlay,
    boardController,
    canThrow,
    correctingVisitIndex,
    currentUserId,
    entryController,
    isAsync,
    isCorrecting,
    opponentDisplayName,
    pendingDarts,
    state,
    viewerDisplayName,
  ])

  if (controller === null || boardController === null || scoreboardController === null) {
    return (
      <ContentContainer py={10}>
        <Text color="whiteAlpha.700">Waiting for match session…</Text>
      </ContentContainer>
    )
  }

  const completed = state.status === MatchStatus.Completed
  const completedSession = completed
    ? resolveCompletedOnlineSession(
        state,
        boardController.session,
        currentUserId,
        viewerDisplayName,
        opponentDisplayName,
      )
    : boardController.session
  const waitingPlayerId = (() => {
    if (state.status !== MatchStatus.Active || isCorrecting) {
      return null
    }

    if (isAsync) {
      if (ownStream?.finalized === true && opponent !== undefined) {
        return opponent.userId
      }

      return null
    }

    if (!canThrow && !state.pendingFinalization) {
      return state.activePlayerId
    }

    return null
  })()

  const localCheckoutTarget = controller.scoreboard.players.find(
    (player) => player.playerId === currentUserId,
  )?.primaryScore

  const syncTurnTimer = resolveSyncTurnTimer({
    status: state.status,
    playMode: state.playMode,
    mode: state.mode,
    pendingFinalization: state.pendingFinalization,
    activePlayerId: state.activePlayerId,
    startedAt: state.startedAt,
    players: state.players,
  })

  const scoreboard = (
    <Scoreboard
      mode={scoreboardController.session.mode}
      scoreboard={scoreboardController.scoreboard}
      pendingDarts={scoreboardController.pendingDarts}
      visits={scoreboardController.session.visits}
      players={scoreboardController.session.players}
      config={scoreboardController.session.config}
      matchProgress={scoreboardController.session.matchProgress}
      hideVisitDartSlots={shouldHideVisitDartSlots(
        visitEntryMode,
        scoreboardController.pendingDarts.length,
        localCheckoutTarget,
      )}
      waitingPlayerId={waitingPlayerId}
      turnTimer={syncTurnTimer}
    />
  )

  const showOpponentCamera =
    !isAsync &&
    !canThrow &&
    watchingOpponent &&
    (opponentCameraAvailable || cameraWatchError !== null)

  const picker = showOpponentCamera ? (
    <OpponentCameraView
      stream={opponentRemoteStream}
      statusMessage={cameraWatchError === null ? null : cameraWatchErrorMessage(cameraWatchError)}
      inactivityPaused={opponentTransmitPaused}
      canRefreshConnection={
        cameraWatchError !== null && cameraWatchErrorCanRefresh(cameraWatchError)
      }
      onRefreshConnection={refreshOpponentCameraConnection}
      undoDisabled={undoDisabled}
      onUndo={undo}
      onStopWatching={() => {
        setWatchingOpponent(false)
      }}
    />
  ) : (
    <Box position="relative" h="full" minH={0} display="flex" flexDirection="column">
      <Box flex="1" minH={0} display="flex" flexDirection="column">
        <GameModeDartPicker
          mode={controller.session.mode}
          config={controller.session.config}
          aroundTheClockTargetIndex={pickerTargets.aroundTheClockTargetIndex}
          claimTheBoardTargetIndex={pickerTargets.claimTheBoardTargetIndex}
          bob27TargetIndex={pickerTargets.bob27TargetIndex}
          hunterFieldNumber={pickerTargets.hunterFieldNumber}
          checkoutTarget={localCheckoutTarget}
          pendingDarts={controller.pendingDarts}
          visitEntryMode={visitEntryMode}
          onVisitEntryModeChange={setVisitEntryModeOverride}
          onDart={recordDart}
          onDarts={recordDarts}
          onVisitScore={recordVisitScore}
          onUndo={undo}
          inputDisabled={inputDisabled}
          undoDisabled={undoDisabled}
        />
      </Box>
      {!isAsync && !canThrow && opponentCameraAvailable && !watchingOpponent ? (
        <Flex
          position="absolute"
          inset={0}
          align="center"
          justify="center"
          pointerEvents="none"
          zIndex={1}
        >
          <Box pointerEvents="auto">
            <ViewOpponentCameraButton
              onView={() => {
                setWatchingOpponent(true)
              }}
            />
          </Box>
        </Flex>
      ) : null}
    </Box>
  )

  const dialogs = (
    <>
      <OnlineMatchFinishPrompt
        open={canFinish}
        secondsLeft={finishSecondsLeft}
        onFinish={() => {
          sendCommand({ name: MatchCommandName.FinishMatch })
        }}
        onUndo={() => {
          sendCommand({ name: MatchCommandName.UndoVisit })
        }}
      />
      <OnlineMatchFinishWaitingPrompt
        open={waitingForFinishConfirm}
        secondsLeft={finishSecondsLeft}
      />
      <OnlineMatchAsyncPrompt
        open={asyncInactivityEligible && !asyncPromptDismissed}
        onWait={() => {
          setAsyncPromptDismissed(true)
        }}
        onContinueAsync={() => {
          sendCommand({ name: MatchCommandName.StartAsync })
          setAsyncPromptDismissed(true)
        }}
      />
      <OnlineMatchAbandonDialog
        open={abandonOpen}
        onOpenChange={setAbandonOpen}
        onConfirm={() => {
          sendCommand({ name: MatchCommandName.AbandonMatch })
        }}
      />
      <OnlineMatchCompletedDialog open={completed} session={completedSession} />
    </>
  )

  const cancelBanner =
    state.status === MatchStatus.Active && state.cancelProposalUserId !== null ? (
      <OnlineMatchCancelBanner
        proposedByYou={state.cancelProposalUserId === currentUserId}
        onWithdraw={() => {
          sendCommand({ name: MatchCommandName.WithdrawCancel })
        }}
        onAccept={() => {
          sendCommand({ name: MatchCommandName.AcceptCancel })
        }}
      />
    ) : null

  const asyncDeadlineBanner =
    asyncSecondsLeft !== null ? (
      <OnlineMatchAsyncDeadlineBanner secondsLeft={asyncSecondsLeft} />
    ) : null

  const statusBanners =
    cancelBanner !== null || asyncDeadlineBanner !== null ? (
      <Stack gap={3} mb={3}>
        {cancelBanner}
        {asyncDeadlineBanner}
      </Stack>
    ) : null

  return (
    <GameBoardLayout>
      {dialogs}
      <InputFlash flash={inputFlash} />
      <Flex
        direction="column"
        h="100%"
        minH={0}
        flex="1"
        px={6}
        pt={3}
        pb={4}
        gap={3}
        overflowY="auto"
        className="hide-scrollbar"
      >
        <Box flexShrink={0}>
          {statusBanners}
          {scoreboard}
        </Box>
        <Box flex="1" minH={0} display="flex" flexDirection="column">
          {picker}
        </Box>
      </Flex>
    </GameBoardLayout>
  )
}
