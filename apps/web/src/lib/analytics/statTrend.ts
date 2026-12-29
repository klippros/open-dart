import type { StatTimelinePoint } from './statTimelines'

export const STAT_TREND_WINDOW = 10

export interface LatestTrend {
  value: number
  sampleCount: number
}

interface WeightedSample {
  value: number
  weight: number
}

const getPointWeight = (point: StatTimelinePoint): number => point.weight ?? 1

const getWeightedAverage = (samples: readonly WeightedSample[]): number | null => {
  const weightSum = samples.reduce((total, sample) => total + sample.weight, 0)

  if (weightSum === 0) {
    return null
  }

  const weightedSum = samples.reduce((total, sample) => total + sample.value * sample.weight, 0)

  return weightedSum / weightSum
}

export const getTrailingAverages = (
  points: StatTimelinePoint[],
  window: number = STAT_TREND_WINDOW,
): (number | null)[] => {
  const recentSamples: WeightedSample[] = []
  let previousAverage: number | null = null

  return points.map((point) => {
    if (point.value === null) {
      return previousAverage
    }

    recentSamples.push({ value: point.value, weight: getPointWeight(point) })

    if (recentSamples.length > window) {
      recentSamples.shift()
    }

    previousAverage = getWeightedAverage(recentSamples) ?? previousAverage

    return previousAverage
  })
}

export const getTrendSampleCount = (
  points: StatTimelinePoint[],
  index: number,
  window: number = STAT_TREND_WINDOW,
): number => {
  let count = 0

  for (let lookback = 0; lookback <= index; lookback += 1) {
    if (points[lookback]?.value !== null && points[lookback]?.value !== undefined) {
      count += 1
    }
  }

  return Math.min(count, window)
}

export const getLatestTrend = (
  points: StatTimelinePoint[],
  window: number = STAT_TREND_WINDOW,
): LatestTrend | null => {
  const averages = getTrailingAverages(points, window)
  let latestIndex = -1

  for (let index = 0; index < points.length; index += 1) {
    if (points[index]?.value !== null && points[index]?.value !== undefined) {
      latestIndex = index
    }
  }

  if (latestIndex === -1) {
    return null
  }

  const latestValue = averages[latestIndex]

  if (latestValue === null || latestValue === undefined) {
    return null
  }

  return {
    value: latestValue,
    sampleCount: getTrendSampleCount(points, latestIndex, window),
  }
}
