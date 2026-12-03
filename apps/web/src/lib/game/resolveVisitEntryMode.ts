import { SingleDartScoringMode } from '../../types/settings'
import { VisitInputMode } from '@open-dart/game/types/visit'

/** Remaining score at or below this uses per-dart entry under Sub 171. */
export const CHECKOUT_RANGE_MAX = 170

export const resolveVisitEntryMode = (
  setting: SingleDartScoringMode,
  remaining: number,
  override: VisitInputMode | null = null,
): VisitInputMode => {
  if (override !== null) {
    return override
  }

  if (setting === SingleDartScoringMode.Always) {
    return VisitInputMode.PerDart
  }

  if (setting === SingleDartScoringMode.Never) {
    return VisitInputMode.VisitScore
  }

  return remaining <= CHECKOUT_RANGE_MAX ? VisitInputMode.PerDart : VisitInputMode.VisitScore
}

/**
 * Hide empty active dart slots in visit-score entry — except in the finishing
 * range, where those slots carry the checkout path.
 */
export const shouldHideVisitDartSlots = (
  visitEntryMode: VisitInputMode,
  pendingDartCount: number,
  remaining: number | undefined,
): boolean =>
  visitEntryMode === VisitInputMode.VisitScore &&
  pendingDartCount === 0 &&
  (remaining === undefined || remaining > CHECKOUT_RANGE_MAX)
