import {
  DARTBOARD_CENTER,
  DARTBOARD_CENTER_RADIUS,
  DARTBOARD_INNER_RADIUS,
  DARTBOARD_OUTER_RADIUS,
  getCenterZoneAtPoint,
  toBoardLocalPoint,
} from './dartboardLayout'
import type { CenterZone } from './dartboardLayout'
import {
  buildSegmentAngleLayout,
  getNumberAtPointInLayout,
  getNumberIndex,
} from './segmentEmphasis'

export interface BoardHoverTarget {
  centerZone: CenterZone | null
  number: number | null
}

export const resolveBoardHoverTarget = (
  x: number,
  y: number,
  focusNumber: number | null = null,
): BoardHoverTarget => {
  const localPoint = toBoardLocalPoint(x, y)
  const focusIndex = focusNumber === null ? null : getNumberIndex(focusNumber)
  const layout = buildSegmentAngleLayout(focusIndex)

  const number = getNumberAtPointInLayout(
    DARTBOARD_CENTER,
    DARTBOARD_CENTER,
    DARTBOARD_INNER_RADIUS,
    DARTBOARD_OUTER_RADIUS,
    localPoint.x,
    localPoint.y,
    layout,
  )

  if (number !== null) {
    return { centerZone: null, number }
  }

  const centerZone = getCenterZoneAtPoint(
    DARTBOARD_CENTER,
    DARTBOARD_CENTER,
    DARTBOARD_CENTER_RADIUS,
    x,
    y,
  )

  if (centerZone !== null) {
    return { centerZone, number: null }
  }

  return { centerZone: null, number: null }
}
