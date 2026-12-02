import { getAroundTheClockCompletedTargets } from '@open-dart/analytics/aroundTheClockTargetHits'
import { getAroundTheClockConfig } from '@open-dart/game/aroundTheClock/aroundTheClockConfig'
import { getVisitsForLeg } from '@open-dart/game/game/matchLegs'
import { isAroundTheClockConfig } from '@open-dart/game/game/gameConfigGuards'
import { isOneTwentyOneRoundFailedVisit } from '@open-dart/game/oneTwentyOne/oneTwentyOneVisitMetadata'
import {
  getJdcChallengeDartTarget,
  getJdcChallengeDoubleOutcome,
  getJdcChallengePartForVisit,
  getJdcChallengeTargetForVisit,
  getJdcChallengeTargetLabel,
} from '@open-dart/game/jdcChallenge/jdcChallengeRules'
import { JdcChallengeDoubleOutcome, JdcChallengePart } from '@open-dart/game/types/jdcChallenge'
import type { DartThrow } from '@open-dart/game/types/dart'
import type { GameConfig, GameModeId } from '@open-dart/game/types/gameMode'
import { GameModeId as Mode } from '@open-dart/game/types/gameMode'
import type { Visit } from '@open-dart/game/types/visit'
import { getCountingVisits } from '@open-dart/game/types/visit'

export enum CompactVisitCardTone {
  White = 'white',
  Red = 'red',
  Green = 'green',
  Gold = 'gold',
}

export interface CompactVisitCard {
  id: string
  smallPrint: string
  body: string
  tone: CompactVisitCardTone
}

export interface GetCompactVisitHistoryCardsArgs {
  mode: GameModeId
  visits: Visit[]
  playerId: string
  currentLeg?: number
  config?: GameConfig
  pendingDarts?: DartThrow[]
  /** Current ATC target index for the player (needed for live pending cards). */
  aroundTheClockTargetIndex?: number
  /** When true, fold active pending darts into live (sub-visit) cards. */
  includePending?: boolean
}

const readMetadataString = (visit: Visit, key: string): string | null => {
  const value = visit.metadata?.[key]
  return typeof value === 'string' && value.trim() !== '' ? value : null
}

const readMetadataNumber = (visit: Visit, key: string): number | null => {
  const value = visit.metadata?.[key]
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

const readMetadataBoolean = (visit: Visit, key: string): boolean | null => {
  const value = visit.metadata?.[key]
  return typeof value === 'boolean' ? value : null
}

const visitOrdinalLabel = (ordinal: number): string => `#${ordinal}`

const playerLegVisits = (
  visits: Visit[],
  playerId: string,
  currentLeg: number | undefined,
): Visit[] => {
  const legVisits = currentLeg === undefined ? visits : getVisitsForLeg(visits, currentLeg)
  return getCountingVisits(legVisits).filter((visit) => visit.playerId === playerId)
}

const cardFromX01Like = (
  visit: Visit,
  ordinal: number,
  options: { lifeLostIsRed: boolean },
): CompactVisitCard => {
  const bust = visit.bust
  const lifeLost = options.lifeLostIsRed && isOneTwentyOneRoundFailedVisit(visit)
  let tone = CompactVisitCardTone.White

  if (bust || lifeLost) {
    tone = CompactVisitCardTone.Red
  } else if (visit.checkout) {
    tone = CompactVisitCardTone.Green
  }

  return {
    id: `visit-${visit.visitIndex}`,
    smallPrint: visitOrdinalLabel(ordinal),
    body: String(bust ? 0 : visit.visitScore),
    tone,
  }
}

const cardFromTargetScoreVisit = (visit: Visit, ordinalFallback: number): CompactVisitCard => {
  const targetLabel = readMetadataString(visit, 'targetLabel') ?? visitOrdinalLabel(ordinalFallback)

  return {
    id: `visit-${visit.visitIndex}`,
    smallPrint: targetLabel,
    body: String(visit.visitScore),
    tone: CompactVisitCardTone.White,
  }
}

const cardFromTenUpOneDown = (visit: Visit): CompactVisitCard => {
  const attempt = readMetadataNumber(visit, 'targetScore') ?? visit.scoreBefore
  const hit = visit.checkout

  return {
    id: `visit-${visit.visitIndex}`,
    smallPrint: String(attempt),
    body: String(visit.visitScore),
    tone: hit ? CompactVisitCardTone.Green : CompactVisitCardTone.Red,
  }
}

const cardFromHunter = (visit: Visit, ordinal: number): CompactVisitCard => {
  const advances = readMetadataNumber(visit, 'advances') ?? 0

  return {
    id: `visit-${visit.visitIndex}`,
    smallPrint: visitOrdinalLabel(ordinal),
    body: String(advances),
    tone: CompactVisitCardTone.White,
  }
}

const cardFromBullRun = (visit: Visit, ordinal: number): CompactVisitCard => ({
  id: `visit-${visit.visitIndex}`,
  smallPrint: visitOrdinalLabel(ordinal),
  body: String(visit.visitScore),
  tone: CompactVisitCardTone.White,
})

const cardFromBigNumbers = (visit: Visit): CompactVisitCard => {
  const targetLabel = readMetadataString(visit, 'targetLabel') ?? String(visit.scoreBefore)
  const hitCount = readMetadataNumber(visit, 'hitCount') ?? 0
  const advanced = readMetadataBoolean(visit, 'advanced')

  return {
    id: `visit-${visit.visitIndex}`,
    smallPrint: targetLabel,
    body: String(hitCount),
    tone: advanced === true ? CompactVisitCardTone.White : CompactVisitCardTone.Red,
  }
}

const cardsFromJdcVisit = (visit: Visit): CompactVisitCard[] => {
  const partRaw = visit.metadata?.part
  const part =
    partRaw === JdcChallengePart.Doubles ||
    partRaw === JdcChallengePart.ShanghaiLow ||
    partRaw === JdcChallengePart.ShanghaiHigh
      ? partRaw
      : getJdcChallengePartForVisit(visit.visitIndex)

  if (part === JdcChallengePart.Doubles) {
    return visit.darts.map((dart, dartIndex) => {
      const target = getJdcChallengeDartTarget(visit.visitIndex, dartIndex)
      const hit = getJdcChallengeDoubleOutcome(dart, target) === JdcChallengeDoubleOutcome.Hit

      return {
        id: `visit-${visit.visitIndex}-dart-${dartIndex}`,
        smallPrint: getJdcChallengeTargetLabel(target),
        body: hit ? '1' : '0',
        tone: hit ? CompactVisitCardTone.Green : CompactVisitCardTone.White,
      }
    })
  }

  const targetLabel = getJdcChallengeTargetLabel(getJdcChallengeTargetForVisit(visit.visitIndex))
  const isShanghai = visit.metadata?.isShanghai === true

  return [
    {
      id: `visit-${visit.visitIndex}`,
      smallPrint: targetLabel,
      body: String(visit.visitScore),
      tone: isShanghai ? CompactVisitCardTone.Gold : CompactVisitCardTone.White,
    },
  ]
}

const cardsFromJdcPendingDoubles = (
  visitIndex: number,
  pendingDarts: DartThrow[],
): CompactVisitCard[] => {
  if (getJdcChallengePartForVisit(visitIndex) !== JdcChallengePart.Doubles) {
    return []
  }

  return pendingDarts.map((dart, dartIndex) => {
    const target = getJdcChallengeDartTarget(visitIndex, dartIndex)
    const hit = getJdcChallengeDoubleOutcome(dart, target) === JdcChallengeDoubleOutcome.Hit

    return {
      id: `pending-jdc-${visitIndex}-dart-${dartIndex}`,
      smallPrint: getJdcChallengeTargetLabel(target),
      body: hit ? '1' : '0',
      tone: hit ? CompactVisitCardTone.Green : CompactVisitCardTone.White,
    }
  })
}

const cardsFromAroundTheClock = ({
  visits,
  playerId,
  currentLeg,
  config,
  pendingDarts,
  aroundTheClockTargetIndex,
  includePending,
}: GetCompactVisitHistoryCardsArgs): CompactVisitCard[] => {
  if (config === undefined || !isAroundTheClockConfig(Mode.AroundTheClock, config)) {
    return []
  }

  const { aimMode } = getAroundTheClockConfig(config)
  const playerVisits = playerLegVisits(visits, playerId, currentLeg)
  const withPending =
    includePending === true && pendingDarts !== undefined && pendingDarts.length > 0
      ? [
          ...playerVisits,
          {
            visitIndex: -1,
            playerId,
            darts: pendingDarts,
            visitScore: 0,
            scoreBefore: aroundTheClockTargetIndex ?? 0,
            scoreAfter: aroundTheClockTargetIndex ?? 0,
            bust: false,
            checkout: false,
          } satisfies Visit,
        ]
      : playerVisits

  const completed = getAroundTheClockCompletedTargets(withPending, aimMode)

  return completed
    .map((target, index) => ({
      id: `atc-${target.label}-${index}`,
      smallPrint: target.label,
      body: String(target.dartsToHit),
      tone: CompactVisitCardTone.White,
    }))
    .toReversed()
}

const cardsFromVisits = (args: GetCompactVisitHistoryCardsArgs): CompactVisitCard[] => {
  const { mode, playerId, currentLeg, visits, pendingDarts, includePending } = args
  const playerVisits = playerLegVisits(visits, playerId, currentLeg)
  const cards: CompactVisitCard[] = []

  playerVisits.forEach((visit, index) => {
    const ordinal = index + 1

    switch (mode) {
      case Mode.X01:
        cards.push(...[cardFromX01Like(visit, ordinal, { lifeLostIsRed: false })])
        break
      case Mode.OneTwentyOne:
        cards.push(...[cardFromX01Like(visit, ordinal, { lifeLostIsRed: true })])
        break
      case Mode.NinetyNineDarts:
        cards.push({
          id: `visit-${visit.visitIndex}`,
          smallPrint: visitOrdinalLabel(ordinal),
          body: String(visit.visitScore),
          tone: CompactVisitCardTone.White,
        })
        break
      case Mode.Bob27:
      case Mode.ClaimTheBoard:
        cards.push(cardFromTargetScoreVisit(visit, ordinal))
        break
      case Mode.TenUpOneDown:
        cards.push(cardFromTenUpOneDown(visit))
        break
      case Mode.Hunter:
        cards.push(cardFromHunter(visit, ordinal))
        break
      case Mode.BullRun:
        cards.push(cardFromBullRun(visit, ordinal))
        break
      case Mode.BigNumbers:
        cards.push(cardFromBigNumbers(visit))
        break
      case Mode.JdcChallenge:
        cards.push(...cardsFromJdcVisit(visit))
        break
      case Mode.AroundTheClock:
        break
    }
  })

  if (mode === Mode.JdcChallenge && includePending === true && pendingDarts !== undefined) {
    const nextVisitIndex = playerVisits.length
    cards.push(...cardsFromJdcPendingDoubles(nextVisitIndex, pendingDarts))
  }

  return cards.toReversed()
}

export const getCompactVisitHistoryCards = (
  args: GetCompactVisitHistoryCardsArgs,
): CompactVisitCard[] => {
  if (args.mode === Mode.AroundTheClock) {
    return cardsFromAroundTheClock(args)
  }

  return cardsFromVisits(args)
}
