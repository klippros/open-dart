import { DISPLAY_FONT_FAMILY } from '../../scoringType'

export const DARTBOARD_VIEWBOX_SIZE = 400
export const DARTBOARD_CENTER = DARTBOARD_VIEWBOX_SIZE / 2
/** Fills the viewBox edge-to-edge (no side gutter). */
export const DARTBOARD_OUTER_RADIUS = DARTBOARD_CENTER
export const DARTBOARD_CENTER_RADIUS = 70
/** Same visual weight as the D/T seam between the two center halves. */
export const DARTBOARD_RING_GAP = 10
export const DARTBOARD_INNER_RADIUS = DARTBOARD_CENTER_RADIUS + DARTBOARD_RING_GAP
export const DARTBOARD_NUMBER_LABEL_RADIUS =
  DARTBOARD_INNER_RADIUS + (DARTBOARD_OUTER_RADIUS - DARTBOARD_INNER_RADIUS) * 0.65
export const DARTBOARD_SEGMENT_ROTATION = -9
export const DARTBOARD_FONT_FAMILY = DISPLAY_FONT_FAMILY
export const DARTBOARD_TEXT_CLASS = 'dartboard-text'

export const DARTBOARD_NUMBERS = [
  20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5,
] as const

export const SEGMENT_COUNT = DARTBOARD_NUMBERS.length
export const SEGMENT_ANGLE = 360 / SEGMENT_COUNT

export const DARTBOARD_COLORS = {
  segmentDark: '#1a1a1a',
  segmentLight: '#3a3634',
  centerRed: '#4a1f28',
  segmentText: '#f5f5f5',
  /** D/T seam stroke — matches page bg so the gap reads as transparent. */
  divider: '#000000',
} as const

const toRadians = (degrees: number): number => (degrees * Math.PI) / 180

const rotatePointAroundCenter = (
  x: number,
  y: number,
  centerX: number,
  centerY: number,
  degrees: number,
): { x: number; y: number } => {
  const radians = toRadians(degrees)
  const dx = x - centerX
  const dy = y - centerY
  const cos = Math.cos(radians)
  const sin = Math.sin(radians)

  return {
    x: centerX + dx * cos - dy * sin,
    y: centerY + dx * sin + dy * cos,
  }
}

export const toBoardLocalPoint = (x: number, y: number): { x: number; y: number } =>
  rotatePointAroundCenter(x, y, DARTBOARD_CENTER, DARTBOARD_CENTER, -DARTBOARD_SEGMENT_ROTATION)

export const toBoardWorldPoint = (x: number, y: number): { x: number; y: number } =>
  rotatePointAroundCenter(x, y, DARTBOARD_CENTER, DARTBOARD_CENTER, DARTBOARD_SEGMENT_ROTATION)

export const polarToCartesian = (
  centerX: number,
  centerY: number,
  radius: number,
  angleDegrees: number,
): { x: number; y: number } => {
  const angleRadians = toRadians(angleDegrees - 90)

  return {
    x: centerX + radius * Math.cos(angleRadians),
    y: centerY + radius * Math.sin(angleRadians),
  }
}

export const describeRingSegment = (
  centerX: number,
  centerY: number,
  innerRadius: number,
  outerRadius: number,
  startAngle: number,
  endAngle: number,
): string => {
  const startOuter = polarToCartesian(centerX, centerY, outerRadius, startAngle)
  const endOuter = polarToCartesian(centerX, centerY, outerRadius, endAngle)
  const startInner = polarToCartesian(centerX, centerY, innerRadius, endAngle)
  const endInner = polarToCartesian(centerX, centerY, innerRadius, startAngle)
  const largeArc = endAngle - startAngle <= 180 ? 0 : 1

  return [
    `M ${startOuter.x} ${startOuter.y}`,
    `A ${outerRadius} ${outerRadius} 0 ${largeArc} 1 ${endOuter.x} ${endOuter.y}`,
    `L ${startInner.x} ${startInner.y}`,
    `A ${innerRadius} ${innerRadius} 0 ${largeArc} 0 ${endInner.x} ${endInner.y}`,
    'Z',
  ].join(' ')
}

export const getSegmentAngles = (index: number): { start: number; end: number; mid: number } => {
  const start = index * SEGMENT_ANGLE
  const end = start + SEGMENT_ANGLE

  return {
    start,
    end,
    mid: start + SEGMENT_ANGLE / 2,
  }
}

export const getNumberAtPoint = (
  centerX: number,
  centerY: number,
  innerRadius: number,
  outerRadius: number,
  x: number,
  y: number,
): number | null => {
  const dx = x - centerX
  const dy = y - centerY
  const distance = Math.hypot(dx, dy)

  if (distance < innerRadius || distance > outerRadius) {
    return null
  }

  const angle = ((Math.atan2(dy, dx) * 180) / Math.PI + 90 + 360) % 360
  const index = Math.floor(angle / SEGMENT_ANGLE) % SEGMENT_COUNT

  return DARTBOARD_NUMBERS[index] ?? null
}

export type CenterZone = 'double' | 'triple'

export const getCenterZoneAtPoint = (
  centerX: number,
  centerY: number,
  radius: number,
  x: number,
  y: number,
): CenterZone | null => {
  const dx = x - centerX
  const dy = y - centerY

  if (Math.hypot(dx, dy) > radius) {
    return null
  }

  return dx < 0 ? 'double' : 'triple'
}
