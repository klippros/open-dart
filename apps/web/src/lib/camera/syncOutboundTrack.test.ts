import { beforeEach, describe, expect, it, vi } from 'vitest'

const replaceOutboundVideoTrack = vi.fn(
  async (_pc: RTCPeerConnection, track: MediaStreamTrack | null) => {
    await Promise.resolve()
    return track
  },
)

vi.mock('./webrtcPeers', () => ({
  replaceOutboundVideoTrack,
}))

const { createOutboundTrackSync } = await import('./syncOutboundTrack')

describe('createOutboundTrackSync', () => {
  beforeEach(() => {
    replaceOutboundVideoTrack.mockClear()
  })

  it('serializes attaches and uses the latest gate after awaits', async () => {
    const { sync } = createOutboundTrackSync()
    const connection = {} as RTCPeerConnection
    let watching = true
    const track = { id: 't1' } as MediaStreamTrack

    const first = sync(
      connection,
      () => ({
        hasConfirmedCamera: true,
        opponentWatching: watching,
        isLocalTurn: true,
        hasCroppedTrack: true,
        transmitPaused: false,
        track,
      }),
      () => true,
    )

    watching = false
    const second = sync(
      connection,
      () => ({
        hasConfirmedCamera: true,
        opponentWatching: watching,
        isLocalTurn: true,
        hasCroppedTrack: true,
        transmitPaused: false,
        track,
      }),
      () => true,
    )

    await Promise.all([first, second])

    expect(replaceOutboundVideoTrack).toHaveBeenCalled()
    const lastCall = replaceOutboundVideoTrack.mock.calls.at(-1)
    expect(lastCall?.[1]).toBeNull()
  })

  it('skips work when the peer connection is no longer current', async () => {
    const { sync } = createOutboundTrackSync()
    const connection = {} as RTCPeerConnection

    await sync(
      connection,
      () => ({
        hasConfirmedCamera: true,
        opponentWatching: true,
        isLocalTurn: true,
        hasCroppedTrack: true,
        transmitPaused: false,
        track: { id: 't' } as MediaStreamTrack,
      }),
      () => false,
    )

    expect(replaceOutboundVideoTrack).not.toHaveBeenCalled()
  })
})
