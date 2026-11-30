import { getVisitAverages, getPrimaryPlayerVisits } from '@open-dart/analytics/visitStats'
import { computeAroundTheClockSingleSessionStats } from '@open-dart/analytics/aroundTheClockStats'
import { computeBigNumbersSingleSessionStats } from '@open-dart/analytics/bigNumbersVisitStats'
import { computeBullRunSingleSessionStats } from '@open-dart/analytics/bullRunVisitStats'
import { computeJdcChallengeSingleSessionStats } from '@open-dart/analytics/jdcChallengeVisitStats'
import { computeNinetyNineDartsSingleSessionStats } from '@open-dart/analytics/ninetyNineVisitStats'
import {
  computeClaimTheBoardSingleSessionStats,
  getClaimTheBoardScoreLeaderId,
} from '@open-dart/analytics/claimTheBoardVisitStats'
import { computeHunterSingleSessionStats } from '../hunter/hunterVisitStats'
import { gameModeDefinitions } from '@open-dart/game/game/gameModeDefinitions'
import {
  isX01Config,
  isAroundTheClockConfig,
  isBullRunConfig,
  isClaimTheBoardConfig,
  isNinetyNineDartsConfig,
} from '@open-dart/game/game/gameConfigGuards'
import { getBullRunConfigLabel } from '@open-dart/game/bullRun/bullRunConfig'
import {
  getAroundTheClockAimModeLabel,
  getAroundTheClockConfig,
} from '@open-dart/game/aroundTheClock/aroundTheClockConfig'
import { getNinetyNineDartsConfigLabel } from '@open-dart/game/ninetyNineDarts/ninetyNineDartsConfig'
import {
  formatChallengeMatchScore,
  formatChallengeNumericMatchScore,
  isChallengeMode,
} from '@open-dart/game/game/challenge'
import { getOneTwentyOneRoundTargetFromVisit } from '@open-dart/game/oneTwentyOne/oneTwentyOneVisitMetadata'
import { getHighestOneTwentyOneCheckoutTarget } from '@open-dart/analytics/oneTwentyOneVisitStats'
import { isTenUpOneDownWinSession } from '../tenUpOneDown/tenUpOneDownVisitStats'
import { getMatchWinnerId } from '@open-dart/game/game/matchLegs'
import { formatLegWinLine, formatLegWinScore } from '@open-dart/game/game/matchLegDisplay'
import { formatX01StartScore } from '@open-dart/game/x01/x01Presets'
import { GameModeId, GameStatus } from '@open-dart/game/types/gameMode'
import type { GameSession } from '@open-dart/game/types/gameSession'
import { PlayerKind } from '@open-dart/game/types/player'
import { isCountingVisit } from '@open-dart/game/types/visit'

export interface MatchSummary {
  title: string
  details: string[]
}

export interface MatchSummaryHeader {
  modeLabel: string
  completedAtLabel: string
  resultLabel: string | null
}

const NON_RESULT_DETAIL =
  /^(?:\d+ visits?|\d+ legs?(?: to win)?|First to \d+ legs\b|Hit every target through bull|.+ wins the (?:match|leg)|.+ won|Won \d+ legs\b|Lost \d+ legs\b)$/u

const pickResultDetail = (details: string[]): string | null => {
  for (const detail of details) {
    if (!NON_RESULT_DETAIL.test(detail)) {
      return detail
    }
  }

  return null
}

export const getMatchResultLabel = (session: GameSession): string | null => {
  if (session.mode === GameModeId.BigNumbers || session.mode === GameModeId.OneTwentyOne) {
    return null
  }

  if (session.mode === GameModeId.AroundTheClock) {
    const stats = computeAroundTheClockSingleSessionStats(session)

    return stats === null ? null : String(stats.dartsThrown)
  }

  if (session.mode === GameModeId.Bob27) {
    const finalScore = getPrimaryPlayerVisits(session).at(-1)?.scoreAfter

    return finalScore === undefined ? null : String(finalScore)
  }

  const { matchProgress } = session

  if (matchProgress !== undefined) {
    if (isChallengeMode(matchProgress)) {
      const humanId = session.players[0]?.id
      const wins = humanId === undefined ? 0 : (matchProgress.legWins[humanId] ?? 0)
      const losses = matchProgress.legLosses ?? 0

      return formatChallengeNumericMatchScore(wins, losses)
    }

    if (session.players.length === 2) {
      return formatLegWinScore(session.players, matchProgress)
    }

    if (session.players.length > 2) {
      return formatLegWinLine(session.players, matchProgress)
    }
  }

  if (session.mode === GameModeId.X01) {
    return null
  }

  return pickResultDetail(getMatchSummary(session).details)
}

export const getMatchSummaryHeader = (session: GameSession): MatchSummaryHeader => ({
  modeLabel: getSessionModeLabel(session),
  completedAtLabel: formatSessionDate(getSessionCompletedAt(session)),
  resultLabel: getMatchResultLabel(session),
})

export const getSessionModeLabel = (session: GameSession): string => {
  if (isX01Config(session.mode, session.config)) {
    return formatX01StartScore(session.config)
  }

  if (isAroundTheClockConfig(session.mode, session.config)) {
    const { aimMode } = getAroundTheClockConfig(session.config)

    return `${gameModeDefinitions[session.mode].label} · ${getAroundTheClockAimModeLabel(aimMode)}`
  }

  if (isClaimTheBoardConfig(session.mode, session.config)) {
    return `${gameModeDefinitions[session.mode].label} · ${getAroundTheClockAimModeLabel(session.config.aimMode)}`
  }

  if (isNinetyNineDartsConfig(session.mode, session.config)) {
    return `${gameModeDefinitions[session.mode].label} · ${getNinetyNineDartsConfigLabel(session.config)}`
  }

  if (isBullRunConfig(session.mode, session.config)) {
    return `${gameModeDefinitions[session.mode].label} · ${getBullRunConfigLabel(session.config)}`
  }

  return gameModeDefinitions[session.mode].label
}

export const getMatchSummary = (session: GameSession): MatchSummary => {
  const playerVisits = getPrimaryPlayerVisits(session)
  const visitCount = playerVisits.length
  const playerId = session.players[0]?.id
  const averages = getVisitAverages(session.players, session.visits)
  const average = playerId === undefined ? null : averages[playerId]
  const finishedEarly = session.finishedEarly === true
  const lastVisit = playerVisits.at(-1)

  if (session.mode === GameModeId.X01) {
    const details: string[] = []
    const { matchProgress } = session
    const checkoutVisit = [...session.visits]
      .reverse()
      .find((visit) => visit.checkout && isCountingVisit(visit))
    const legWinner =
      checkoutVisit === undefined
        ? undefined
        : session.players.find((player) => player.id === checkoutVisit.playerId)
    const matchWinnerId = matchProgress === undefined ? undefined : getMatchWinnerId(session)
    const matchWinner =
      matchWinnerId === undefined
        ? undefined
        : session.players.find((player) => player.id === matchWinnerId)

    if (matchProgress !== undefined) {
      if (isChallengeMode(matchProgress)) {
        const humanId = session.players[0]?.id
        const wins = humanId === undefined ? 0 : (matchProgress.legWins[humanId] ?? 0)
        const losses = matchProgress.legLosses ?? 0
        const maxVisits = matchProgress.challenge?.maxVisits

        details.unshift(formatChallengeMatchScore(wins, losses))

        if (maxVisits !== undefined) {
          details.unshift(
            `First to ${matchProgress.legsToWin} legs within ${maxVisits} visit${maxVisits === 1 ? '' : 's'}`,
          )
        }
      } else if (session.players.length > 1) {
        details.unshift(formatLegWinLine(session.players, matchProgress))
        details.unshift(
          `${matchProgress.legsToWin} leg${matchProgress.legsToWin === 1 ? '' : 's'} to win`,
        )
      } else {
        details.unshift(`${matchProgress.legsToWin} leg${matchProgress.legsToWin === 1 ? '' : 's'}`)
      }
    }

    if (matchProgress !== undefined && isChallengeMode(matchProgress)) {
      const humanId = session.players[0]?.id
      const wins = humanId === undefined ? 0 : (matchProgress.legWins[humanId] ?? 0)
      const losses = matchProgress.legLosses ?? 0

      if (matchWinner !== undefined) {
        details.push(`Won ${wins} legs within the visit limit`)
      } else if (losses >= matchProgress.legsToWin) {
        details.push(`Lost ${losses} legs over the visit limit`)
      }
    } else if (matchProgress !== undefined && matchWinner !== undefined) {
      details.push(`${matchWinner.name} wins the match`)
    } else if (checkoutVisit?.checkout === true) {
      details.push(`Checked out from ${checkoutVisit.scoreBefore}`)

      if (legWinner !== undefined && session.players.length > 1) {
        details.push(`${legWinner.name} wins the leg`)
      }
    } else if (finishedEarly && lastVisit !== undefined) {
      details.push(`Left on ${lastVisit.scoreAfter}`)
    }

    const humanPlayer =
      session.players.find((player) => player.kind === PlayerKind.Human) ?? session.players[0]
    const humanWon =
      matchWinner?.id === humanPlayer?.id ||
      (matchWinner === undefined &&
        checkoutVisit?.checkout === true &&
        (session.players.length === 1 || legWinner?.id === humanPlayer?.id) &&
        !isChallengeMode(matchProgress))

    let title = 'Session complete'

    if (matchProgress !== undefined && isChallengeMode(matchProgress)) {
      if (matchWinner !== undefined) {
        title = 'Match won!'
      } else if ((matchProgress.legLosses ?? 0) >= matchProgress.legsToWin) {
        title = 'Match lost'
      }
    } else if (matchWinner !== undefined) {
      title = humanWon ? 'Match won!' : `${matchWinner.name} wins`
    } else if (checkoutVisit?.checkout === true) {
      title = humanWon ? 'Game shot!' : `${legWinner?.name ?? 'Opponent'} wins`
    }

    return {
      title,
      details,
    }
  }

  if (session.mode === GameModeId.Bob27) {
    const finalScore = lastVisit?.scoreAfter
    const details = [`${visitCount} visit${visitCount === 1 ? '' : 's'}`]

    if (finalScore !== undefined) {
      details.push(`${finalScore} pts`)
    }

    return {
      title: finishedEarly ? "Bob's 27 session ended" : "Bob's 27 complete",
      details,
    }
  }

  if (session.mode === GameModeId.ClaimTheBoard) {
    const details = [`${visitCount} visit${visitCount === 1 ? '' : 's'}`]
    const claimStats = computeClaimTheBoardSingleSessionStats(session)
    const scoreLine =
      claimStats?.players
        .map((player) => `${player.playerName} ${player.finalScore ?? 0}`)
        .join(' · ') ?? ''
    const statsByPlayer = Object.fromEntries(
      (claimStats?.players ?? []).map((player) => [player.playerId, player]),
    )
    const winnerId =
      getMatchWinnerId(session) ??
      getClaimTheBoardScoreLeaderId(
        statsByPlayer,
        session.players.map((player) => player.id),
      )
    const winner =
      winnerId === undefined ? undefined : session.players.find((player) => player.id === winnerId)

    if (scoreLine.length > 0) {
      details.push(scoreLine)
    }

    if (!finishedEarly && winner !== undefined) {
      details.push(`${winner.name} won`)
    }

    return {
      title: finishedEarly ? 'Claim the Board session ended' : 'Claim the Board complete',
      details,
    }
  }

  if (session.mode === GameModeId.Hunter) {
    const details = [`${visitCount} visit${visitCount === 1 ? '' : 's'}`]
    const hunterStats = computeHunterSingleSessionStats(session)
    const winnerId = getMatchWinnerId(session)
    const winner =
      winnerId === undefined ? undefined : session.players.find((player) => player.id === winnerId)

    if (hunterStats !== null) {
      for (const player of hunterStats.players) {
        const hit = player.hitRate === null ? '—' : `${player.hitRate.toFixed(0)}% hit`
        const avg =
          player.avgAdvancesPerVisit === null
            ? '—'
            : `${player.avgAdvancesPerVisit.toFixed(1)} adv/visit`
        details.push(`${player.name}: ${hit} · ${avg}`)
      }
    }

    if (!finishedEarly && winner !== undefined) {
      details.push(`${winner.name} won`)
    }

    return {
      title: finishedEarly ? 'Hunter session ended' : 'Hunter complete',
      details,
    }
  }

  if (session.mode === GameModeId.AroundTheClock) {
    const stats = computeAroundTheClockSingleSessionStats(session)
    const details = [`${visitCount} visit${visitCount === 1 ? '' : 's'}`]
    const modeLabel = getSessionModeLabel(session)

    if (stats !== null) {
      if (stats.avgDartsPerField !== null) {
        details.push(`${stats.dartsThrown} darts (${stats.avgDartsPerField.toFixed(2)} per field)`)
      } else {
        details.push(`${stats.dartsThrown} darts`)
      }

      if (stats.fieldsCompleted > 0) {
        details.push(`${stats.fieldsCompleted}/${stats.totalFields} fields`)
      }
    }

    if (!finishedEarly) {
      details.push('Hit every target through bull')
    } else if (stats?.currentTargetLabel !== undefined && stats.currentTargetLabel !== null) {
      details.push(`Stopped on ${stats.currentTargetLabel}`)
    }

    return {
      title: finishedEarly ? `${modeLabel} session ended` : `${modeLabel} complete`,
      details,
    }
  }

  if (session.mode === GameModeId.OneTwentyOne) {
    const highestCheckout = getHighestOneTwentyOneCheckoutTarget(playerVisits)
    const details = [`${visitCount} visit${visitCount === 1 ? '' : 's'}`]

    if (average !== null) {
      details.push(`${average.toFixed(2)} 3-dart average`)
    }

    if (highestCheckout !== null) {
      details.push(`Highest checkout ${highestCheckout}`)
    } else if (finishedEarly && lastVisit !== undefined) {
      const roundTarget = getOneTwentyOneRoundTargetFromVisit(lastVisit)

      details.push(`Stopped on ${roundTarget ?? lastVisit.scoreAfter}`)
    }

    const title = finishedEarly ? '121 session ended' : '121 game over'

    return {
      title,
      details,
    }
  }

  if (session.mode === GameModeId.TenUpOneDown) {
    const finalScore = lastVisit?.scoreAfter
    const details = [`${visitCount} visit${visitCount === 1 ? '' : 's'}`]

    if (finalScore !== undefined) {
      details.push(`Stopped on ${finalScore}`)
    }

    const title = finishedEarly
      ? '10 Up 1 Down session ended'
      : isTenUpOneDownWinSession(session)
        ? '10 Up 1 Down complete'
        : '10 Up 1 Down game over'

    return {
      title,
      details,
    }
  }

  if (session.mode === GameModeId.NinetyNineDarts) {
    const stats = computeNinetyNineDartsSingleSessionStats(session)
    const modeLabel = getSessionModeLabel(session)
    const details: string[] = []

    if (stats?.score !== undefined && stats.score !== null) {
      details.push(`${stats.score} pts`)
    }

    if (stats?.hitRate !== undefined && stats.hitRate !== null) {
      details.push(`${Math.round(stats.hitRate)}%`)
    }

    if (details.length === 0) {
      details.push(`${visitCount} visit${visitCount === 1 ? '' : 's'}`)
    }

    return {
      title: finishedEarly ? `${modeLabel} session ended` : `${modeLabel} complete`,
      details,
    }
  }

  if (session.mode === GameModeId.BullRun) {
    const stats = computeBullRunSingleSessionStats(session)
    const modeLabel = getSessionModeLabel(session)
    const details: string[] = []

    if (stats?.score !== undefined && stats.score !== null) {
      details.push(`${stats.score} pts`)
    }

    if (stats?.hitRate !== undefined && stats.hitRate !== null) {
      details.push(`${Math.round(stats.hitRate)}%`)
    }

    if (details.length === 0) {
      details.push(`${visitCount} visit${visitCount === 1 ? '' : 's'}`)
    }

    return {
      title: finishedEarly ? `${modeLabel} session ended` : `${modeLabel} complete`,
      details,
    }
  }

  if (session.mode === GameModeId.JdcChallenge) {
    const stats = computeJdcChallengeSingleSessionStats(session)
    const modeLabel = getSessionModeLabel(session)
    const details: string[] = []

    if (stats !== null) {
      details.push(`${stats.score} pts`)
      details.push(stats.gradeLabel)
      details.push(`${stats.shanghaisHit} Shanghais`)
    } else {
      details.push(`${visitCount} visit${visitCount === 1 ? '' : 's'}`)
    }

    return {
      title: finishedEarly ? `${modeLabel} session ended` : `${modeLabel} complete`,
      details,
    }
  }

  if (session.mode === GameModeId.BigNumbers) {
    const modeLabel = getSessionModeLabel(session)
    const stats = computeBigNumbersSingleSessionStats(session)
    const details: string[] = []

    if (stats !== null) {
      if (stats.avgHitsPerVisit !== null) {
        details.push(`${stats.avgHitsPerVisit.toFixed(1)} hits / visit`)
      }

      details.push(`${stats.visitCount} visit${stats.visitCount === 1 ? '' : 's'}`)
      details.push(`${stats.stepBackCount} failed`)
    } else {
      details.push(`${visitCount} visit${visitCount === 1 ? '' : 's'}`)
    }

    if (finishedEarly && lastVisit !== undefined) {
      details.push(`Stopped on ${lastVisit.scoreAfter}`)
    }

    return {
      title: finishedEarly ? `${modeLabel} session ended` : `${modeLabel} complete`,
      details,
    }
  }

  const finalScore = lastVisit?.scoreAfter
  const details = [`${visitCount} visit${visitCount === 1 ? '' : 's'}`]

  if (finalScore !== undefined) {
    details.push(`Stopped on ${finalScore}`)
  }

  return {
    title: finishedEarly ? `${getSessionModeLabel(session)} session ended` : 'Session complete',
    details,
  }
}

export const getSessionResultSummary = (session: GameSession): string => {
  const summary = getMatchSummary(session)

  return summary.details.join(' · ')
}

export const getSessionCompletedAt = (session: GameSession): string =>
  session.completedAt ?? session.startedAt

export const sortSessionsByDate = (sessions: GameSession[]): GameSession[] =>
  [...sessions]
    .filter((session) => session.status === GameStatus.Completed)
    .sort((left, right) => getSessionCompletedAt(right).localeCompare(getSessionCompletedAt(left)))

export const formatSessionDate = (isoDate: string): string =>
  new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(isoDate))
