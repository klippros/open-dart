import { describe, expect, it } from 'vitest'
import { X01PresetId } from '@open-dart/game/x01/x01Presets'
import {
  buildPlaySetupPath,
  buildX01PlaySetupPath,
  GameSetupId,
  legacySetupPathToPlaySetup,
  parseGameSetupId,
} from './playSetup'

describe('playSetup', () => {
  it('parses known setup ids', () => {
    expect(parseGameSetupId('hunter')).toBe(GameSetupId.Hunter)
    expect(parseGameSetupId('custom-x01')).toBe(GameSetupId.CustomX01)
    expect(parseGameSetupId('jdc-challenge')).toBe(GameSetupId.JdcChallenge)
    expect(parseGameSetupId('nope')).toBeNull()
  })

  it('builds play setup paths', () => {
    expect(buildPlaySetupPath(GameSetupId.Hunter)).toBe('/play?setup=hunter')
    expect(buildX01PlaySetupPath({ preset: X01PresetId.FiveOhOne })).toBe(
      '/play?setup=x01&preset=501',
    )
    expect(buildX01PlaySetupPath()).toBe('/play?setup=custom-x01')
  })

  it('maps legacy setup URLs onto play setup query params', () => {
    expect(legacySetupPathToPlaySetup('/game/hunter/setup', '?play=online')).toBe(
      '/play?setup=hunter&play=online',
    )
    expect(legacySetupPathToPlaySetup('/game/match-setup', '?preset=501')).toBe(
      '/play?setup=x01&preset=501',
    )
    expect(legacySetupPathToPlaySetup('/game/setup', '')).toBe('/play?setup=custom-x01')
    expect(legacySetupPathToPlaySetup('/play', '')).toBeNull()
  })
})
