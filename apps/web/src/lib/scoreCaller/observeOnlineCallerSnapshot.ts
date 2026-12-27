import { restoreGameController } from '@open-dart/game/game/createSession'
import type { AppGameController } from '@open-dart/game/game/createSession'
import { GameStatus } from '@open-dart/game/types/gameMode'
import type { Visit } from '@open-dart/game/types/visit'
import { VisitInputMode, getCountingVisits } from '@open-dart/game/types/visit'
import {
  getAsyncPlayerStream,
  parseAsyncPlayState,
  restoreAsyncEntryController,
} from '../matchServer/onlineAsyncPlay'
import type { AsyncPlayState } from '../matchServer/onlineAsyncPlay'
import { restoreOnlineController } from '../matchServer/onlinePlay'
import { MatchStatus, PlayMode } from '../matchServer/types'
import type { PublicMatchState } from '../matchServer/types'
import {
  legRequireCalloutKey,
  legStartCalloutKey,
  seedAnnouncedCallout,
  turnRequireCalloutKey,
  visitEndCalloutKey,
} from './announceCallout'
import { notifyAfterVisitCommit } from './notifyAfterVisitCommit'
import type { ScoreCallerCallbacks } from './notifyAfterVisitCommit'

export interface ObserveOnlineCallerSnapshotInput {
  previous: PublicMatchState | null
  next: PublicMatchState
  currentUserId: string
  viewerDisplayName?: string | null
  opponentDisplayName?: string | null
  callbacks: ScoreCallerCallbacks
}

interface CallerView {
  state: PublicMatchState
  controller: AppGameController
  visits: Visit[]
  asyncPlay: AsyncPlayState | null
}

const visitSignature = (visit: Visit): string =>
  [
    visit.visitIndex,
    visit.playerId,
    visit.visitScore,
    visit.bust ? 1 : 0,
    visit.checkout ? 1 : 0,
    visit.voided === true ? 1 : 0,
    visit.scoreAfter,
  ].join(':')

const visitsSignature = (visits: Visit[]): string => visits.map(visitSignature).join('|')

const asyncSignature = (asyncPlay: AsyncPlayState | null): string => {
  if (asyncPlay === null) {
    return ''
  }

  return Object.entries(asyncPlay.players)
    .map(([playerId, stream]) => {
      const visits = getCountingVisits(stream.visits).map(visitSignature).join(',')
      return `${playerId}:${stream.pendingFinalization ? 1 : 0}:${visits}`
    })
    .sort()
    .join(';')
}

const restoreLiveController = (
  state: PublicMatchState,
  currentUserId: string,
  viewerDisplayName: string | null | undefined,
  opponentDisplayName: string | null | undefined,
): AppGameController | null =>
  restoreOnlineController(state, currentUserId, viewerDisplayName, [], opponentDisplayName)

const restoreCallerController = (
  state: PublicMatchState,
  currentUserId: string,
  viewerDisplayName: string | null | undefined,
  opponentDisplayName: string | null | undefined,
): AppGameController | null => {
  const controller = restoreLiveController(
    state,
    currentUserId,
    viewerDisplayName,
    opponentDisplayName,
  )

  if (controller === null) {
    return null
  }

  if (
    state.playMode === PlayMode.Synchronous &&
    state.pendingFinalization &&
    !controller.isComplete
  ) {
    return restoreGameController({
      session: {
        ...controller.session,
        status: GameStatus.Completed,
        completedAt: controller.session.completedAt ?? new Date().toISOString(),
      },
      turnIndex: controller.turnIndex,
      pendingDarts: [],
      savedAt: new Date().toISOString(),
    })
  }

  return controller
}

const buildCallerView = (
  state: PublicMatchState,
  currentUserId: string,
  viewerDisplayName: string | null | undefined,
  opponentDisplayName: string | null | undefined,
): CallerView | null => {
  const controller = restoreCallerController(
    state,
    currentUserId,
    viewerDisplayName,
    opponentDisplayName,
  )

  if (controller === null) {
    return null
  }

  return {
    state,
    controller,
    visits: getCountingVisits(controller.session.visits),
    asyncPlay:
      state.playMode === PlayMode.Asynchronous ? parseAsyncPlayState(state.asyncStateJson) : null,
  }
}

const viewsAreEqual = (previous: CallerView, next: CallerView): boolean =>
  previous.state.status === next.state.status &&
  previous.state.playMode === next.state.playMode &&
  previous.state.pendingFinalization === next.state.pendingFinalization &&
  previous.state.activePlayerId === next.state.activePlayerId &&
  previous.controller.turnIndex === next.controller.turnIndex &&
  previous.controller.session.matchProgress?.currentLeg ===
    next.controller.session.matchProgress?.currentLeg &&
  visitsSignature(previous.visits) === visitsSignature(next.visits) &&
  asyncSignature(previous.asyncPlay) === asyncSignature(next.asyncPlay)

const seedVisitKeys = (sessionId: string, visits: Visit[]): void => {
  for (const visit of visits) {
    seedAnnouncedCallout(visitEndCalloutKey(sessionId, visit.visitIndex, visit.playerId))
  }
}

const seedAsyncVisitKeys = (sessionId: string, asyncPlay: AsyncPlayState | null): void => {
  if (asyncPlay === null) {
    return
  }

  for (const stream of Object.values(asyncPlay.players)) {
    seedVisitKeys(sessionId, getCountingVisits(stream.visits))
  }
}

const seedSnapshotKeys = (view: CallerView): void => {
  const sessionId = view.controller.session.id
  const leg = view.controller.session.matchProgress?.currentLeg ?? 1

  seedVisitKeys(sessionId, view.visits)
  seedAsyncVisitKeys(sessionId, view.asyncPlay)
  seedAnnouncedCallout(legStartCalloutKey(sessionId, leg))
  seedAnnouncedCallout(legRequireCalloutKey(sessionId, leg))
  seedAnnouncedCallout(
    turnRequireCalloutKey(
      sessionId,
      view.controller.session.matchProgress?.currentLeg,
      view.controller.turnIndex,
      view.controller.session.visits.length,
    ),
  )
}

const snapshotHasHistory = (view: CallerView): boolean =>
  view.visits.length > 0 ||
  (view.asyncPlay !== null &&
    Object.values(view.asyncPlay.players).some(
      (stream) => getCountingVisits(stream.visits).length > 0,
    ))

const announceOpening = (view: CallerView, callbacks: ScoreCallerCallbacks): void => {
  if (view.state.status !== MatchStatus.Active) {
    return
  }

  const { matchProgress } = view.controller.session

  if (matchProgress === undefined) {
    callbacks.onTurnStarted?.(view.controller)
    return
  }

  if (matchProgress.currentLeg !== 1) {
    return
  }

  callbacks.onLegStarted?.(view.controller)
}

const applyVisitToController = (controller: AppGameController, visit: Visit): AppGameController => {
  if (visit.inputMode === VisitInputMode.VisitScore) {
    const scoreToReplay = visit.bust ? visit.scoreBefore + 1 : visit.visitScore
    return controller.recordVisitScore(scoreToReplay)
  }

  return controller.recordDarts(visit.darts)
}

const visitsWereRemovedOrRewritten = (previous: Visit[], next: Visit[]): boolean => {
  if (next.length < previous.length) {
    return true
  }

  return previous.some((visit, index) => {
    const nextVisit = next[index]
    return nextVisit === undefined || visitSignature(visit) !== visitSignature(nextVisit)
  })
}

const rewrittenVisits = (previous: Visit[], next: Visit[]): Visit[] =>
  next.filter((visit) => {
    const previousVisit = previous.find((candidate) => candidate.visitIndex === visit.visitIndex)
    return previousVisit !== undefined && visitSignature(previousVisit) !== visitSignature(visit)
  })

const announceRewrittenVisits = (
  view: CallerView,
  visits: Visit[],
  callbacks: ScoreCallerCallbacks,
): void => {
  for (const visit of visits) {
    callbacks.onVisitCommitted?.(visit, view.controller)
  }
}

const observeSyncVisits = (
  previous: CallerView,
  next: CallerView,
  currentUserId: string,
  viewerDisplayName: string | null | undefined,
  opponentDisplayName: string | null | undefined,
  callbacks: ScoreCallerCallbacks,
): void => {
  if (visitsWereRemovedOrRewritten(previous.visits, next.visits)) {
    callbacks.onUndo?.(next.controller.session.id)

    const rewritten = rewrittenVisits(previous.visits, next.visits)
    announceRewrittenVisits(next, rewritten, callbacks)

    const lastRewritten = rewritten.at(-1)
    if (
      lastRewritten?.checkout === true &&
      next.controller.session.matchProgress?.currentLeg !==
        previous.controller.session.matchProgress?.currentLeg
    ) {
      callbacks.onLegStarted?.(next.controller)
    }

    return
  }

  const addedVisits = next.visits.slice(previous.visits.length)

  if (addedVisits.length === 0) {
    return
  }

  let cursor =
    restoreLiveController(previous.state, currentUserId, viewerDisplayName, opponentDisplayName) ??
    previous.controller

  for (const [index, visit] of addedVisits.entries()) {
    const replayed = applyVisitToController(cursor, visit)
    const isLast = index === addedVisits.length - 1
    const nextController = isLast ? next.controller : replayed

    if (replayed !== cursor || isLast) {
      notifyAfterVisitCommit(cursor, nextController, visit, callbacks)
    }

    cursor = replayed
  }
}

const playerName = (controller: AppGameController, playerId: string): string =>
  controller.session.players.find((player) => player.id === playerId)?.name ?? 'Player'

const observeAsyncStreams = (
  previous: CallerView,
  next: CallerView,
  currentUserId: string,
  callbacks: ScoreCallerCallbacks,
): void => {
  const previousPlay = previous.asyncPlay
  const nextPlay = next.asyncPlay

  if (nextPlay === null) {
    return
  }

  const playerIds = new Set([
    ...Object.keys(previousPlay?.players ?? {}),
    ...Object.keys(nextPlay.players),
  ])

  let undone = false

  for (const playerId of playerIds) {
    const previousVisits = getCountingVisits(
      getAsyncPlayerStream(previousPlay, playerId)?.visits ?? [],
    )
    const nextStream = getAsyncPlayerStream(nextPlay, playerId)
    const nextVisits = getCountingVisits(nextStream?.visits ?? [])

    if (visitsWereRemovedOrRewritten(previousVisits, nextVisits)) {
      if (!undone) {
        callbacks.onUndo?.(next.controller.session.id)
        undone = true
      }

      announceRewrittenVisits(next, rewrittenVisits(previousVisits, nextVisits), callbacks)
      continue
    }

    const addedVisits = nextVisits.slice(previousVisits.length)

    for (const visit of addedVisits) {
      callbacks.onVisitCommitted?.(visit, next.controller)

      if (playerId !== currentUserId || nextStream === undefined) {
        continue
      }

      const ownController = restoreAsyncEntryController({
        matchId: next.state.matchId,
        mode: next.state.mode,
        config: next.state.config,
        playerId,
        playerName: playerName(next.controller, playerId),
        stream: nextStream,
        treatPendingAsCompleted: nextStream.pendingFinalization,
      })

      if (ownController !== null && !ownController.isComplete) {
        callbacks.onTurnStarted?.(ownController)
      }
    }
  }
}

const handlePlayModeChange = (
  previous: CallerView,
  next: CallerView,
  callbacks: ScoreCallerCallbacks,
): void => {
  seedVisitKeys(next.controller.session.id, next.visits)
  seedAsyncVisitKeys(next.controller.session.id, next.asyncPlay)

  const previousLeg = previous.controller.session.matchProgress?.currentLeg
  const nextLeg = next.controller.session.matchProgress?.currentLeg

  if (
    next.state.playMode === PlayMode.Synchronous &&
    nextLeg !== undefined &&
    previousLeg !== undefined &&
    nextLeg !== previousLeg
  ) {
    callbacks.onLegStarted?.(next.controller)
  }
}

export const observeOnlineCallerSnapshot = ({
  previous,
  next,
  currentUserId,
  viewerDisplayName,
  opponentDisplayName,
  callbacks,
}: ObserveOnlineCallerSnapshotInput): void => {
  const nextView = buildCallerView(next, currentUserId, viewerDisplayName, opponentDisplayName)

  if (nextView === null) {
    return
  }

  if (previous === null || previous.matchId !== next.matchId) {
    if (snapshotHasHistory(nextView)) {
      seedSnapshotKeys(nextView)
      return
    }

    announceOpening(nextView, callbacks)
    return
  }

  const previousView = buildCallerView(
    previous,
    currentUserId,
    viewerDisplayName,
    opponentDisplayName,
  )

  if (previousView === null) {
    if (snapshotHasHistory(nextView)) {
      seedSnapshotKeys(nextView)
      return
    }

    announceOpening(nextView, callbacks)
    return
  }

  if (viewsAreEqual(previousView, nextView)) {
    return
  }

  if (previous.playMode !== next.playMode) {
    handlePlayModeChange(previousView, nextView, callbacks)
    return
  }

  if (next.playMode === PlayMode.Asynchronous) {
    observeAsyncStreams(previousView, nextView, currentUserId, callbacks)
    return
  }

  observeSyncVisits(
    previousView,
    nextView,
    currentUserId,
    viewerDisplayName,
    opponentDisplayName,
    callbacks,
  )
}
