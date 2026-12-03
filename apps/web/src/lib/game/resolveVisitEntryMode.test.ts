import { describe, expect, it } from 'vitest'
import { SingleDartScoringMode } from '../../types/settings'
import { VisitInputMode } from '@open-dart/game/types/visit'
import { resolveVisitEntryMode, shouldHideVisitDartSlots } from './resolveVisitEntryMode'

describe('resolveVisitEntryMode', () => {
  it('always uses per-dart when setting is Always', () => {
    expect(resolveVisitEntryMode(SingleDartScoringMode.Always, 501)).toBe(VisitInputMode.PerDart)
    expect(resolveVisitEntryMode(SingleDartScoringMode.Always, 40)).toBe(VisitInputMode.PerDart)
  })

  it('always uses visit score when setting is Never', () => {
    expect(resolveVisitEntryMode(SingleDartScoringMode.Never, 501)).toBe(VisitInputMode.VisitScore)
    expect(resolveVisitEntryMode(SingleDartScoringMode.Never, 40)).toBe(VisitInputMode.VisitScore)
  })

  it('uses visit score above 170 and per-dart at or below under Sub 171', () => {
    expect(resolveVisitEntryMode(SingleDartScoringMode.Sub171, 501)).toBe(VisitInputMode.VisitScore)
    expect(resolveVisitEntryMode(SingleDartScoringMode.Sub171, 171)).toBe(VisitInputMode.VisitScore)
    expect(resolveVisitEntryMode(SingleDartScoringMode.Sub171, 170)).toBe(VisitInputMode.PerDart)
    expect(resolveVisitEntryMode(SingleDartScoringMode.Sub171, 40)).toBe(VisitInputMode.PerDart)
  })

  it('override wins over setting and remaining', () => {
    expect(resolveVisitEntryMode(SingleDartScoringMode.Sub171, 501, VisitInputMode.PerDart)).toBe(
      VisitInputMode.PerDart,
    )
    expect(resolveVisitEntryMode(SingleDartScoringMode.Always, 40, VisitInputMode.VisitScore)).toBe(
      VisitInputMode.VisitScore,
    )
  })
})

describe('shouldHideVisitDartSlots', () => {
  it('hides empty visit-score slots above the finishing range', () => {
    expect(shouldHideVisitDartSlots(VisitInputMode.VisitScore, 0, 171)).toBe(true)
    expect(shouldHideVisitDartSlots(VisitInputMode.VisitScore, 0, 501)).toBe(true)
  })

  it('keeps slots visible in the finishing range for checkout paths', () => {
    expect(shouldHideVisitDartSlots(VisitInputMode.VisitScore, 0, 170)).toBe(false)
    expect(shouldHideVisitDartSlots(VisitInputMode.VisitScore, 0, 40)).toBe(false)
  })

  it('keeps slots visible for per-dart entry or once darts are pending', () => {
    expect(shouldHideVisitDartSlots(VisitInputMode.PerDart, 0, 501)).toBe(false)
    expect(shouldHideVisitDartSlots(VisitInputMode.VisitScore, 1, 501)).toBe(false)
  })
})
