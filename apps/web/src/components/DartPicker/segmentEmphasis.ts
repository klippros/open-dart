import {
  DARTBOARD_NUMBERS,
  SEGMENT_ANGLE,
  SEGMENT_COUNT,
  getSegmentAngles,
} from './dartboardLayout'

export interface SegmentAngleSpan {
  start: number
  end: number
  mid: number
}

/** Extra angle for the aimed segment (split evenly to both sides). */
export const SEGMENT_FOCUS_EXTRA_ANGLE = SEGMENT_ANGLE * 0.2

/** Extra angle for each immediate neighbor (also split around its new span). */
export const SEGMENT_NEIGHBOR_EXTRA_ANGLE = SEGMENT_ANGLE * 0.1

const spanFromStartEnd = (start: number, end: number): SegmentAngleSpan => ({
  start,
  end,
  mid: (start + end) / 2,
})

const wrapIndex = (index: number): number => (index + SEGMENT_COUNT) % SEGMENT_COUNT

/**
 * Aim + both neighbors grow in place; the ±2 fields give up that space.
 * Every field beyond ±2 keeps its original equal wedge, and the aim mid
 * stays fixed so the hovered number does not slide.
 */
export const buildSegmentAngleLayout = (focusIndex: number | null): SegmentAngleSpan[] => {
  const layout = DARTBOARD_NUMBERS.map((_, index) => getSegmentAngles(index))

  if (focusIndex === null) {
    return layout
  }

  const focusEqual = layout[focusIndex]
  if (focusEqual === undefined) {
    return layout
  }

  const leftIndex = wrapIndex(focusIndex - 1)
  const rightIndex = wrapIndex(focusIndex + 1)
  const leftOuterIndex = wrapIndex(focusIndex - 2)
  const rightOuterIndex = wrapIndex(focusIndex + 2)

  const focusWidth = SEGMENT_ANGLE + SEGMENT_FOCUS_EXTRA_ANGLE
  const neighborWidth = SEGMENT_ANGLE + SEGMENT_NEIGHBOR_EXTRA_ANGLE
  const focusHalf = focusWidth / 2

  const focusStart = focusEqual.mid - focusHalf
  const focusEnd = focusEqual.mid + focusHalf

  const leftEnd = focusStart
  const leftStart = leftEnd - neighborWidth
  const rightStart = focusEnd
  const rightEnd = rightStart + neighborWidth

  const leftOuterEqual = layout[leftOuterIndex]
  const rightOuterEqual = layout[rightOuterIndex]
  if (leftOuterEqual === undefined || rightOuterEqual === undefined) {
    return layout
  }

  const leftOuterEnd = leftStart < leftOuterEqual.start ? leftStart + 360 : leftStart
  const rightOuterStart = rightEnd > rightOuterEqual.end ? rightEnd - 360 : rightEnd

  layout[focusIndex] = spanFromStartEnd(focusStart, focusEnd)
  layout[leftIndex] = spanFromStartEnd(leftStart, leftEnd)
  layout[rightIndex] = spanFromStartEnd(rightStart, rightEnd)
  layout[leftOuterIndex] = spanFromStartEnd(leftOuterEqual.start, leftOuterEnd)
  layout[rightOuterIndex] = spanFromStartEnd(rightOuterStart, rightOuterEqual.end)

  return layout
}

export const getNumberIndex = (number: number): number | null => {
  const index = DARTBOARD_NUMBERS.findIndex((entry) => entry === number)
  return index < 0 ? null : index
}

const angleInSpan = (angle: number, start: number, end: number): boolean => {
  if (start < 0) {
    return angle >= start + 360 || angle < end
  }

  if (end > 360) {
    return angle >= start || angle < end - 360
  }

  // Span crossing the wrap with start > end after local edits (should not happen
  // with mid-anchored layout, but keep hit-testing safe).
  if (start > end) {
    return angle >= start || angle < end
  }

  return angle >= start && angle < end
}

export const getNumberAtPointInLayout = (
  centerX: number,
  centerY: number,
  innerRadius: number,
  outerRadius: number,
  x: number,
  y: number,
  layout: SegmentAngleSpan[],
): number | null => {
  const dx = x - centerX
  const dy = y - centerY
  const distance = Math.hypot(dx, dy)

  if (distance < innerRadius || distance > outerRadius) {
    return null
  }

  const angle = ((Math.atan2(dy, dx) * 180) / Math.PI + 90 + 360) % 360
  const index = layout.findIndex((span) => angleInSpan(angle, span.start, span.end))

  if (index < 0) {
    return null
  }

  return DARTBOARD_NUMBERS[index] ?? null
}

export const LABEL_BASE_FONT_SIZE = 22

/** How much harder label size tracks angular zoom growth (shrink keeps base size). */
export const LABEL_ZOOM_AMPLIFY = 1.75

/** Scale label size with angular growth; shrunk wedges keep the base font size. */
export const labelFontSizeForSpanWidth = (spanWidth: number): number => {
  const angleRatio = spanWidth / SEGMENT_ANGLE
  const delta = angleRatio - 1
  if (delta <= 0) {
    return LABEL_BASE_FONT_SIZE
  }

  return LABEL_BASE_FONT_SIZE * (1 + delta * LABEL_ZOOM_AMPLIFY)
}
