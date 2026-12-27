import { describe, expect, it } from 'vitest'
import {
  getVisitHistoryFadeMask,
  getVisitHistoryOverflowFades,
  getVisitHistoryWheelScrollLeft,
  visitHistoryIsAtEnd,
  visitHistoryOverflows,
} from './compactVisitHistoryScroll'

const metrics = (
  overrides: Partial<{ scrollLeft: number; clientWidth: number; scrollWidth: number }> = {},
) => ({
  scrollLeft: 0,
  clientWidth: 200,
  scrollWidth: 200,
  ...overrides,
})

describe('visitHistoryOverflows', () => {
  it('treats a 1px difference as fitting', () => {
    expect(visitHistoryOverflows(metrics({ scrollWidth: 201 }))).toBe(false)
  })

  it('detects content wider than the viewport', () => {
    expect(visitHistoryOverflows(metrics({ scrollWidth: 240 }))).toBe(true)
  })
})

describe('getVisitHistoryOverflowFades', () => {
  it('hides fades when the row fits', () => {
    expect(getVisitHistoryOverflowFades(metrics())).toEqual({
      fadeLeft: false,
      fadeRight: false,
    })
  })

  it('fades the right edge at the start of an overflowing row', () => {
    expect(getVisitHistoryOverflowFades(metrics({ scrollWidth: 400 }))).toEqual({
      fadeLeft: false,
      fadeRight: true,
    })
  })

  it('fades the left edge when pinned to the newest cards', () => {
    expect(getVisitHistoryOverflowFades(metrics({ scrollLeft: 200, scrollWidth: 400 }))).toEqual({
      fadeLeft: true,
      fadeRight: false,
    })
  })

  it('fades both edges in the middle of the row', () => {
    expect(getVisitHistoryOverflowFades(metrics({ scrollLeft: 80, scrollWidth: 400 }))).toEqual({
      fadeLeft: true,
      fadeRight: true,
    })
  })
})

describe('visitHistoryIsAtEnd', () => {
  it('is true when the newest cards are fully in view', () => {
    expect(visitHistoryIsAtEnd(metrics({ scrollLeft: 200, scrollWidth: 400 }))).toBe(true)
  })
})

describe('getVisitHistoryFadeMask', () => {
  it('returns no mask when neither edge is clipped', () => {
    expect(getVisitHistoryFadeMask({ fadeLeft: false, fadeRight: false })).toBeUndefined()
  })

  it('builds a left-only fade for the pinned newest view', () => {
    expect(getVisitHistoryFadeMask({ fadeLeft: true, fadeRight: false })).toBe(
      'linear-gradient(to right, transparent 0%, black 1.25rem, black 100%)',
    )
  })
})

describe('getVisitHistoryWheelScrollLeft', () => {
  it('ignores wheel input when the row does not overflow', () => {
    expect(getVisitHistoryWheelScrollLeft(metrics(), 0, 40)).toBeNull()
  })

  it('maps a vertical wheel onto horizontal scroll', () => {
    expect(getVisitHistoryWheelScrollLeft(metrics({ scrollWidth: 400 }), 0, 40)).toBe(40)
  })

  it('does not consume the wheel at the scroll edge', () => {
    expect(
      getVisitHistoryWheelScrollLeft(metrics({ scrollLeft: 200, scrollWidth: 400 }), 0, 40),
    ).toBeNull()
  })
})
