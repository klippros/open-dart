import { runInDurableObject } from 'cloudflare:test'
import { describe, expect, it } from 'vitest'
import { canMintTurnForUser } from '../src/match/turnMint'
import { createMatchId, creatorUserId, initWaitingMatch, otherUserId } from './helpers'
import { MatchCommandName } from '../src/match/types'
import type { MatchObject } from '../src/match/MatchObject'

describe('canMintTurnForUser', () => {
  it('denies when no camera is confirmed', async () => {
    const matchId = createMatchId()
    const stub = await initWaitingMatch(matchId)
    const state = await stub.applyCommand(creatorUserId, { name: MatchCommandName.GetState })
    await stub.join({ userId: otherUserId, inviteToken: state.state?.inviteToken ?? '' })
    await stub.applyCommand(creatorUserId, { name: MatchCommandName.BeginMatch })

    const allowed = await runInDurableObject(stub, (_instance: MatchObject, durableState) =>
      canMintTurnForUser(durableState.storage.sql, creatorUserId),
    )
    expect(allowed).toBe(false)
  })

  it('allows when the user has a confirmed camera', async () => {
    const matchId = createMatchId()
    const stub = await initWaitingMatch(matchId)
    const state = await stub.applyCommand(creatorUserId, { name: MatchCommandName.GetState })
    await stub.join({ userId: otherUserId, inviteToken: state.state?.inviteToken ?? '' })
    await stub.applyCommand(creatorUserId, { name: MatchCommandName.BeginMatch })

    await runInDurableObject(stub, (_instance: MatchObject, durableState) => {
      const sql = durableState.storage.sql
      sql.exec(
        `
          INSERT INTO match_camera (
            user_id, confirmed_camera_id, viewer_watching_opponent, confirmed_at, transmit_ms_total
          )
          VALUES (?, 'cam', 0, ?, 0)
        `,
        creatorUserId,
        Date.now(),
      )
    })

    const allowed = await runInDurableObject(stub, (_instance: MatchObject, durableState) =>
      canMintTurnForUser(durableState.storage.sql, otherUserId),
    )
    expect(allowed).toBe(true)
  })
})
