import { X01PresetId } from '@open-dart/game/x01/x01Presets'
import { buildPlaySetupPath, buildX01PlaySetupPath, GameSetupId } from '../../lib/routing/playSetup'

export interface PlayPageModeLink {
  id: string
  label: string
  to: string
  onlineCapable?: boolean
}

export const MATCH_MODES: readonly PlayPageModeLink[] = [
  {
    id: X01PresetId.FiveOhOne,
    label: '501',
    to: buildX01PlaySetupPath({ preset: X01PresetId.FiveOhOne }),
    onlineCapable: true,
  },
  {
    id: X01PresetId.OneSeventy,
    label: '170',
    to: buildX01PlaySetupPath({ preset: X01PresetId.OneSeventy }),
    onlineCapable: true,
  },
  {
    id: 'claim-the-board',
    label: 'Claim the Board',
    to: buildPlaySetupPath(GameSetupId.ClaimTheBoard),
    onlineCapable: true,
  },
  {
    id: 'hunter',
    label: 'Hunter',
    to: buildPlaySetupPath(GameSetupId.Hunter),
    onlineCapable: true,
  },
  {
    id: 'bull-run',
    label: 'Bull Run',
    to: buildPlaySetupPath(GameSetupId.BullRun),
    onlineCapable: true,
  },
  {
    id: 'custom-x01',
    label: 'Custom x01',
    to: buildPlaySetupPath(GameSetupId.CustomX01),
  },
]

export const PRACTICE_MODES: readonly PlayPageModeLink[] = [
  {
    id: 'bob',
    label: "Bob's 27",
    to: buildPlaySetupPath(GameSetupId.Bob27),
  },
  {
    id: '121',
    label: '121',
    to: buildPlaySetupPath(GameSetupId.OneTwentyOne),
  },
  {
    id: 'around-the-clock',
    label: 'Around the Clock',
    to: buildPlaySetupPath(GameSetupId.AroundTheClock),
  },
  {
    id: '10-up-1-down',
    label: '10 Up 1 Down',
    to: buildPlaySetupPath(GameSetupId.TenUpOneDown),
  },
  {
    id: '99-darts',
    label: '99 Darts',
    to: buildPlaySetupPath(GameSetupId.NinetyNineDarts),
  },
  {
    id: 'big-numbers',
    label: 'Big Numbers',
    to: buildPlaySetupPath(GameSetupId.BigNumbers),
  },
  {
    id: 'jdc-challenge',
    label: 'JDC Challenge',
    to: buildPlaySetupPath(GameSetupId.JdcChallenge),
  },
]
