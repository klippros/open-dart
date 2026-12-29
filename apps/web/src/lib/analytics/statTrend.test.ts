import { describe, expect, it } from 'vitest'
import type { StatTimelinePoint } from './statTimelines'
import {
  getLatestTrend,
  getTrailingAverages,
  getTrendSampleCount,
  STAT_TREND_WINDOW,
} from './statTrend'

const point = (value: number | null, id = 'session', weight?: number): StatTimelinePoint => ({
  sessionId: id,
  completedAt: '2026-01-01T10:00:00.000Z',
  sessionLabel: 'Session',
  value,
  secondaryValues: [],
  ...(weight === undefined ? {} : { weight }),
})

describe('getTrailingAverages', () => {
  it('returns the value itself for a single plottable point', () => {
    expect(getTrailingAverages([point(50)])).toEqual([50])
  })

  it('uses every point on a short series', () => {
    const averages = getTrailingAverages([point(40), point(60), point(50)])

    expect(averages).toEqual([40, 50, 50])
  })

  it('averages only the last window of results', () => {
    const values = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 200]
    const points = values.map((value, index) => point(value, `s-${index}`))
    const averages = getTrailingAverages(points, STAT_TREND_WINDOW)

    expect(averages[0]).toBe(10)
    expect(averages[1]).toBe(15)
    expect(averages[9]).toBe(55)
    expect(averages[10]).toBe(74)
  })

  it('holds the previous trend across gaps', () => {
    const averages = getTrailingAverages([point(10), point(null), point(30), point(50)])

    expect(averages).toEqual([10, 10, 20, 30])
  })

  it('leaves leading gaps empty until the first plottable point', () => {
    expect(getTrailingAverages([point(null), point(40), point(null)])).toEqual([null, 40, 40])
  })

  it('pools rate denominators instead of averaging percentages equally', () => {
    const averages = getTrailingAverages([point(5, 'leg-1', 20), point(100, 'leg-2', 1)])

    expect(averages[0]).toBe(5)
    expect(averages[1]).toBeCloseTo((2 / 21) * 100)
  })

  it('lets a 0/1 miss barely move the trend while 0/40 pulls it down hard', () => {
    const afterOneMiss = getTrailingAverages([point(50, 'prior', 10), point(0, 'one-miss', 1)])
    const afterFortyMisses = getTrailingAverages([
      point(50, 'prior', 10),
      point(0, 'forty-misses', 40),
    ])

    expect(afterOneMiss[1]).toBeCloseTo((5 / 11) * 100)
    expect(afterFortyMisses[1]).toBeCloseTo(10)
  })
})

describe('getTrendSampleCount', () => {
  it('counts plottable points up to the index, capped at the window', () => {
    const points = [point(10), point(null), point(30), point(50)]

    expect(getTrendSampleCount(points, 0)).toBe(1)
    expect(getTrendSampleCount(points, 2)).toBe(2)
    expect(getTrendSampleCount(points, 3)).toBe(3)
  })
})

describe('getLatestTrend', () => {
  it('returns null when there is no trend yet', () => {
    expect(getLatestTrend([point(null)])).toBeNull()
    expect(getLatestTrend([])).toBeNull()
  })

  it('returns the latest average and the sample count used', () => {
    expect(getLatestTrend([point(40), point(60), point(50)])).toEqual({ value: 50, sampleCount: 3 })
  })

  it('does not count gap-filled slots toward the sample size', () => {
    expect(getLatestTrend([point(40), point(null), point(60)])).toEqual({
      value: 50,
      sampleCount: 2,
    })
  })

  it('caps the sample count at the window size', () => {
    const points = Array.from({ length: 15 }, (_, index) => point(60, `s-${index}`))

    expect(getLatestTrend(points, STAT_TREND_WINDOW)).toEqual({
      value: 60,
      sampleCount: 10,
    })
  })
})
