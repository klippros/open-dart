import type { DartThrow } from '@open-dart/game/types/dart'
import type { Visit } from '@open-dart/game/types/visit'
import { getCountingVisits } from '@open-dart/game/types/visit'
import { getVisitsForLeg } from '@open-dart/game/game/matchLegs'

export interface ResolvePlayerVisitDartsArgs {
  isActive: boolean
  pendingDarts: DartThrow[]
  visits: Visit[]
  playerId: string
  currentLeg?: number
  /** True when visit-score entry has no pending darts (hide empty active slots). */
  hideVisitDartSlots: boolean
}

export interface ResolvedPlayerVisitDarts {
  showSlots: boolean
  darts: DartThrow[]
  /** Use checkout suggestions for empty slots (active visit only). */
  suggestCheckout: boolean
}

const getLastPlayerVisit = (
  visits: Visit[],
  playerId: string,
  currentLeg: number | undefined,
): Visit | undefined => {
  const legVisits = currentLeg === undefined ? visits : getVisitsForLeg(visits, currentLeg)
  const playerVisits = getCountingVisits(legVisits).filter((visit) => visit.playerId === playerId)
  return playerVisits.at(-1)
}

const visitHasRetainedDarts = (visit: Visit | undefined): visit is Visit =>
  visit !== undefined && visit.darts.length > 0

export const resolvePlayerVisitDarts = ({
  isActive,
  pendingDarts,
  visits,
  playerId,
  currentLeg,
  hideVisitDartSlots,
}: ResolvePlayerVisitDartsArgs): ResolvedPlayerVisitDarts => {
  if (isActive) {
    if (hideVisitDartSlots) {
      return { showSlots: false, darts: [], suggestCheckout: false }
    }

    return {
      showSlots: true,
      darts: pendingDarts,
      suggestCheckout: true,
    }
  }

  const lastVisit = getLastPlayerVisit(visits, playerId, currentLeg)

  if (!visitHasRetainedDarts(lastVisit)) {
    return { showSlots: false, darts: [], suggestCheckout: false }
  }

  return {
    showSlots: true,
    darts: lastVisit.darts,
    suggestCheckout: false,
  }
}
