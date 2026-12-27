import { Box, Flex, Grid, Heading, Stack } from '@chakra-ui/react'
import type { ScoreboardPlayerEntry } from '@open-dart/game/game/GameEngine'
import type { ChallengeLegStatus } from '@open-dart/game/types/match'
import { sumDartPoints } from '@open-dart/game/dartScoring'
import type { CheckoutRules } from '@open-dart/game/types/checkout'
import type { DartThrow } from '@open-dart/game/types/dart'
import type { GameConfig, GameModeId } from '@open-dart/game/types/gameMode'
import type { Visit } from '@open-dart/game/types/visit'
import type { LiveMatchCheckoutStats } from '../../lib/analytics/matchPlayerStats'
import type { SyncTurnTimer } from '../../lib/matchServer/syncTurnTimer'
import { LegStarterIcon } from '../LegStarterIcon/LegStarterIcon'
import { TruncatedName } from '../TruncatedName/TruncatedName'
import { ChallengeLegDots } from './ChallengeLegDots'
import { CompactVisitHistoryRow } from './CompactVisitHistoryRow'
import { LegWinDots } from './LegWinDots'
import { OneTwentyOneLives } from './OneTwentyOneLives'
import { resolvePlayerVisitDarts } from './resolvePlayerVisitDarts'
import { ScoreMetricRow } from './ScoreMetricRow'
import type { ChallengeScoreDetails, ScoreMetric } from './scoreMetrics'
import { buildAverageScoreMetrics, scoreMetricsFromSecondaryLabel } from './scoreMetrics'
import { TurnTimerOutline } from './TurnTimerOutline'
import { VisitDartSlots } from './VisitDartSlots'

export type PlayerScorePanelAlign = 'left' | 'right' | 'solo'

export type ScoreboardDisplayPlayer = ScoreboardPlayerEntry & {
  secondaryMetrics?: ScoreMetric[]
}

const getPanelAlign = (isSolo: boolean, index: number): PlayerScorePanelAlign => {
  if (isSolo) {
    return 'solo'
  }

  return index === 0 ? 'left' : 'right'
}

export interface PlayerScorePanelProps {
  player: ScoreboardDisplayPlayer
  legAverage: number | null
  matchAverage: number | null
  currentLeg?: number
  isSolo: boolean
  panelAlign: PlayerScorePanelAlign
  legsToWin?: number
  legsWon?: number
  challengeLegStatuses?: ChallengeLegStatus[]
  challengeScoreDetails?: ChallengeScoreDetails
  isLegStarter?: boolean
  matchCheckout?: LiveMatchCheckoutStats
  mode?: GameModeId
  visits?: Visit[]
  config?: GameConfig
  pendingDarts?: DartThrow[]
  waitingPlayerId?: string | null
  showVisitDartSlots?: boolean
  hideVisitDartSlots?: boolean
  checkoutRules?: CheckoutRules | null
  /** When a sibling shows dart slots, show them here too (no invisible placeholder). */
  reserveVisitDartSlotsSpace?: boolean
  turnTimer?: Pick<SyncTurnTimer, 'anchorMs' | 'durationMs'> | null
}

const resolveScoreMetrics = ({
  player,
  legAverage,
  matchAverage,
  currentLeg,
  challengeScoreDetails,
  matchCheckout,
}: Pick<
  PlayerScorePanelProps,
  | 'player'
  | 'legAverage'
  | 'matchAverage'
  | 'currentLeg'
  | 'challengeScoreDetails'
  | 'matchCheckout'
>): ScoreMetric[] | undefined => {
  if (player.secondaryMetrics !== undefined) {
    return player.secondaryMetrics
  }

  if (player.secondaryLabel !== undefined) {
    return scoreMetricsFromSecondaryLabel(player.secondaryLabel)
  }

  if (
    challengeScoreDetails !== undefined ||
    legAverage !== null ||
    matchAverage !== null ||
    currentLeg !== undefined ||
    matchCheckout !== undefined
  ) {
    return buildAverageScoreMetrics({
      legAverage,
      matchAverage,
      currentLeg,
      challengeScoreDetails,
      checkout: matchCheckout?.doubleCheckout,
      checkoutUnavailable: matchCheckout?.doubleCheckoutUnavailable,
    })
  }

  return undefined
}

const PlayerNameWithLegStarter = ({
  name,
  isLegStarter,
  nameFirst,
}: {
  name: string
  isLegStarter: boolean
  nameFirst: boolean
}) => (
  <Flex
    align="center"
    gap={1}
    minW={0}
    maxW="100%"
    flex="1"
    justify={nameFirst ? 'flex-start' : 'flex-end'}
  >
    {nameFirst ? (
      <>
        <TruncatedName name={name} fontSize="sm" color="whiteAlpha.600" />
        {isLegStarter && <LegStarterIcon direction="left" />}
      </>
    ) : (
      <>
        {isLegStarter && <LegStarterIcon direction="right" />}
        <TruncatedName name={name} fontSize="sm" color="whiteAlpha.600" textAlign="right" />
      </>
    )}
  </Flex>
)

const PlayerScorePanelHeader = ({
  player,
  panelAlign,
  legsToWin,
  legsWon,
  challengeLegStatuses,
  isLegStarter = false,
}: Pick<
  PlayerScorePanelProps,
  'player' | 'panelAlign' | 'legsToWin' | 'legsWon' | 'challengeLegStatuses' | 'isLegStarter'
>) => {
  const showLegDots =
    legsToWin !== undefined && legsWon !== undefined && challengeLegStatuses === undefined
  const showChallengeLegDots = challengeLegStatuses !== undefined && challengeLegStatuses.length > 0
  const showOneTwentyOneLives = player.lives !== undefined

  if (panelAlign === 'solo') {
    if (showOneTwentyOneLives) {
      return (
        <Grid templateColumns="1fr auto 1fr" alignItems="center" minH="5">
          <Box />
          <OneTwentyOneLives lives={player.lives ?? 0} />
          <Box />
        </Grid>
      )
    }

    if (showChallengeLegDots) {
      return (
        <Grid templateColumns="1fr auto 1fr" alignItems="center" minH="5">
          <Box />
          <ChallengeLegDots legStatuses={challengeLegStatuses} />
          <Box />
        </Grid>
      )
    }

    if (!showLegDots) {
      return null
    }

    return (
      <Grid templateColumns="1fr auto 1fr" alignItems="center" minH="5">
        <Box />
        <LegWinDots legsToWin={legsToWin} legsWon={legsWon} isSolo />
        <Box />
      </Grid>
    )
  }

  if (!showLegDots) {
    return (
      <Flex minH="5" minW={0} w="full" justify={panelAlign === 'right' ? 'flex-end' : 'flex-start'}>
        <PlayerNameWithLegStarter
          name={player.name}
          isLegStarter={isLegStarter}
          nameFirst={panelAlign === 'left'}
        />
      </Flex>
    )
  }

  return (
    <Flex align="center" justify="space-between" minH="5" gap={2} minW={0} w="full">
      {panelAlign === 'left' ? (
        <>
          <PlayerNameWithLegStarter name={player.name} isLegStarter={isLegStarter} nameFirst />
          <Box flexShrink={0}>
            <LegWinDots legsToWin={legsToWin} legsWon={legsWon} reverseOrder />
          </Box>
        </>
      ) : (
        <>
          <Box flexShrink={0}>
            <LegWinDots legsToWin={legsToWin} legsWon={legsWon} />
          </Box>
          <PlayerNameWithLegStarter
            name={player.name}
            isLegStarter={isLegStarter}
            nameFirst={false}
          />
        </>
      )}
    </Flex>
  )
}

export const PlayerScorePanel = ({
  player,
  legAverage,
  matchAverage,
  currentLeg,
  isSolo,
  panelAlign,
  legsToWin,
  legsWon,
  challengeLegStatuses,
  challengeScoreDetails,
  isLegStarter = false,
  matchCheckout,
  mode,
  visits = [],
  config,
  pendingDarts = [],
  waitingPlayerId = null,
  showVisitDartSlots = false,
  hideVisitDartSlots = false,
  checkoutRules = null,
  reserveVisitDartSlotsSpace = false,
  turnTimer = null,
}: PlayerScorePanelProps) => {
  const scoreMetrics = resolveScoreMetrics({
    player,
    legAverage,
    matchAverage,
    currentLeg,
    challengeScoreDetails,
    matchCheckout,
  })
  const visitDarts = showVisitDartSlots
    ? resolvePlayerVisitDarts({
        isActive: player.isActive,
        pendingDarts,
        visits,
        playerId: player.playerId,
        currentLeg,
        hideVisitDartSlots,
      })
    : { showSlots: false, darts: [], suggestCheckout: false }
  const scoreBeforeVisit = player.isActive
    ? player.primaryScore + sumDartPoints(pendingDarts)
    : player.primaryScore
  const showDartSlotsRow = visitDarts.showSlots || reserveVisitDartSlotsSpace
  // Sibling forced the row open: keep any retained darts, otherwise show this
  // player's checkout path so both panels have real slot content.
  const suggestCheckout =
    visitDarts.suggestCheckout ||
    (reserveVisitDartSlotsSpace && !visitDarts.showSlots && checkoutRules !== null)

  return (
    <Box
      position="relative"
      px={5}
      py={4}
      borderRadius="16px"
      borderWidth="1px"
      borderColor={player.isActive ? 'whiteAlpha.500' : 'whiteAlpha.200'}
      bg={player.isActive ? 'whiteAlpha.100' : 'whiteAlpha.50'}
      minW={0}
      w="full"
      h="full"
      gridColumn={isSolo ? '1 / -1' : undefined}
    >
      {turnTimer !== null && (
        <TurnTimerOutline
          key={`${turnTimer.anchorMs}-${turnTimer.durationMs}`}
          anchorMs={turnTimer.anchorMs}
          durationMs={turnTimer.durationMs}
        />
      )}
      <Stack gap={6} h="full">
        <PlayerScorePanelHeader
          player={player}
          panelAlign={panelAlign}
          legsToWin={legsToWin}
          legsWon={legsWon}
          challengeLegStatuses={challengeLegStatuses}
          isLegStarter={isLegStarter}
        />
        <Heading
          size="7xl"
          color="white"
          fontFamily="Archivo Black, sans-serif"
          lineHeight="1"
          textAlign="center"
        >
          {player.primaryDisplay ?? player.primaryScore}
        </Heading>
        {mode !== undefined && (
          <CompactVisitHistoryRow
            mode={mode}
            visits={visits}
            playerId={player.playerId}
            currentLeg={currentLeg}
            config={config}
            pendingDarts={player.isActive ? pendingDarts : []}
            includePending={player.isActive}
            showWaitingVisit={waitingPlayerId === player.playerId}
          />
        )}
        {showDartSlotsRow && (
          <VisitDartSlots
            pendingDarts={visitDarts.darts}
            config={suggestCheckout ? checkoutRules : null}
            scoreBeforeVisit={scoreBeforeVisit}
            compact
            suggestCheckout={suggestCheckout}
          />
        )}
        {scoreMetrics !== undefined && scoreMetrics.length > 0 && (
          <Box mt="auto">
            <ScoreMetricRow metrics={scoreMetrics} variant={isSolo ? 'centered' : 'table'} />
          </Box>
        )}
      </Stack>
    </Box>
  )
}

export interface PlayerScorePanelsProps {
  players: ScoreboardDisplayPlayer[]
  legAndMatchAverages: Record<string, { leg: number | null; match: number | null }>
  currentLeg?: number
  legsToWin?: number
  legWins?: Record<string, number>
  legLosses?: number
  challengeLegStatuses?: ChallengeLegStatus[]
  challengeScoreDetails?: ChallengeScoreDetails
  legStartingPlayerIndex?: number
  matchCheckoutByPlayer?: Record<string, LiveMatchCheckoutStats>
  mode?: GameModeId
  visits?: Visit[]
  config?: GameConfig
  pendingDarts?: DartThrow[]
  waitingPlayerId?: string | null
  showVisitDartSlots?: boolean
  hideVisitDartSlots?: boolean
  checkoutRules?: CheckoutRules | null
  turnTimer?: SyncTurnTimer | null
}

export const PlayerScorePanels = ({
  players,
  legAndMatchAverages,
  currentLeg,
  legsToWin,
  legWins,
  challengeLegStatuses,
  challengeScoreDetails,
  legStartingPlayerIndex,
  matchCheckoutByPlayer,
  mode,
  visits = [],
  config,
  pendingDarts = [],
  waitingPlayerId = null,
  showVisitDartSlots = false,
  hideVisitDartSlots = false,
  checkoutRules = null,
  turnTimer = null,
}: PlayerScorePanelsProps) => {
  const isSolo = players.length === 1
  const showLegDots =
    legsToWin !== undefined && legWins !== undefined && challengeLegStatuses === undefined
  const reserveVisitDartSlotsSpace =
    !isSolo &&
    showVisitDartSlots &&
    players.some(
      (player) =>
        resolvePlayerVisitDarts({
          isActive: player.isActive,
          pendingDarts,
          visits,
          playerId: player.playerId,
          currentLeg,
          hideVisitDartSlots,
        }).showSlots,
    )

  return (
    <Grid
      templateColumns={isSolo ? 'minmax(0, 1fr)' : 'repeat(2, minmax(0, 1fr))'}
      gap={3}
      alignItems="stretch"
    >
      {players.map((player, index) => {
        const averages = legAndMatchAverages[player.playerId] ?? { leg: null, match: null }

        return (
          <PlayerScorePanel
            key={player.playerId}
            player={player}
            legAverage={averages.leg}
            matchAverage={averages.match}
            currentLeg={currentLeg}
            isSolo={isSolo}
            panelAlign={getPanelAlign(isSolo, index)}
            legsToWin={showLegDots ? legsToWin : undefined}
            legsWon={showLegDots ? (legWins[player.playerId] ?? 0) : undefined}
            challengeLegStatuses={challengeLegStatuses}
            challengeScoreDetails={challengeScoreDetails}
            isLegStarter={!isSolo && legStartingPlayerIndex === index}
            matchCheckout={matchCheckoutByPlayer?.[player.playerId]}
            mode={mode}
            visits={visits}
            config={config}
            pendingDarts={pendingDarts}
            waitingPlayerId={waitingPlayerId}
            showVisitDartSlots={showVisitDartSlots}
            hideVisitDartSlots={hideVisitDartSlots}
            checkoutRules={checkoutRules}
            reserveVisitDartSlotsSpace={reserveVisitDartSlotsSpace}
            turnTimer={
              turnTimer !== null && turnTimer.playerId === player.playerId ? turnTimer : null
            }
          />
        )
      })}
    </Grid>
  )
}
