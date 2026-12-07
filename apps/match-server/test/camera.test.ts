import { runInDurableObject } from 'cloudflare:test'
import { env, exports } from 'cloudflare:workers'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CameraMessageKind } from '../src/match/camera'
import { MATCH_CAMERA_TOKEN_HEADER } from '../src/match/constants'
import type { MatchObject } from '../src/match/MatchObject'
import { MatchCommandName, MatchStatus } from '../src/match/types'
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
    setTimeout(resolve, 80)
  })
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
    pairings: state.storage.sql.exec('SELECT * FROM camera_pairing').toArray(),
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
    await settle()
    bob.send(camera(CameraMessageKind.WatchStart))
    await settle()
    expect((await cameraTables(stub)).cameras).toContainEqual(
      expect.objectContaining({ user_id: otherUserId, viewer_watching_opponent: 1 }),
    )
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
    await settle()
    bob.send(camera(CameraMessageKind.WatchStart))
    await settle()
    bobInbox.messages.length = 0

    bob.send(
      camera(CameraMessageKind.WebrtcOffer, {
        targetUserId: creatorUserId,
        watcherUserId: creatorUserId,
        sdp: 'v=0',
      }),
    )
    await settle()

    expect(bobInbox.messages.some((message) => message.type === 'error')).toBe(true)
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
    await settle()

    expect(bobInbox.messages.some((message) => message.type === 'error')).toBe(true)
    expect(ofKind(aliceInbox, CameraMessageKind.WebrtcOffer)).toHaveLength(0)
  })

  it('viewer stop clears consent', async () => {
    const { stub } = await startActiveMatch()
    const alice = await openMatchSocket(stub, creatorUserId)
    const bob = await openMatchSocket(stub, otherUserId)
    const aliceInbox = collect(alice)

    alice.send(camera(CameraMessageKind.AnnounceConfirmed, { cameraId: 'cam-a' }))
    await settle()
    bob.send(camera(CameraMessageKind.WatchStart))
    await settle()
    expect((await cameraTables(stub)).cameras).toContainEqual(
      expect.objectContaining({ user_id: otherUserId, viewer_watching_opponent: 1 }),
    )

    bob.send(camera(CameraMessageKind.WatchStop))
    await settle()

    expect((await cameraTables(stub)).cameras).toContainEqual(
      expect.objectContaining({ user_id: otherUserId, viewer_watching_opponent: 0 }),
    )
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
    await settle()
    expect(ofKind(bobInbox, CameraMessageKind.Presence).length).toBeGreaterThan(0)
    bobInbox.messages.length = 0

    alice.close(1000, 'bye')
    await settle()
    await settle()

    expect(ofKind(bobInbox, CameraMessageKind.CameraEnded).length).toBeGreaterThan(0)
    const presence = ofKind(bobInbox, CameraMessageKind.Presence).at(-1)
    expect(presence?.cameras).toEqual([])
    expect((await cameraTables(stub)).cameras).toContainEqual(
      expect.objectContaining({ user_id: creatorUserId, confirmed_camera_id: null }),
    )
  })

  it('viewer player disconnect stops watching for the publisher', async () => {
    const { stub } = await startActiveMatch()
    const alice = await openMatchSocket(stub, creatorUserId)
    const bob = await openMatchSocket(stub, otherUserId)
    const aliceInbox = collect(alice)

    alice.send(camera(CameraMessageKind.AnnounceConfirmed, { cameraId: 'cam-a' }))
    await settle()
    bob.send(camera(CameraMessageKind.WatchStart))
    await settle()
    expect((await cameraTables(stub)).cameras).toContainEqual(
      expect.objectContaining({ user_id: otherUserId, viewer_watching_opponent: 1 }),
    )
    aliceInbox.messages.length = 0

    bob.close(1000, 'bye')
    await settle()
    await settle()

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
    alice.send(camera(CameraMessageKind.CreatePairing))
    await settle()
    expect((await cameraTables(stub)).cameras.length).toBeGreaterThan(0)

    const abandoned = await stub.applyCommand(creatorUserId, {
      name: MatchCommandName.AbandonMatch,
    })
    expect(abandoned.state?.status).toBe(MatchStatus.Completed)
    await settle()

    const tables = await cameraTables(stub)
    expect(tables.cameras).toHaveLength(0)
    expect(tables.pairings).toHaveLength(0)
    expect(ofKind(bobInbox, CameraMessageKind.CameraEnded).length).toBeGreaterThan(0)
  })
})

describe('turn credentials', () => {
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

  it('mints ice servers for participants', async () => {
    const { matchId } = await startActiveMatch()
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
  })
})

describe('camera pairing', () => {
  it('token is single use and binds a camera socket to the owner', async () => {
    const { matchId, stub } = await startActiveMatch()
    const alice = await openMatchSocket(stub, creatorUserId)
    const aliceInbox = collect(alice)

    alice.send(camera(CameraMessageKind.CreatePairing))
    await settle()
    const token = String(ofKind(aliceInbox, CameraMessageKind.PairingCreated)[0]?.token)
    expect(token.length).toBeGreaterThan(20)

    const redeem = (): Promise<Response> =>
      exports.default.fetch(
        `https://match.example/v1/matches/${matchId}/camera-ws?token=${token}`,
        {
          headers: { Upgrade: 'websocket' },
        },
      )

    const first = await redeem()
    expect(first.status).toBe(101)
    first.webSocket?.accept()
    await settle()
    expect(ofKind(aliceInbox, CameraMessageKind.CameraLinked)).toHaveLength(1)

    const second = await redeem()
    expect(second.status).toBe(403)
  })

  it('camera socket does not change connected and ignores spoofed headers', async () => {
    const { matchId, stub } = await startActiveMatch()
    const alice = await openMatchSocket(stub, creatorUserId)
    const aliceInbox = collect(alice)
    alice.send(camera(CameraMessageKind.CreatePairing))
    await settle()
    const token = String(ofKind(aliceInbox, CameraMessageKind.PairingCreated)[0]?.token)

    const response = await exports.default.fetch(
      `https://match.example/v1/matches/${matchId}/camera-ws?token=${token}`,
      { headers: { Upgrade: 'websocket', 'x-match-user-id': otherUserId } },
    )
    const cameraSocket = response.webSocket
    cameraSocket?.accept()
    await settle()
    cameraSocket?.close(1000, 'bye')
    alice.close(1000, 'bye')
    await settle()

    const state = await stub.applyCommand(creatorUserId, { name: MatchCommandName.GetState })
    expect(state.state?.players.find((p) => p.userId === creatorUserId)?.connected).toBe(false)
    expect(MATCH_CAMERA_TOKEN_HEADER).toBe('x-match-camera-token')
  })

  it('rejects an unknown token', async () => {
    const { matchId } = await startActiveMatch()
    const response = await exports.default.fetch(
      `https://match.example/v1/matches/${matchId}/camera-ws?token=nope`,
      { headers: { Upgrade: 'websocket' } },
    )
    expect(response.status).toBe(403)
  })
})
