const OVERFLOW_EPSILON_PX = 1
const FADE_SIZE = '1.25rem'

export interface VisitHistoryScrollMetrics {
  scrollLeft: number
  clientWidth: number
  scrollWidth: number
}

export interface VisitHistoryOverflowFades {
  fadeLeft: boolean
  fadeRight: boolean
}

export const visitHistoryOverflows = ({
  clientWidth,
  scrollWidth,
}: Pick<VisitHistoryScrollMetrics, 'clientWidth' | 'scrollWidth'>): boolean =>
  scrollWidth > clientWidth + OVERFLOW_EPSILON_PX

export const visitHistoryMaxScrollLeft = ({
  clientWidth,
  scrollWidth,
}: Pick<VisitHistoryScrollMetrics, 'clientWidth' | 'scrollWidth'>): number =>
  Math.max(0, scrollWidth - clientWidth)

export const visitHistoryIsAtEnd = (metrics: VisitHistoryScrollMetrics): boolean =>
  metrics.scrollLeft >= visitHistoryMaxScrollLeft(metrics) - OVERFLOW_EPSILON_PX

export const getVisitHistoryOverflowFades = (
  metrics: VisitHistoryScrollMetrics,
): VisitHistoryOverflowFades => {
  if (!visitHistoryOverflows(metrics)) {
    return { fadeLeft: false, fadeRight: false }
  }

  return {
    fadeLeft: metrics.scrollLeft > OVERFLOW_EPSILON_PX,
    fadeRight: !visitHistoryIsAtEnd(metrics),
  }
}

export const getVisitHistoryFadeMask = ({
  fadeLeft,
  fadeRight,
}: VisitHistoryOverflowFades): string | undefined => {
  if (!fadeLeft && !fadeRight) {
    return undefined
  }

  const start = fadeLeft ? `transparent 0%, black ${FADE_SIZE}` : 'black 0%'
  const end = fadeRight ? `black calc(100% - ${FADE_SIZE}), transparent 100%` : 'black 100%'
  return `linear-gradient(to right, ${start}, ${end})`
}

/** Prefer the dominant wheel axis so trackpads and mice can both move the row. */
export const getVisitHistoryWheelDelta = (deltaX: number, deltaY: number): number =>
  Math.abs(deltaX) > Math.abs(deltaY) ? deltaX : deltaY

export const getVisitHistoryWheelScrollLeft = (
  metrics: VisitHistoryScrollMetrics,
  deltaX: number,
  deltaY: number,
): number | null => {
  if (!visitHistoryOverflows(metrics)) {
    return null
  }

  const delta = getVisitHistoryWheelDelta(deltaX, deltaY)
  if (delta === 0) {
    return null
  }

  const nextScrollLeft = Math.min(
    visitHistoryMaxScrollLeft(metrics),
    Math.max(0, metrics.scrollLeft + delta),
  )

  return nextScrollLeft === metrics.scrollLeft ? null : nextScrollLeft
}
