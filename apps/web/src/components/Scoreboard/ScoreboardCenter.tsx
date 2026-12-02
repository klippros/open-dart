import { useMemo } from 'react'
import { Stack, useBreakpointValue } from '@chakra-ui/react'
import { sumDartPoints } from '@open-dart/game/dartScoring'
import { getAroundTheClockLiveStats } from '@open-dart/analytics/aroundTheClockStats'
import { getBigNumbersLiveStats } from '@open-dart/analytics/bigNumbersVisitStats'
import type { DoubleCheckoutStats } from '@open-dart/analytics/doubleCheckoutStats'
import {
  getNinetyNineDartsLiveScoreMetrics,
  getNinetyNineDartsLiveStats,
} from '@open-dart/analytics/ninetyNineVisitStats'
import {
  getBullRunLiveScoreMetrics,
  getBullRunLiveStats,
} from '@open-dart/analytics/bullRunVisitStats'
import {
  getJdcChallengeLiveScoreMetrics,
  getJdcChallengeLiveStats,
} from '@open-dart/analytics/jdcChallengeVisitStats'
import { getAroundTheClockConfig } from '@open-dart/game/aroundTheClock/aroundTheClockConfig'
import { requiredHitsToNumber } from '@open-dart/game/bigNumbers/bigNumbersRules'
import type { ScoreboardPlayerEntry } from '@open-dart/game/game/GameEngine'
import {
  countPlayerVisitsInLeg,
  formatChallengeVisitProgressLabel,
  getChallengeLegStatuses,
  getChallengeVisitInProgress,
  getTargetThreeDartAverage,
  isChallengeMode,
  isChallengeVisitProgressOverLimit,
} from '@open-dart/game/game/challenge'
import {
  isAroundTheClockConfig,
  isBigNumbersConfig,
  isNinetyNineDartsConfig,
  isOneTwentyOneConfig,
  isX01Config,
  toCheckoutSuggestionRules,
} from '@open-dart/game/game/gameConfigGuards'
import { getLegStartingPlayerIndex } from '@open-dart/game/game/matchLegs'
import { GameModeId } from '@open-dart/game/types/gameMode'
import type { MatchProgress } from '@open-dart/game/types/match'
import type { DartThrow } from '@open-dart/game/types/dart'
import type { GameConfig, GameModeId as GameModeIdType } from '@open-dart/game/types/gameMode'
import type { Visit } from '@open-dart/game/types/visit'
import { visitHistorySidebarBreakpoint } from '../../layout'
import { CompactVisitHistoryRow } from './CompactVisitHistoryRow'
import { JdcChallengeScorePanel } from './JdcChallengeScorePanel'
import { NinetyNineDartsScorePanel } from './NinetyNineDartsScorePanel'
import type { ScoreboardDisplayPlayer } from './PlayerScorePanel'
import { PlayerScorePanels } from './PlayerScorePanel'
import type { ChallengeScoreDetails } from './scoreMetrics'
import {
  buildAroundTheClockScoreMetrics,
  buildBigNumbersScoreMetrics,
  buildVisitScoreMetric,
} from './scoreMetrics'
import { VisitDartSlots } from './VisitDartSlots'
import { HunterBoardPanel } from '../HunterBoard/HunterBoardPanel'

export interface ScoreboardCenterProps {
  mode: GameModeIdType
  players: ScoreboardPlayerEntry[]
  legAndMatchAverages: Record<string, { leg: number | null; match: number | null }>
  matchCheckoutByPlayer?: Record<string, DoubleCheckoutStats>
  activePlayer: ScoreboardPlayerEntry | undefined
  pendingDarts: DartThrow[]
  visits: Visit[]
  config: GameConfig
  matchProgress?: MatchProgress
  hideVisitDartSlots?: boolean
  waitingPlayerId?: string | null
}

const buildChallengeScoreDetails = (
  visits: Visit[],
  matchProgress: MatchProgress,
  activePlayer: ScoreboardPlayerEntry,
  startScore: number,
): ChallengeScoreDetails | undefined => {
  const challenge = matchProgress.challenge

  if (challenge === undefined) {
    return undefined
  }

  const visitInProgress = getChallengeVisitInProgress(
    countPlayerVisitsInLeg(visits, matchProgress.currentLeg, activePlayer.playerId),
  )

  return {
    visitLabel: formatChallengeVisitProgressLabel(visitInProgress, challenge.maxVisits),
    visitOverLimit: isChallengeVisitProgressOverLimit(
      visitInProgress,
      challenge.maxVisits,
      activePlayer.primaryScore,
    ),
    targetAverage: getTargetThreeDartAverage(startScore, challenge.maxVisits),
  }
}

export const ScoreboardCenter = ({
  mode,
  players,
  legAndMatchAverages,
  matchCheckoutByPlayer,
  activePlayer,
  pendingDarts,
  visits,
  config,
  matchProgress,
  hideVisitDartSlots = false,
  waitingPlayerId = null,
}: ScoreboardCenterProps) => {
  const showCompactVisitHistory =
    useBreakpointValue({ base: true, [visitHistorySidebarBreakpoint]: false }, { ssr: false }) ??
    true
  const checkoutRules = toCheckoutSuggestionRules(mode, config)
  const showVisitDartSlots =
    !hideVisitDartSlots &&
    mode !== GameModeId.AroundTheClock &&
    mode !== GameModeId.ClaimTheBoard &&
    mode !== GameModeId.Bob27 &&
    mode !== GameModeId.BigNumbers &&
    mode !== GameModeId.NinetyNineDarts &&
    mode !== GameModeId.Hunter &&
    mode !== GameModeId.BullRun &&
    mode !== GameModeId.JdcChallenge
  const scoreBeforeVisit =
    activePlayer === undefined ? 0 : activePlayer.primaryScore + sumDartPoints(pendingDarts)
  const legStartingPlayerIndex =
    players.length === 2
      ? getLegStartingPlayerIndex(
          matchProgress?.startingPlayerIndex ?? 0,
          matchProgress?.currentLeg ?? 1,
          players.length,
        )
      : undefined

  const challengeLegStatuses = useMemo(() => {
    if (
      !isChallengeMode(matchProgress) ||
      activePlayer === undefined ||
      matchProgress === undefined
    ) {
      return undefined
    }

    return getChallengeLegStatuses(visits, activePlayer.playerId, matchProgress)
  }, [activePlayer, matchProgress, visits])

  const challengeScoreDetails = useMemo(() => {
    if (
      mode !== GameModeId.X01 ||
      !isX01Config(mode, config) ||
      !isChallengeMode(matchProgress) ||
      activePlayer === undefined ||
      matchProgress === undefined
    ) {
      return undefined
    }

    return buildChallengeScoreDetails(visits, matchProgress, activePlayer, config.startScore)
  }, [activePlayer, config, matchProgress, mode, visits])

  const playersForDisplay = useMemo((): ScoreboardDisplayPlayer[] => {
    if (
      mode === GameModeId.OneTwentyOne &&
      isOneTwentyOneConfig(mode, config) &&
      activePlayer !== undefined
    ) {
      const visitInProgress = getChallengeVisitInProgress(activePlayer.visitsOnTarget ?? 0)
      const secondaryMetrics = buildVisitScoreMetric(visitInProgress, config.maxVisitsPerTarget)

      return players.map((player) =>
        player.playerId === activePlayer.playerId ? { ...player, secondaryMetrics } : player,
      )
    }

    if (mode === GameModeId.BullRun) {
      return players.map((player) => {
        const liveStats = getBullRunLiveStats(
          visits,
          player.playerId,
          player.isActive ? pendingDarts : [],
          player.isActive,
        )

        return {
          ...player,
          primaryScore: liveStats.score,
          primaryDisplay: String(liveStats.score),
          secondaryMetrics: getBullRunLiveScoreMetrics(liveStats),
        }
      })
    }

    if (mode === GameModeId.BigNumbers && isBigNumbersConfig(mode, config)) {
      const requiredHits = requiredHitsToNumber(config.requiredHits)

      return players.map((player) => {
        const liveStats = getBigNumbersLiveStats(visits, player.playerId)

        return {
          ...player,
          secondaryMetrics: buildBigNumbersScoreMetrics({
            requiredHits,
            ...liveStats,
          }),
        }
      })
    }

    if (mode !== GameModeId.AroundTheClock || !isAroundTheClockConfig(mode, config)) {
      return players
    }

    const { aimMode } = getAroundTheClockConfig(config)

    return players.map((player) => {
      const committedTargetIndex = player.aroundTheClockTargetIndex ?? 0
      const liveStats = getAroundTheClockLiveStats(
        visits,
        player.playerId,
        committedTargetIndex,
        pendingDarts,
        aimMode,
        player.isActive,
      )

      return {
        ...player,
        primaryDisplay: String(liveStats.dartsThrown),
        secondaryMetrics: buildAroundTheClockScoreMetrics(liveStats),
      }
    })
  }, [activePlayer, config, mode, pendingDarts, players, visits])

  const ninetyNineDartsMetrics = useMemo(() => {
    if (
      mode !== GameModeId.NinetyNineDarts ||
      !isNinetyNineDartsConfig(mode, config) ||
      activePlayer === undefined
    ) {
      return null
    }

    return getNinetyNineDartsLiveScoreMetrics(
      getNinetyNineDartsLiveStats(visits, activePlayer.playerId, config.target, pendingDarts),
    )
  }, [activePlayer, config, mode, pendingDarts, visits])

  const jdcChallengeLive = useMemo(() => {
    if (mode !== GameModeId.JdcChallenge || activePlayer === undefined) {
      return null
    }

    const stats = getJdcChallengeLiveStats(visits, activePlayer.playerId, pendingDarts)
    return {
      stats,
      metrics: getJdcChallengeLiveScoreMetrics(stats),
    }
  }, [activePlayer, mode, pendingDarts, visits])

  const specialPanelCompactHistory =
    showCompactVisitHistory &&
    (mode === GameModeId.Hunter ||
      mode === GameModeId.JdcChallenge ||
      mode === GameModeId.NinetyNineDarts) ? (
      <Stack gap={2}>
        {playersForDisplay.map((player) => (
          <CompactVisitHistoryRow
            key={player.playerId}
            mode={mode}
            visits={visits}
            playerId={player.playerId}
            currentLeg={matchProgress?.currentLeg}
            config={config}
            pendingDarts={player.isActive ? pendingDarts : []}
            aroundTheClockTargetIndex={player.aroundTheClockTargetIndex}
            includePending={player.isActive}
            showWaitingVisit={waitingPlayerId === player.playerId}
          />
        ))}
      </Stack>
    ) : null

  return (
    <Stack gap={5}>
      {mode === GameModeId.Hunter ? (
        <Stack gap={3}>
          <HunterBoardPanel
            players={playersForDisplay}
            visits={visits}
            pendingDarts={pendingDarts}
          />
          {specialPanelCompactHistory}
        </Stack>
      ) : jdcChallengeLive !== null ? (
        <Stack gap={3}>
          <JdcChallengeScorePanel
            stats={jdcChallengeLive.stats}
            metrics={jdcChallengeLive.metrics}
            isActive={activePlayer?.isActive ?? true}
          />
          {specialPanelCompactHistory}
        </Stack>
      ) : ninetyNineDartsMetrics !== null ? (
        <Stack gap={3}>
          <NinetyNineDartsScorePanel
            metrics={ninetyNineDartsMetrics}
            isActive={activePlayer?.isActive ?? true}
          />
          {specialPanelCompactHistory}
        </Stack>
      ) : (
        <PlayerScorePanels
          players={playersForDisplay}
          legAndMatchAverages={legAndMatchAverages}
          matchCheckoutByPlayer={matchCheckoutByPlayer}
          currentLeg={matchProgress?.currentLeg}
          legsToWin={matchProgress?.legsToWin}
          legWins={matchProgress?.legWins}
          challengeLegStatuses={challengeLegStatuses}
          challengeScoreDetails={challengeScoreDetails}
          legStartingPlayerIndex={legStartingPlayerIndex}
          showCompactVisitHistory={showCompactVisitHistory}
          mode={mode}
          visits={visits}
          config={config}
          pendingDarts={pendingDarts}
          waitingPlayerId={waitingPlayerId}
        />
      )}

      {activePlayer !== undefined && showVisitDartSlots && (
        <VisitDartSlots
          scoreBeforeVisit={scoreBeforeVisit}
          pendingDarts={pendingDarts}
          config={checkoutRules}
        />
      )}
    </Stack>
  )
}
