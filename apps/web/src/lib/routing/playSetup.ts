import type { X01Config } from '@open-dart/game/types/x01'
import type { X01PresetId } from '@open-dart/game/x01/x01Presets'
import { buildX01GameSearchParams } from '@open-dart/game/x01/x01Presets'

/** Query key for which setup dialog is open on /play. */
export const PLAY_SETUP_QUERY_KEY = 'setup'

export enum GameSetupId {
  X01 = 'x01',
  CustomX01 = 'custom-x01',
  ClaimTheBoard = 'claim-the-board',
  Hunter = 'hunter',
  BullRun = 'bull-run',
  AroundTheClock = 'around-the-clock',
  NinetyNineDarts = '99-darts',
  BigNumbers = 'big-numbers',
  Bob27 = 'bob27',
  OneTwentyOne = '121',
  TenUpOneDown = '10-up-1-down',
  JdcChallenge = 'jdc-challenge',
}

const SETUP_BY_ID: Record<string, GameSetupId> = Object.fromEntries(
  Object.values(GameSetupId).map((setupId) => [setupId, setupId]),
)

export const parseGameSetupId = (value: string | null): GameSetupId | null => {
  if (value === null) {
    return null
  }

  return SETUP_BY_ID[value] ?? null
}

export const buildPlaySetupPath = (
  setupId: GameSetupId,
  extraParams?: URLSearchParams | Record<string, string>,
): string => {
  const params = new URLSearchParams()
  params.set(PLAY_SETUP_QUERY_KEY, setupId)

  const extra =
    extraParams instanceof URLSearchParams ? extraParams : new URLSearchParams(extraParams ?? {})

  for (const [key, value] of extra.entries()) {
    if (key === PLAY_SETUP_QUERY_KEY) {
      continue
    }
    params.set(key, value)
  }

  return `/play?${params.toString()}`
}

export const buildX01PlaySetupPath = (options?: {
  preset?: X01PresetId
  config?: X01Config
  online?: boolean
}): string => {
  if (options?.preset !== undefined) {
    const params: Record<string, string> = { preset: options.preset }
    if (options.online === true) {
      params.play = 'online'
    }
    return buildPlaySetupPath(GameSetupId.X01, params)
  }

  if (options?.config !== undefined) {
    const params = buildX01GameSearchParams(options.config)
    if (options.online === true) {
      params.set('play', 'online')
    }
    return buildPlaySetupPath(GameSetupId.X01, params)
  }

  return buildPlaySetupPath(GameSetupId.CustomX01)
}

/** Map legacy full-page setup URLs onto /play?setup=… */
export const legacySetupPathToPlaySetup = (pathname: string, search: string): string | null => {
  const params = new URLSearchParams(search)

  switch (pathname) {
    case '/game/match-setup':
      return buildPlaySetupPath(GameSetupId.X01, params)
    case '/game/setup':
      return buildPlaySetupPath(GameSetupId.CustomX01, params)
    case '/game/around-the-clock/setup':
      return buildPlaySetupPath(GameSetupId.AroundTheClock, params)
    case '/game/claim-the-board/setup':
      return buildPlaySetupPath(GameSetupId.ClaimTheBoard, params)
    case '/game/hunter/setup':
      return buildPlaySetupPath(GameSetupId.Hunter, params)
    case '/game/bull-run/setup':
      return buildPlaySetupPath(GameSetupId.BullRun, params)
    case '/game/99-darts/setup':
      return buildPlaySetupPath(GameSetupId.NinetyNineDarts, params)
    case '/game/big-numbers/setup':
      return buildPlaySetupPath(GameSetupId.BigNumbers, params)
    default:
      return null
  }
}
