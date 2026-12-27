import { runDurableObjectAlarm, runInDurableObject } from 'cloudflare:test'
import { env, exports } from 'cloudflare:workers'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CameraEndReason, CameraMessageKind } from '../src/match/camera'
import { CAMERA_MATCH_BUDGET_MS } from '../src/match/constants'
import type { MatchObject } from '../src/match/MatchObject'
import { DeadlineKind, MatchCommandName, MatchStatus } from '../src/match/types'
import {
  createMatchId,
  creatorUserId,
  initWaitingMatch,
  openMatchSocket,
  otherUserId,
  signAccessToken,
  thirdUserId,
} from './helpers'

interface Inbox {
  messages: Record<string, unknown>[]
}

const collect = (socket: WebSocket): Inbox => {
  const inbox: Inbox = { messages: [] }
  socket.addEventListener('message', (event) => {
    inbox.messages.push(JSON.parse(String(event.data)) as Record<string, unknown>)
  })
  return inbox
}

const settle = async (): Promise<void> => {
  await new Promise<void>((resolve) => {
    setTimeout(resolve, 200)
  })
}

const waitFor = async (predicate: () => Promise<boolean>, timeoutMs = 2_000): Promise<void> => {
  const started = Date.now()
  while (Date.now() - started < timeoutMs) {
    if (await predicate()) {
      return
    }
    await settle()
  }
  throw new Error('Timed out waiting for camera test condition')
}

const waitForConfirmedCamera = async (
  stub: DurableObjectStub<MatchObject>,
  userId: string,
  cameraId: string,
): Promise<void> => {
  await waitFor(async () =>
    (await cameraTables(stub)).cameras.some(
      (row) => row.user_id === userId && row.confirmed_camera_id === cameraId,
    ),
  )
}

const waitForViewerWatching = async (
  stub: DurableObjectStub<MatchObject>,
  userId: string,
  watching: boolean,
): Promise<void> => {
  await waitFor(async () =>
    (await cameraTables(stub)).cameras.some(
      (row) => row.user_id === userId && row.viewer_watching_opponent === (watching ? 1 : 0),
    ),
  )
}

const ofKind = (inbox: Inbox, kind: string): Record<string, unknown>[] =>
  inbox.messages.filter((message) => message.type === 'camera' && message.kind === kind)

const camera = (kind: CameraMessageKind, extra: Record<string, unknown> = {}): string =>
  JSON.stringify({ type: 'camera', kind, ...extra })

const startActiveMatch = async (): Promise<{
  matchId: string
  stub: DurableObjectStub<MatchObject>
}> => {
  const matchId = createMatchId()
  const stub = await initWaitingMatch(matchId)
  const state = await stub.applyCommand(creatorUserId, { name: MatchCommandName.GetState })
  await stub.join({ userId: otherUserId, inviteToken: state.state?.inviteToken ?? '' })
  await stub.applyCommand(creatorUserId, { name: MatchCommandName.BeginMatch })
  return { matchId, stub }
}

const turnUrl = (matchId: string): string =>
  `https://match.example/v1/matches/${matchId}/turn-credentials`

const cameraTables = (stub: DurableObjectStub<MatchObject>) =>
  runInDurableObject(stub, (_instance: MatchObject, state) => ({
    cameras: state.storage.sql.exec('SELECT * FROM match_camera').toArray(),
  }))

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('camera signaling', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(
          new Response(
            JSON.stringify({
              iceServers: [{ urls: ['turn:turn.example:3478'], username: 'u', credential: 'c' }],
            }),
            { status: 201 },
          ),
        ),
      ),
    )
  })

  it('routes offers to the target only and never as match state', async () => {
    const { stub } = await startActiveMatch()
    const alice = await openMatchSocket(stub, creatorUserId)
    const bob = await openMatchSocket(stub, otherUserId)
    const aliceInbox = collect(alice)
    const bobInbox = collect(bob)
    await settle()

    alice.send(camera(CameraMessageKind.AnnounceConfirmed, { cameraId: 'cam-a' }))
    await waitForConfirmedCamera(stub, creatorUserId, 'cam-a')
    bob.send(camera(CameraMessageKind.WatchStart))
    await waitForViewerWatching(stub, otherUserId, true)
    aliceInbox.messages.length = 0
    bobInbox.messages.length = 0

    bob.send(
      camera(CameraMessageKind.WebrtcOffer, {
        targetUserId: creatorUserId,
        watcherUserId: otherUserId,
        sdp: 'v=0',
      }),
    )
    await settle()

    const offers = ofKind(aliceInbox, CameraMessageKind.WebrtcOffer)
    expect(offers).toHaveLength(1)
    expect(offers[0]).toMatchObject({
      fromUserId: otherUserId,
      watcherUserId: otherUserId,
      sdp: 'v=0',
    })
    expect(ofKind(bobInbox, CameraMessageKind.WebrtcOffer)).toHaveLength(0)
    expect(aliceInbox.messages.filter((message) => message.type === 'state')).toHaveLength(0)
  })

  it('rejects signaling with a mismatched watcherUserId', async () => {
    const { stub } = await startActiveMatch()
    const alice = await openMatchSocket(stub, creatorUserId)
    const bob = await openMatchSocket(stub, otherUserId)
    const bobInbox = collect(bob)

    alice.send(camera(CameraMessageKind.AnnounceConfirmed, { cameraId: 'cam-a' }))
    await waitForConfirmedCamera(stub, creatorUserId, 'cam-a')
    bob.send(camera(CameraMessageKind.WatchStart))
    await waitForViewerWatching(stub, otherUserId, true)
    bobInbox.messages.length = 0

    bob.send(
      camera(CameraMessageKind.WebrtcOffer, {
        targetUserId: creatorUserId,
        watcherUserId: creatorUserId,
        sdp: 'v=0',
      }),
    )
    await waitFor(async () => bobInbox.messages.some((message) => message.type === 'error'))

    expect(ofKind(bobInbox, CameraMessageKind.WebrtcOffer)).toHaveLength(0)
  })

  it('rejects signaling without an agreed viewer', async () => {
    const { stub } = await startActiveMatch()
    const alice = await openMatchSocket(stub, creatorUserId)
    const bob = await openMatchSocket(stub, otherUserId)
    const aliceInbox = collect(alice)
    const bobInbox = collect(bob)

    alice.send(camera(CameraMessageKind.AnnounceConfirmed, { cameraId: 'cam-a' }))
    bob.send(
      camera(CameraMessageKind.WebrtcOffer, {
        targetUserId: creatorUserId,
        watcherUserId: otherUserId,
        sdp: 'v=0',
      }),
    )
    await waitFor(async () => bobInbox.messages.some((message) => message.type === 'error'))

    expect(ofKind(aliceInbox, CameraMessageKind.WebrtcOffer)).toHaveLength(0)
  })

  it('viewer stop clears consent', async () => {
    const { stub } = await startActiveMatch()
    const alice = await openMatchSocket(stub, creatorUserId)
    const bob = await openMatchSocket(stub, otherUserId)
    const aliceInbox = collect(alice)

    alice.send(camera(CameraMessageKind.AnnounceConfirmed, { cameraId: 'cam-a' }))
    await waitForConfirmedCamera(stub, creatorUserId, 'cam-a')
    bob.send(camera(CameraMessageKind.WatchStart))
    await waitForViewerWatching(stub, otherUserId, true)

    bob.send(camera(CameraMessageKind.WatchStop))
    await waitForViewerWatching(stub, otherUserId, false)
    expect(ofKind(aliceInbox, CameraMessageKind.WatchStop)).toHaveLength(1)

    bob.send(
      camera(CameraMessageKind.WebrtcAnswer, {
        targetUserId: creatorUserId,
        watcherUserId: otherUserId,
        sdp: 'x',
      }),
    )
    await settle()
    expect(
      aliceInbox.messages.filter((message) => message.kind === CameraMessageKind.WebrtcAnswer),
    ).toHaveLength(0)
  })

  it('publisher player disconnect clears camera and notifies the opponent', async () => {
    const { stub } = await startActiveMatch()
    const alice = await openMatchSocket(stub, creatorUserId)
    const bob = await openMatchSocket(stub, otherUserId)
    const bobInbox = collect(bob)

    alice.send(camera(CameraMessageKind.AnnounceConfirmed, { cameraId: 'cam-a' }))
    await waitForConfirmedCamera(stub, creatorUserId, 'cam-a')
    expect(ofKind(bobInbox, CameraMessageKind.Presence).length).toBeGreaterThan(0)
    bobInbox.messages.length = 0

    alice.close(1000, 'bye')
    await waitFor(async () =>
      (await cameraTables(stub)).cameras.some(
        (row) => row.user_id === creatorUserId && row.confirmed_camera_id === null,
      ),
    )

    expect(ofKind(bobInbox, CameraMessageKind.CameraEnded).length).toBeGreaterThan(0)
    const presence = ofKind(bobInbox, CameraMessageKind.Presence).at(-1)
    expect(presence?.cameras).toEqual([])
    expect((await cameraTables(stub)).cameras).toContainEqual(
      expect.objectContaining({ user_id: creatorUserId, confirmed_camera_id: null }),
    )
  })

  it('closing the publishing socket clears camera while another player socket stays open', async () => {
    const { stub } = await startActiveMatch()
    const aliceCamera = await openMatchSocket(stub, creatorUserId)
    const aliceScore = await openMatchSocket(stub, creatorUserId)
    const bob = await openMatchSocket(stub, otherUserId)
    const bobInbox = collect(bob)

    aliceCamera.send(camera(CameraMessageKind.AnnounceConfirmed, { cameraId: 'cam-a' }))
    await waitForConfirmedCamera(stub, creatorUserId, 'cam-a')
    bobInbox.messages.length = 0

    aliceCamera.close(1000, 'camera tab left')
    await waitFor(async () =>
      (await cameraTables(stub)).cameras.some(
        (row) => row.user_id === creatorUserId && row.confirmed_camera_id === null,
      ),
    )

    expect(ofKind(bobInbox, CameraMessageKind.CameraEnded).length).toBeGreaterThan(0)
    expect((await cameraTables(stub)).cameras).toContainEqual(
      expect.objectContaining({ user_id: creatorUserId, confirmed_camera_id: null }),
    )

    const state = await stub.applyCommand(creatorUserId, { name: MatchCommandName.GetState })
    expect(state.state?.players.find((player) => player.userId === creatorUserId)?.connected).toBe(
      true,
    )

    aliceScore.close(1000, 'done')
    bob.close(1000, 'done')
  })

  it('closing a non-publishing player socket leaves the camera announced', async () => {
    const { stub } = await startActiveMatch()
    const aliceCamera = await openMatchSocket(stub, creatorUserId)
    const aliceScore = await openMatchSocket(stub, creatorUserId)
    const bob = await openMatchSocket(stub, otherUserId)

    aliceCamera.send(camera(CameraMessageKind.AnnounceConfirmed, { cameraId: 'cam-a' }))
    await waitForConfirmedCamera(stub, creatorUserId, 'cam-a')

    aliceScore.close(1000, 'score tab left')
    await settle()
    await settle()

    expect((await cameraTables(stub)).cameras).toContainEqual(
      expect.objectContaining({ user_id: creatorUserId, confirmed_camera_id: 'cam-a' }),
    )

    aliceCamera.close(1000, 'done')
    bob.close(1000, 'done')
  })

  it('viewer player disconnect stops watching for the publisher', async () => {
    const { stub } = await startActiveMatch()
    const alice = await openMatchSocket(stub, creatorUserId)
    const bob = await openMatchSocket(stub, otherUserId)
    const aliceInbox = collect(alice)

    alice.send(camera(CameraMessageKind.AnnounceConfirmed, { cameraId: 'cam-a' }))
    await waitForConfirmedCamera(stub, creatorUserId, 'cam-a')
    bob.send(camera(CameraMessageKind.WatchStart))
    await waitForViewerWatching(stub, otherUserId, true)
    aliceInbox.messages.length = 0

    bob.close(1000, 'bye')
    await waitForViewerWatching(stub, otherUserId, false)

    expect(ofKind(aliceInbox, CameraMessageKind.WatchStop).length).toBeGreaterThan(0)
    expect((await cameraTables(stub)).cameras).toContainEqual(
      expect.objectContaining({ user_id: otherUserId, viewer_watching_opponent: 0 }),
    )
  })

  it('terminal match status clears camera fields and notifies peers', async () => {
    const { stub } = await startActiveMatch()
    const alice = await openMatchSocket(stub, creatorUserId)
    const bob = await openMatchSocket(stub, otherUserId)
    const bobInbox = collect(bob)

    alice.send(camera(CameraMessageKind.AnnounceConfirmed, { cameraId: 'cam-a' }))
    await settle()
    bob.send(camera(CameraMessageKind.WatchStart))
    await settle()
    expect((await cameraTables(stub)).cameras.length).toBeGreaterThan(0)

    const abandoned = await stub.applyCommand(creatorUserId, {
      name: MatchCommandName.AbandonMatch,
    })
    expect(abandoned.state?.status).toBe(MatchStatus.Completed)
    await settle()

    const tables = await cameraTables(stub)
    expect(tables.cameras).toHaveLength(0)
    expect(ofKind(bobInbox, CameraMessageKind.CameraEnded).length).toBeGreaterThan(0)
  })
})

describe('turn credentials', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(
          new Response(
            JSON.stringify({
              iceServers: [{ urls: ['turn:turn.example:3478'], username: 'u', credential: 'c' }],
            }),
            { status: 201 },
          ),
        ),
      ),
    )
  })

  it('refuses non-participants', async () => {
    const { matchId } = await startActiveMatch()
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)

    const response = await exports.default.fetch(turnUrl(matchId), {
      method: 'POST',
      headers: { Authorization: `Bearer ${await signAccessToken(thirdUserId)}` },
    })

    expect(response.status).toBe(403)
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('refuses when the match is not active', async () => {
    const matchId = createMatchId()
    await initWaitingMatch(matchId)

    const response = await exports.default.fetch(turnUrl(matchId), {
      method: 'POST',
      headers: { Authorization: `Bearer ${await signAccessToken(creatorUserId)}` },
    })

    expect(response.status).toBe(409)
  })

  it('refuses mint without confirmed camera usage', async () => {
    const { matchId } = await startActiveMatch()
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)

    const response = await exports.default.fetch(turnUrl(matchId), {
      method: 'POST',
      headers: { Authorization: `Bearer ${await signAccessToken(creatorUserId)}` },
    })

    expect(response.status).toBe(409)
    expect(await response.json()).toEqual({ error: 'camera_required' })
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('mints ice servers for participants with confirmed camera', async () => {
    const { matchId, stub } = await startActiveMatch()
    const fetchSpy = vi.fn(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            iceServers: [{ urls: ['turn:turn.example:3478'], username: 'u', credential: 'c' }],
          }),
        ),
      ),
    )
    vi.stubGlobal('fetch', fetchSpy)

    const alice = await openMatchSocket(stub, creatorUserId)
    alice.send(camera(CameraMessageKind.AnnounceConfirmed, { cameraId: 'cam-a' }))
    await waitForConfirmedCamera(stub, creatorUserId, 'cam-a')

    const response = await exports.default.fetch(turnUrl(matchId), {
      method: 'POST',
      headers: { Authorization: `Bearer ${await signAccessToken(creatorUserId)}` },
    })

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      iceServers: [{ urls: ['turn:turn.example:3478'], username: 'u', credential: 'c' }],
    })
    const calls = fetchSpy.mock.calls as unknown as [string, RequestInit][]
    expect(calls[0]?.[0]).toBe(
      `https://rtc.live.cloudflare.com/v1/turn/keys/${env.TURN_KEY_ID}/credentials/generate-ice-servers`,
    )
    expect(calls[0]?.[1].headers).toMatchObject({ Authorization: `Bearer ${env.TURN_API_TOKEN}` })
    const mintBody = calls[0]?.[1].body
    expect(typeof mintBody).toBe('string')
    expect(JSON.parse(mintBody as string)).toEqual({ ttl: 900 })
  })

  it('rate limits after twenty mints in ten minutes', async () => {
    const { matchId, stub } = await startActiveMatch()
    const alice = await openMatchSocket(stub, creatorUserId)
    alice.send(camera(CameraMessageKind.AnnounceConfirmed, { cameraId: 'cam-a' }))
    await waitForConfirmedCamera(stub, creatorUserId, 'cam-a')

    let fetchSpy = vi.fn(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            iceServers: [{ urls: ['turn:turn.example:3478'], username: 'u', credential: 'c' }],
          }),
          { status: 201 },
        ),
      ),
    )
    vi.stubGlobal('fetch', fetchSpy)

    const auth = { Authorization: `Bearer ${await signAccessToken(creatorUserId)}` }
    for (let index = 0; index < 20; index += 1) {
      const response = await exports.default.fetch(turnUrl(matchId), {
        method: 'POST',
        headers: auth,
      })
      expect(response.status).toBe(200)
    }

    fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)
    const limited = await exports.default.fetch(turnUrl(matchId), { method: 'POST', headers: auth })
    expect(limited.status).toBe(429)
    expect(await limited.json()).toEqual({ error: 'rate_limited' })
    expect(fetchSpy).not.toHaveBeenCalled()
  })
})

describe('camera stream caps', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(
          new Response(
            JSON.stringify({
              iceServers: [{ urls: ['turn:turn.example:3478'], username: 'u', credential: 'c' }],
            }),
            { status: 201 },
          ),
        ),
      ),
    )
  })

  it('clears confirmed camera when continuous limit alarm fires', async () => {
    const { stub } = await startActiveMatch()
    const alice = await openMatchSocket(stub, creatorUserId)
    const bob = await openMatchSocket(stub, otherUserId)
    const aliceInbox = collect(alice)
    const bobInbox = collect(bob)

    alice.send(camera(CameraMessageKind.AnnounceConfirmed, { cameraId: 'cam-a' }))
    await settle()
    aliceInbox.messages.length = 0
    bobInbox.messages.length = 0

    await runInDurableObject(stub, async (_instance: MatchObject, state) => {
      const sql = state.storage.sql
      sql.exec(
        'UPDATE match_camera SET confirmed_at = ? WHERE user_id = ?',
        Date.now() - 46 * 60 * 1000,
        creatorUserId,
      )
      sql.exec('UPDATE deadlines SET fire_at = 0 WHERE kind = ?', DeadlineKind.CameraLimit)
    })

    await runDurableObjectAlarm(stub)
    await settle()

    expect(ofKind(aliceInbox, CameraMessageKind.CameraEnded)).toContainEqual(
      expect.objectContaining({
        reason: CameraEndReason.StreamLimit,
        userId: creatorUserId,
      }),
    )
    expect(ofKind(bobInbox, CameraMessageKind.CameraEnded)).toContainEqual(
      expect.objectContaining({
        reason: CameraEndReason.StreamLimit,
        userId: creatorUserId,
      }),
    )
    expect((await cameraTables(stub)).cameras).toContainEqual(
      expect.objectContaining({
        user_id: creatorUserId,
        confirmed_camera_id: null,
        confirmed_at: null,
      }),
    )
  })

  it('rejects announce after match budget is exhausted', async () => {
    const { stub } = await startActiveMatch()
    const alice = await openMatchSocket(stub, creatorUserId)
    const aliceInbox = collect(alice)

    alice.send(camera(CameraMessageKind.AnnounceConfirmed, { cameraId: 'cam-a' }))
    await settle()
    alice.send(camera(CameraMessageKind.ClearConfirmed))
    await settle()

    await runInDurableObject(stub, async (_instance: MatchObject, state) => {
      state.storage.sql.exec(
        `
          UPDATE match_camera
          SET transmit_ms_total = ?, confirmed_at = NULL, confirmed_camera_id = NULL
          WHERE user_id = ?
        `,
        CAMERA_MATCH_BUDGET_MS,
        creatorUserId,
      )
    })

    aliceInbox.messages.length = 0
    alice.send(camera(CameraMessageKind.AnnounceConfirmed, { cameraId: 'cam-b' }))
    await settle()

    expect(
      aliceInbox.messages.some(
        (message) =>
          message.type === 'error' && String(message.message).includes('Camera time limit reached'),
      ),
    ).toBe(true)
    expect((await cameraTables(stub)).cameras).toContainEqual(
      expect.objectContaining({
        user_id: creatorUserId,
        confirmed_camera_id: null,
        transmit_ms_total: CAMERA_MATCH_BUDGET_MS,
      }),
    )
  })
})

describe('turn credential revoke', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL) => {
        const url =
          typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
        if (url.includes('/revoke')) {
          return Promise.resolve(new Response(null, { status: 204 }))
        }
        return Promise.resolve(
          new Response(
            JSON.stringify({
              iceServers: [
                { urls: ['turn:turn.example:3478'], username: 'turn-user-1', credential: 'c' },
              ],
            }),
            { status: 201 },
          ),
        )
      }),
    )
  })

  it('revokes stored usernames when camera is cleared', async () => {
    const { matchId, stub } = await startActiveMatch()
    const alice = await openMatchSocket(stub, creatorUserId)

    alice.send(camera(CameraMessageKind.AnnounceConfirmed, { cameraId: 'cam-a' }))
    await waitForConfirmedCamera(stub, creatorUserId, 'cam-a')

    await exports.default.fetch(turnUrl(matchId), {
      method: 'POST',
      headers: { Authorization: `Bearer ${await signAccessToken(creatorUserId)}` },
    })
    await settle()

    const fetchSpy = vi.mocked(globalThis.fetch)
    fetchSpy.mockClear()

    alice.send(camera(CameraMessageKind.ClearConfirmed))
    await settle()
    await settle()

    const readFetchUrl = (value: unknown): string => {
      if (typeof value === 'string') {
        return value
      }
      if (value instanceof URL) {
        return value.href
      }
      if (typeof Request !== 'undefined' && value instanceof Request) {
        return value.url
      }
      return ''
    }
    const revokeCalls = fetchSpy.mock.calls.filter(([requestUrl]) =>
      readFetchUrl(requestUrl).includes('/revoke'),
    )
    expect(revokeCalls.length).toBeGreaterThan(0)
    expect(readFetchUrl(revokeCalls[0]?.[0])).toContain('turn-user-1')
  })
})
