import type { GameSession } from '@open-dart/game/types/gameSession.ts'
import type { Visit } from '@open-dart/game/types/visit.ts'
import { GameModeId } from '@open-dart/game/types/gameMode.ts'
import { countCheckoutVisits, getPrimaryPlayerVisits, getThreeDartAverage } from './visitStats.ts'
import {
  getOneTwentyOneAttemptedTargetFromVisit,
  isOneTwentyOneRoundFailedVisit,
} from '@open-dart/game/oneTwentyOne/oneTwentyOneVisitMetadata.ts'

/** Successful checkout visits for the primary player in a session. */
export const getSessionCheckoutCount = (session: GameSession): number =>
  countCheckoutVisits(getPrimaryPlayerVisits(session))

/** Highest round target successfully checked out (e.g. 140 in a 121 climb). */
export const getHighestOneTwentyOneCheckoutTarget = (visits: Visit[]): number | null => {
  const targets = visits
    .filter((visit) => visit.checkout)
    .map((visit) => getOneTwentyOneAttemptedTargetFromVisit(visit))
    .filter((target): target is number => target !== undefined)

  if (targets.length === 0) {
    return null
  }

  return Math.max(...targets)
}

export interface CheckoutCountStats {
  successes: number
  attempts: number
}

/**
 * Resolved 121 target attempts: successful checkouts and failed rounds.
 * Mid-target visits are excluded.
 */
export const getOneTwentyOneCheckoutCounts = (visits: Visit[]): CheckoutCountStats => {
  const successes = countCheckoutVisits(visits)
  const failedTargets = visits.filter((visit) => isOneTwentyOneRoundFailedVisit(visit)).length

  return {
    successes,
    attempts: successes + failedTargets,
  }
}

/**
 * Checkout rate by resolved target attempts: successful checkouts ÷
 * (checkouts + failed rounds). Mid-target visits are excluded.
 */
export const getOneTwentyOneCheckoutRate = (visits: Visit[]): number | null => {
  const { successes, attempts } = getOneTwentyOneCheckoutCounts(visits)

  if (attempts === 0) {
    return null
  }

  return (successes / attempts) * 100
}

export interface OneTwentyOneSingleSessionStats {
  checkouts: number
  checkoutAttempts: number
  visitCount: number
  threeDartAverage: number | null
  checkoutRate: number | null
  highestCheckout: number | null
}

export const computeOneTwentyOneSingleSessionStats = (
  session: GameSession,
): OneTwentyOneSingleSessionStats | null => {
  if (session.mode !== GameModeId.OneTwentyOne) {
    return null
  }

  const visits = getPrimaryPlayerVisits(session)
  const checkoutCounts = getOneTwentyOneCheckoutCounts(visits)

  return {
    checkouts: checkoutCounts.successes,
    checkoutAttempts: checkoutCounts.attempts,
    visitCount: visits.length,
    threeDartAverage: getThreeDartAverage(visits),
    checkoutRate: getOneTwentyOneCheckoutRate(visits),
    highestCheckout: getHighestOneTwentyOneCheckoutTarget(visits),
  }
}
