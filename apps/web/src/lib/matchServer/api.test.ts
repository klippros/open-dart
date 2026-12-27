import { describe, expect, it } from 'vitest'
import { GameModeId } from '@open-dart/game/types/gameMode'
import { AroundTheClockAimMode } from '@open-dart/game/types/aroundTheClock'
import {
  buildInviteAbsoluteUrl,
  buildInvitePath,
  buildMatchCameraPath,
  buildMatchPath,
  buildOnlineCreateMatchBody,
  buildV1CreateMatchBody,
} from './api'
import { MatchPlayerSlot, V1_ONLINE_X01_CONFIG } from './types'

describe('matchServer api helpers', () => {
  it('builds v1 create-match bodies for 501 only', () => {
    expect(buildV1CreateMatchBody(3, MatchPlayerSlot.Joiner)).toEqual({
      mode: GameModeId.X01,
      config: { ...V1_ONLINE_X01_CONFIG },
      legsToWin: 3,
      startingPlayerSlot: MatchPlayerSlot.Joiner,
    })
  })

  it('builds v1 create-match bodies with random first throw', () => {
    expect(buildV1CreateMatchBody(2, MatchPlayerSlot.Random)).toEqual({
      mode: GameModeId.X01,
      config: { ...V1_ONLINE_X01_CONFIG },
      legsToWin: 2,
      startingPlayerSlot: MatchPlayerSlot.Random,
    })
  })

  it('builds claim-the-board create-match bodies', () => {
    expect(
      buildOnlineCreateMatchBody(
        GameModeId.ClaimTheBoard,
        { aimMode: AroundTheClockAimMode.Doubles },
        2,
        MatchPlayerSlot.Creator,
      ),
    ).toEqual({
      mode: GameModeId.ClaimTheBoard,
      config: { aimMode: AroundTheClockAimMode.Doubles },
      legsToWin: 2,
      startingPlayerSlot: MatchPlayerSlot.Creator,
    })
  })

  it('builds invite and match paths under the app router', () => {
    const token = '11111111-1111-1111-1111-111111111111'
    const matchId = '22222222-2222-2222-2222-222222222222'

    expect(buildInvitePath(token)).toBe(`/match/join/${token}`)
    expect(buildMatchPath(matchId)).toBe(`/match/${matchId}`)
    expect(buildMatchCameraPath(matchId)).toBe(`/match/${matchId}/camera`)
    expect(buildInviteAbsoluteUrl(token, 'https://example.com', '/')).toBe(
      `https://example.com/match/join/${token}`,
    )
  })
})
