import { GameModeId } from '../types/gameMode.ts'
import type { GameConfig } from '../types/gameMode.ts'
import type { AroundTheClockConfig } from '../types/aroundTheClock.ts'
import { AroundTheClockAimMode } from '../types/aroundTheClock.ts'
import type { BigNumbersConfig } from '../types/bigNumbers.ts'
import type { ClaimTheBoardConfig } from '../types/claimTheBoard.ts'
import type { Bob27Config } from '../types/bob27.ts'
import type { HunterConfig } from '../types/hunter.ts'
import type { TenUpOneDownConfig } from '../types/tenUpOneDown.ts'
import { DEFAULT_BIG_NUMBERS_CONFIG } from '../bigNumbers/bigNumbersConfig.ts'
import { DEFAULT_BULL_RUN_CONFIG } from '../bullRun/bullRunConfig.ts'
import { DEFAULT_CLAIM_THE_BOARD_CONFIG } from '../claimTheBoard/claimTheBoardConfig.ts'
import { DEFAULT_HUNTER_CONFIG } from '../hunter/hunterConfig.ts'
import { DEFAULT_JDC_CHALLENGE_CONFIG } from '../jdcChallenge/jdcChallengeConfig.ts'
import { DEFAULT_ONE_TWENTY_ONE_CONFIG } from '../oneTwentyOne/oneTwentyOneConfig.ts'
import { DEFAULT_NINETY_NINE_DARTS_CONFIG } from '../ninetyNineDarts/ninetyNineDartsConfig.ts'
import { x01PresetConfigs, X01PresetId } from '../x01/x01Presets.ts'

export interface GameModeDefinition {
  mode: GameModeId
  defaultConfig: GameConfig
  label: string
  description: string
}

export const gameModeDefinitions: Record<GameModeId, GameModeDefinition> = {
  [GameModeId.X01]: {
    mode: GameModeId.X01,
    defaultConfig: x01PresetConfigs[X01PresetId.FiveOhOne],
    label: '501',
    description: 'Classic double-out',
  },
  [GameModeId.Bob27]: {
    mode: GameModeId.Bob27,
    defaultConfig: {
      startScore: 27,
    } satisfies Bob27Config,
    label: "Bob's 27",
    description: 'Doubles practice',
  },
  [GameModeId.OneTwentyOne]: {
    mode: GameModeId.OneTwentyOne,
    defaultConfig: DEFAULT_ONE_TWENTY_ONE_CONFIG,
    label: '121',
    description: 'Lives ladder from 121',
  },
  [GameModeId.AroundTheClock]: {
    mode: GameModeId.AroundTheClock,
    defaultConfig: {
      finishOnBull: true,
      aimMode: AroundTheClockAimMode.Any,
    } satisfies AroundTheClockConfig,
    label: 'Around the Clock',
    description: 'Hit 1 to 20; finish on 25/bull or bull',
  },
  [GameModeId.ClaimTheBoard]: {
    mode: GameModeId.ClaimTheBoard,
    defaultConfig: DEFAULT_CLAIM_THE_BOARD_CONFIG satisfies ClaimTheBoardConfig,
    label: 'Claim the Board',
    description: 'Shared targets · highest score wins · finish hits break ties',
  },
  [GameModeId.TenUpOneDown]: {
    mode: GameModeId.TenUpOneDown,
    defaultConfig: {
      startScore: 60,
      incrementUp: 10,
      decrementDown: 1,
      minScore: 2,
      doubleOut: true,
    } satisfies TenUpOneDownConfig,
    label: '10 Up 1 Down',
    description: 'Checkout up or down',
  },
  [GameModeId.NinetyNineDarts]: {
    mode: GameModeId.NinetyNineDarts,
    defaultConfig: DEFAULT_NINETY_NINE_DARTS_CONFIG,
    label: '99 Darts',
    description: '99 darts at a chosen target',
  },
  [GameModeId.Hunter]: {
    mode: GameModeId.Hunter,
    defaultConfig: DEFAULT_HUNTER_CONFIG satisfies HunterConfig,
    label: 'Hunter',
    description: 'Chase around the board · land on or pass your opponent to win',
  },
  [GameModeId.BullRun]: {
    mode: GameModeId.BullRun,
    defaultConfig: DEFAULT_BULL_RUN_CONFIG,
    label: 'Bull Run',
    description: 'Race to the bull target · outer 1, bullseye 2',
  },
  [GameModeId.BigNumbers]: {
    mode: GameModeId.BigNumbers,
    defaultConfig: DEFAULT_BIG_NUMBERS_CONFIG satisfies BigNumbersConfig,
    label: 'Big Numbers',
    description: 'Hit large singles 1–20; advance or go back',
  },
  [GameModeId.JdcChallenge]: {
    mode: GameModeId.JdcChallenge,
    defaultConfig: DEFAULT_JDC_CHALLENGE_CONFIG,
    label: 'JDC Challenge',
    description: 'Shanghai 10–15 · doubles · Shanghai 15–20',
  },
}

export const getDefaultConfig = (mode: GameModeId): GameConfig =>
  gameModeDefinitions[mode].defaultConfig

export const showsVisitHistory = (_mode: GameModeId): boolean => true

export const supportsScoreCaller = (mode: GameModeId): boolean =>
  mode !== GameModeId.AroundTheClock &&
  mode !== GameModeId.ClaimTheBoard &&
  mode !== GameModeId.NinetyNineDarts &&
  mode !== GameModeId.Hunter &&
  mode !== GameModeId.BullRun &&
  mode !== GameModeId.BigNumbers &&
  mode !== GameModeId.JdcChallenge

export const supportsVisitScoreInput = (mode: GameModeId): boolean =>
  mode === GameModeId.X01 || mode === GameModeId.OneTwentyOne || mode === GameModeId.TenUpOneDown

/** Hit-count modes commit a whole visit at once; undo must remove that visit entirely. */
export const usesWholeVisitUndo = (mode: GameModeId): boolean =>
  mode === GameModeId.Bob27 || mode === GameModeId.ClaimTheBoard || mode === GameModeId.BigNumbers
