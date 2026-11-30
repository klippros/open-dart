import {
  DARTBOARD_CENTER,
  DARTBOARD_CENTER_RADIUS,
  DARTBOARD_COLORS,
  DARTBOARD_RING_GAP,
} from './dartboardLayout'

export const DARTBOARD_DIVIDER = {
  stroke: DARTBOARD_COLORS.divider,
  strokeWidth: DARTBOARD_RING_GAP,
} as const

export type DividerLineId = 'center'

export interface DividerLine {
  id: DividerLineId
  x1: number
  y1: number
  x2: number
  y2: number
}

export const getCenterDividerLine = (): DividerLine => ({
  id: 'center',
  x1: DARTBOARD_CENTER,
  y1: DARTBOARD_CENTER - DARTBOARD_CENTER_RADIUS,
  x2: DARTBOARD_CENTER,
  y2: DARTBOARD_CENTER + DARTBOARD_CENTER_RADIUS,
})
