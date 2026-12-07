import { describe, expect, it, vi } from 'vitest'
import {
  PeerPathKind,
  applySenderBitrateCap,
  collectRemoteVideoStream,
  findOutboundVideoSender,
  shouldRelaxOpponentIce,
  shouldSignalIceCandidateForPolicy,
} from './webrtcPeers'

describe('shouldSignalIceCandidateForPolicy', () => {
  it('always signals the end-of-candidates null on the opponent path', () => {
    expect(shouldSignalIceCandidateForPolicy(PeerPathKind.OpponentRelay, null, true)).toBe(true)
  })

  it('only signals relay candidates on the opponent path when relay-only', () => {
    expect(
      shouldSignalIceCandidateForPolicy(
        PeerPathKind.OpponentRelay,
        { type: 'relay' } as RTCIceCandidate,
        true,
      ),
    ).toBe(true)
    expect(
      shouldSignalIceCandidateForPolicy(
        PeerPathKind.OpponentRelay,
        { type: 'host' } as RTCIceCandidate,
        true,
      ),
    ).toBe(false)
    expect(
      shouldSignalIceCandidateForPolicy(
        PeerPathKind.OpponentRelay,
        { type: 'srflx' } as RTCIceCandidate,
        true,
      ),
    ).toBe(false)
  })

  it('signals host candidates on the opponent path when relay-only is off', () => {
    expect(
      shouldSignalIceCandidateForPolicy(
        PeerPathKind.OpponentRelay,
        { type: 'host' } as RTCIceCandidate,
        false,
      ),
    ).toBe(true)
  })

  it('signals every candidate on the same-player path', () => {
    expect(
      shouldSignalIceCandidateForPolicy(
        PeerPathKind.SamePlayerDirect,
        { type: 'host' } as RTCIceCandidate,
        true,
      ),
    ).toBe(true)
  })
})

describe('shouldRelaxOpponentIce', () => {
  it('stays relay-only in DEV when TURN urls are present', () => {
    expect(
      shouldRelaxOpponentIce(
        [{ urls: 'turn:turn.cloudflare.com:3478', username: 'u', credential: 'c' }],
        { isDev: true },
      ),
    ).toBe(false)
  })

  it('relaxes only in DEV when TURN urls are missing', () => {
    expect(
      shouldRelaxOpponentIce([{ urls: 'stun:stun.cloudflare.com:3478' }], { isDev: true }),
    ).toBe(true)
    expect(
      shouldRelaxOpponentIce([{ urls: 'stun:stun.cloudflare.com:3478' }], { isDev: false }),
    ).toBe(false)
  })
})

describe('applySenderBitrateCap', () => {
  it('skips setParameters when encodings are empty (pre-answer)', async () => {
    const setParameters = vi.fn()
    const sender = {
      getParameters: () => ({
        encodings: [],
        transactionId: 't',
        codecs: [],
        headerExtensions: [],
        rtcp: {},
      }),
      setParameters,
    } as unknown as RTCRtpSender

    await expect(applySenderBitrateCap(sender)).resolves.toBeUndefined()
    expect(setParameters).not.toHaveBeenCalled()
  })

  it('swallows setParameters rejection so offer/answer is not aborted', async () => {
    const sender = {
      getParameters: () => ({
        encodings: [{ maxBitrate: 1_000_000 }],
        transactionId: 't',
        codecs: [],
        headerExtensions: [],
        rtcp: {},
      }),
      setParameters: vi.fn(() => Promise.reject(new Error('parameters are not valid'))),
    } as unknown as RTCRtpSender

    await expect(applySenderBitrateCap(sender)).resolves.toBeUndefined()
  })
})

describe('collectRemoteVideoStream', () => {
  it('builds a stream from video receivers', () => {
    const track = { kind: 'video', id: 'v1' } as MediaStreamTrack
    const connection = {
      getReceivers: () => [{ track }, { track: { kind: 'audio' } }, { track: null }],
    } as unknown as RTCPeerConnection

    vi.stubGlobal(
      'MediaStream',
      class {
        constructor(private readonly tracks: MediaStreamTrack[]) {}
        getVideoTracks(): MediaStreamTrack[] {
          return this.tracks.filter((entry) => entry.kind === 'video')
        }
      },
    )

    expect(collectRemoteVideoStream(connection)?.getVideoTracks()).toEqual([track])
    vi.unstubAllGlobals()
  })

  it('returns null when no video receivers exist', () => {
    const connection = {
      getReceivers: () => [{ track: null }],
    } as unknown as RTCPeerConnection

    expect(collectRemoteVideoStream(connection)).toBeNull()
  })
})

describe('findOutboundVideoSender', () => {
  it('finds a null-track sender from a sendonly transceiver', () => {
    const sender = { track: null } as RTCRtpSender
    const connection = {
      getSenders: () => [sender],
      getTransceivers: () => [
        {
          sender,
          receiver: { track: null },
          direction: 'sendonly',
        },
      ],
    } as unknown as RTCPeerConnection

    expect(findOutboundVideoSender(connection)).toBe(sender)
  })

  it('prefers a sender that already has a video track', () => {
    const videoSender = { track: { kind: 'video' } } as RTCRtpSender
    const emptySender = { track: null } as RTCRtpSender
    const getTransceivers = vi.fn()
    const connection = {
      getSenders: () => [emptySender, videoSender],
      getTransceivers,
    } as unknown as RTCPeerConnection

    expect(findOutboundVideoSender(connection)).toBe(videoSender)
    expect(getTransceivers).not.toHaveBeenCalled()
  })
})
