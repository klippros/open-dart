import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AppGameController } from '@open-dart/game/game/createSession'
import { createGameController } from '@open-dart/game/game/createSession'
import { GameModeId, GameStatus } from '@open-dart/game/types/gameMode'
import { PlayerKind } from '@open-dart/game/types/player'
import type { Visit } from '@open-dart/game/types/visit'
import { VisitInputMode } from '@open-dart/game/types/visit'
import type { AsyncPlayState, AsyncPlayerStream } from '../matchServer/onlineAsyncPlay'
import { MatchPlayerSlot, MatchStatus, PlayMode } from '../matchServer/types'
import type { PublicMatchState } from '../matchServer/types'
import {
  announceCalloutOnce,
  resetAnnouncedCalloutsForTests,
  visitEndCalloutKey,
} from './announceCallout'
import { announceLegStartCallout } from './announceLegStartCallout'
import { announceVisitStartCallout } from './announceVisitStartCallout'
import { buildVisitEndCallout, createVisitEndCalloutContext } from './buildVisitEndCallout'
import { observeOnlineCallerSnapshot } from './observeOnlineCallerSnapshot'
import type { ScoreCallerCallbacks } from './notifyAfterVisitCommit'

const enqueueCallout = vi.fn<(phrase: string | null) => void>()
const cancelCallouts = vi.fn()

vi.mock('./speakCallout', () => ({
  enqueueCallout: (phrase: string | null) => {
    enqueueCallout(phrase)
  },
  cancelCallouts: () => {
    cancelCallouts()
  },
  resetCalloutQueueForTests: vi.fn(),
}))

const USER_A = 'user-a'
const USER_B = 'user-b'
const MATCH_ID = 'match-1'

const createCallbacks = (currentUserId: string): ScoreCallerCallbacks => ({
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
  },
  onTurnStarted: (controller) => {
    if (controller.activePlayerId === currentUserId) {
      announceVisitStartCallout(controller)
    }
  },
  onLegStarted: (controller) => {
    announceLegStartCallout(controller, {
      includeRequire: controller.activePlayerId === currentUserId,
    })
  },
  onUndo: () => {
    cancelCallouts()
    resetAnnouncedCalloutsForTests()
  },
})

const startController = (options?: {
  startScore?: number
  legsToWin?: number
}): AppGameController =>
  createGameController({
    mode: GameModeId.X01,
    config: {
      startScore: options?.startScore ?? 501,
      doubleIn: false,
      doubleOut: true,
    },
    players: [
      { id: USER_A, name: 'Player 1', kind: PlayerKind.Remote },
      { id: USER_B, name: 'Player 2', kind: PlayerKind.Remote },
    ],
    sessionId: MATCH_ID,
    matchFormat: { legsToWin: options?.legsToWin ?? 2, startingPlayerIndex: 0 },
  })

const toMatchState = (
  controller: AppGameController,
  overrides: Partial<PublicMatchState> = {},
): PublicMatchState => {
  const pendingFinalization = overrides.pendingFinalization ?? controller.isComplete
  const session = pendingFinalization
    ? {
        ...controller.session,
        status: GameStatus.InProgress,
        completedAt: undefined,
      }
    : controller.session

  return {
    matchId: MATCH_ID,
    inviteToken: 'invite',
    creatorUserId: USER_A,
    status: MatchStatus.Active,
    playMode: PlayMode.Synchronous,
    mode: GameModeId.X01,
    config: controller.session.config,
    legsToWin: controller.session.matchProgress?.legsToWin ?? 2,
    startingPlayerSlot: MatchPlayerSlot.Creator,
    players: [],
    deadlines: [],
    endingKind: null,
    winnerUserId: null,
    createdAt: 0,
    startedAt: 0,
    completedAt: null,
    sessionJson: JSON.stringify({
      session,
      turnIndex: controller.turnIndex,
      pendingFinalization,
    }),
    turnIndex: controller.turnIndex,
    activePlayerId: controller.activePlayerId,
    pendingFinalization,
    resultPayloadJson: null,
    cancelProposalUserId: null,
    asyncStartedAt: null,
    dartsOwnerUserId: null,
    asyncStateJson: null,
    version: 1,
    ...overrides,
  }
}

const observe = (
  previous: PublicMatchState | null,
  next: PublicMatchState,
  currentUserId = USER_A,
): void => {
  observeOnlineCallerSnapshot({
    previous,
    next,
    currentUserId,
    viewerDisplayName: currentUserId === USER_A ? 'Smith' : 'Jones',
    opponentDisplayName: currentUserId === USER_A ? 'Jones' : 'Smith',
    callbacks: createCallbacks(currentUserId),
  })
}

const spoken = (): (string | null)[] => enqueueCallout.mock.calls.map(([phrase]) => phrase)

const asyncVisit = (
  playerId: string,
  visitIndex: number,
  visitScore: number,
  scoreBefore: number,
  overrides: Partial<Visit> = {},
): Visit => ({
  visitIndex,
  playerId,
  darts: [],
  visitScore,
  scoreBefore,
  scoreAfter: scoreBefore - visitScore,
  bust: false,
  checkout: false,
  inputMode: VisitInputMode.VisitScore,
  ...overrides,
})

const asyncStream = (overrides: Partial<AsyncPlayerStream> = {}): AsyncPlayerStream => ({
  visits: [],
  pendingFinalization: false,
  finalized: false,
  startScore: 40,
  finalizeAt: null,
  ...overrides,
})

describe('observeOnlineCallerSnapshot', () => {
  beforeEach(() => {
    resetAnnouncedCalloutsForTests()
    enqueueCallout.mockClear()
    cancelCallouts.mockClear()
  })

  it('announces the opening leg on the first empty snapshot', () => {
    observe(null, toMatchState(startController({ startScore: 40 })))

    expect(spoken()).toEqual(['Leg one, Smith to throw first, game on.', 'You require forty.'])
  })

  it('skips the require line when the opponent throws first', () => {
    observe(null, toMatchState(startController({ startScore: 40 })), USER_B)

    expect(spoken()).toEqual(['Leg one, Smith to throw first, game on.'])
  })

  it('seeds a mid-match snapshot and stays silent', () => {
    const started = startController()
    const afterVisit = started.recordVisitScore(60)

    observe(null, toMatchState(afterVisit))

    expect(enqueueCallout).not.toHaveBeenCalled()
  })

  it('announces an own scored visit and stays quiet for require when checkout is closed', () => {
    const started = startController()
    const previous = toMatchState(started)
    observe(null, previous)
    enqueueCallout.mockClear()

    observe(previous, toMatchState(started.recordVisitScore(60)))

    expect(spoken()).toEqual(['Sixty.'])
  })

  it('announces an opponent visit and then you require on your turn', () => {
    const started = startController({ startScore: 40 })
    const afterOwnMiss = started.recordVisitScore(0)
    const previous = toMatchState(afterOwnMiss)
    observe(null, previous)

    observe(previous, toMatchState(afterOwnMiss.recordVisitScore(0)), USER_A)

    expect(spoken()).toEqual(['No score.', 'You require forty.'])
  })

  it('does not say you require on the opponent turn', () => {
    const started = startController({ startScore: 40 })
    const previous = toMatchState(started)
    observe(null, previous)
    enqueueCallout.mockClear()

    observe(previous, toMatchState(started.recordVisitScore(0)))

    expect(spoken()).toEqual(['No score.'])
  })

  it('announces a bust as no score', () => {
    const started = startController({ startScore: 40 })
    const previous = toMatchState(started)
    observe(null, previous)
    enqueueCallout.mockClear()

    observe(previous, toMatchState(started.recordVisitScore(41)))

    expect(spoken()).toEqual(['No score.'])
  })

  it('announces game shot and the next leg after a non-winning checkout', () => {
    const started = startController({ startScore: 40, legsToWin: 2 })
    const previous = toMatchState(started)
    observe(null, previous)
    enqueueCallout.mockClear()

    observe(previous, toMatchState(started.recordVisitScore(40)))

    expect(spoken()).toEqual(['Game shot!', 'Leg two, Jones to throw first, game on.'])
  })

  it('announces game shot and the match while checkout is pending finalization', () => {
    const started = startController({ startScore: 40, legsToWin: 1 })
    const previous = toMatchState(started, { pendingFinalization: false })
    observe(null, previous)
    enqueueCallout.mockClear()

    const checkedOut = started.recordVisitScore(40)
    expect(checkedOut.isComplete).toBe(true)

    observe(previous, toMatchState(checkedOut))

    expect(spoken()).toEqual(['Game shot! And the match!'])
  })

  it('cancels speech after an undo and does not replay the removed visit', () => {
    const started = startController()
    const afterVisit = started.recordVisitScore(60)
    const previous = toMatchState(afterVisit)
    observe(null, previous)

    observe(previous, toMatchState(started))

    expect(cancelCallouts).toHaveBeenCalled()
    expect(enqueueCallout).not.toHaveBeenCalled()
  })

  it('announces a corrected visit after rewriting the last score', () => {
    const started = startController()
    const original = started.recordVisitScore(60)
    const previous = toMatchState(original)
    observe(null, previous)

    const correctedController = startController().recordVisitScore(100)
    observe(previous, toMatchState(correctedController))

    expect(cancelCallouts).toHaveBeenCalled()
    expect(spoken()).toEqual(['One hundred.'])
  })

  it('ignores a version bump that does not change visits, leg, or turn', () => {
    const started = startController()
    const previous = toMatchState(started)
    observe(null, previous)
    enqueueCallout.mockClear()

    observe(previous, toMatchState(started, { version: 2 }))

    expect(enqueueCallout).not.toHaveBeenCalled()
  })

  it('announces async visits from either player with player-scoped keys', () => {
    const started = startController({ startScore: 40 })
    const syncState = toMatchState(started)
    observe(null, syncState)
    enqueueCallout.mockClear()

    const emptyAsync: AsyncPlayState = {
      dartsOwnerId: USER_A,
      players: {
        [USER_A]: asyncStream(),
        [USER_B]: asyncStream(),
      },
    }
    const asyncStart = toMatchState(started, {
      playMode: PlayMode.Asynchronous,
      asyncStateJson: JSON.stringify(emptyAsync),
    })
    observe(syncState, asyncStart)
    expect(enqueueCallout).not.toHaveBeenCalled()

    const ownVisitState = toMatchState(started, {
      playMode: PlayMode.Asynchronous,
      version: 3,
      asyncStateJson: JSON.stringify({
        dartsOwnerId: USER_A,
        players: {
          [USER_A]: asyncStream({
            visits: [asyncVisit(USER_A, 0, 10, 40)],
          }),
          [USER_B]: asyncStream(),
        },
      } satisfies AsyncPlayState),
    })
    observe(asyncStart, ownVisitState)
    expect(spoken()).toEqual(['Ten.', 'You require thirty.'])

    enqueueCallout.mockClear()

    const bothVisited = toMatchState(started, {
      playMode: PlayMode.Asynchronous,
      version: 4,
      asyncStateJson: JSON.stringify({
        dartsOwnerId: USER_A,
        players: {
          [USER_A]: asyncStream({
            visits: [asyncVisit(USER_A, 0, 10, 40)],
          }),
          [USER_B]: asyncStream({
            visits: [asyncVisit(USER_B, 0, 20, 40)],
          }),
        },
      } satisfies AsyncPlayState),
    })
    observe(ownVisitState, bothVisited)

    expect(spoken()).toEqual(['Twenty.'])
  })
})
