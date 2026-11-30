import { describe, expect, it } from 'vitest'
import {
  DARTBOARD_NUMBERS,
  SEGMENT_ANGLE,
  SEGMENT_COUNT,
  getSegmentAngles,
} from './dartboardLayout'
import {
  LABEL_BASE_FONT_SIZE,
  LABEL_ZOOM_AMPLIFY,
  SEGMENT_FOCUS_EXTRA_ANGLE,
  SEGMENT_NEIGHBOR_EXTRA_ANGLE,
  buildSegmentAngleLayout,
  getNumberAtPointInLayout,
  labelFontSizeForSpanWidth,
} from './segmentEmphasis'

describe('buildSegmentAngleLayout', () => {
  it('matches equal wedges when nothing is focused', () => {
    const layout = buildSegmentAngleLayout(null)

    expect(layout).toHaveLength(SEGMENT_COUNT)
    for (const [index, span] of layout.entries()) {
      expect(span).toEqual(getSegmentAngles(index))
    }
  })

  it('grows the focus and neighbors while keeping the focus mid fixed', () => {
    const focusIndex = DARTBOARD_NUMBERS.indexOf(20)
    const equal = getSegmentAngles(focusIndex)
    const layout = buildSegmentAngleLayout(focusIndex)
    const leftIndex = (focusIndex - 1 + SEGMENT_COUNT) % SEGMENT_COUNT
    const rightIndex = (focusIndex + 1) % SEGMENT_COUNT
    const leftOuterIndex = (focusIndex - 2 + SEGMENT_COUNT) % SEGMENT_COUNT
    const farIndex = (focusIndex + 5) % SEGMENT_COUNT

    expect(layout[focusIndex]?.mid).toBeCloseTo(equal.mid, 6)
    expect(layout[focusIndex]!.end - layout[focusIndex]!.start).toBeCloseTo(
      SEGMENT_ANGLE + SEGMENT_FOCUS_EXTRA_ANGLE,
      6,
    )
    expect(layout[leftIndex]!.end - layout[leftIndex]!.start).toBeCloseTo(
      SEGMENT_ANGLE + SEGMENT_NEIGHBOR_EXTRA_ANGLE,
      6,
    )
    expect(layout[rightIndex]!.end - layout[rightIndex]!.start).toBeCloseTo(
      SEGMENT_ANGLE + SEGMENT_NEIGHBOR_EXTRA_ANGLE,
      6,
    )
    expect(layout[leftOuterIndex]!.end - layout[leftOuterIndex]!.start).toBeLessThan(SEGMENT_ANGLE)
    expect(layout[farIndex]).toEqual(getSegmentAngles(farIndex))
  })

  it('leaves fields beyond the ±2 window untouched', () => {
    const focusIndex = 0
    const layout = buildSegmentAngleLayout(focusIndex)

    for (let index = 3; index <= SEGMENT_COUNT - 3; index += 1) {
      expect(layout[index]).toEqual(getSegmentAngles(index))
    }
  })
})

describe('labelFontSizeForSpanWidth', () => {
  it('amplifies growth relative to angular zoom', () => {
    expect(labelFontSizeForSpanWidth(SEGMENT_ANGLE)).toBe(LABEL_BASE_FONT_SIZE)
    expect(labelFontSizeForSpanWidth(SEGMENT_ANGLE + SEGMENT_FOCUS_EXTRA_ANGLE)).toBeCloseTo(
      LABEL_BASE_FONT_SIZE * (1 + (SEGMENT_FOCUS_EXTRA_ANGLE / SEGMENT_ANGLE) * LABEL_ZOOM_AMPLIFY),
      6,
    )
    expect(labelFontSizeForSpanWidth(SEGMENT_ANGLE + SEGMENT_NEIGHBOR_EXTRA_ANGLE)).toBeCloseTo(
      LABEL_BASE_FONT_SIZE *
        (1 + (SEGMENT_NEIGHBOR_EXTRA_ANGLE / SEGMENT_ANGLE) * LABEL_ZOOM_AMPLIFY),
      6,
    )
    expect(labelFontSizeForSpanWidth(SEGMENT_ANGLE * 0.8)).toBe(LABEL_BASE_FONT_SIZE)
  })
})

describe('getNumberAtPointInLayout', () => {
  it('hits the widened focus segment over a larger angle', () => {
    const focusIndex = 0
    const layout = buildSegmentAngleLayout(focusIndex)
    const mid = layout[focusIndex]!.mid
    const angleRad = ((mid - 90) * Math.PI) / 180
    const radius = 145
    const x = 200 + radius * Math.cos(angleRad)
    const y = 200 + radius * Math.sin(angleRad)

    expect(getNumberAtPointInLayout(200, 200, 80, 200, x, y, layout)).toBe(DARTBOARD_NUMBERS[0])
  })
})
