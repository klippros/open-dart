import { describe, expect, it } from 'vitest'
import {
  CameraMessageKind,
  CameraSocketRole,
  parseIncomingCameraMessage,
  toCameraClientPayload,
} from './cameraProtocol'

describe('cameraProtocol watcherUserId', () => {
  it('serializes watcherUserId on offer/answer/ice payloads', () => {
    expect(
      toCameraClientPayload({
        kind: CameraMessageKind.WebrtcOffer,
        targetUserId: 'target',
        watcherUserId: 'watcher',
        sdp: 'v=0',
      }),
    ).toMatchObject({
      type: 'camera',
      kind: CameraMessageKind.WebrtcOffer,
      watcherUserId: 'watcher',
      sdp: 'v=0',
    })

    expect(
      toCameraClientPayload({
        kind: CameraMessageKind.WebrtcIce,
        targetUserId: 'target',
        watcherUserId: 'watcher',
        candidate: { candidate: 'cand' },
      }),
    ).toMatchObject({
      watcherUserId: 'watcher',
      candidate: { candidate: 'cand' },
    })
  })

  it('parses watcherUserId on offer/answer/ice', () => {
    expect(
      parseIncomingCameraMessage({
        type: 'camera',
        kind: 'webrtc_offer',
        fromUserId: 'from',
        fromRole: 'player',
        watcherUserId: 'watcher',
        sdp: 'v=0',
      }),
    ).toEqual({
      kind: CameraMessageKind.WebrtcOffer,
      fromUserId: 'from',
      fromRole: CameraSocketRole.Player,
      watcherUserId: 'watcher',
      sdp: 'v=0',
    })

    expect(
      parseIncomingCameraMessage({
        type: 'camera',
        kind: 'webrtc_ice',
        fromUserId: 'from',
        fromRole: 'player',
        watcherUserId: 'watcher',
        candidate: { candidate: 'cand', sdpMid: '0', sdpMLineIndex: 0 },
      }),
    ).toMatchObject({
      kind: CameraMessageKind.WebrtcIce,
      watcherUserId: 'watcher',
      candidate: { candidate: 'cand', sdpMid: '0', sdpMLineIndex: 0 },
    })
  })

  it('rejects webrtc signaling without watcherUserId', () => {
    expect(
      parseIncomingCameraMessage({
        type: 'camera',
        kind: 'webrtc_answer',
        fromUserId: 'from',
        fromRole: 'player',
        sdp: 'v=0',
      }),
    ).toBeNull()

    expect(
      parseIncomingCameraMessage({
        type: 'camera',
        kind: 'webrtc_ice',
        fromUserId: 'from',
        fromRole: 'player',
        candidate: 'cand',
      }),
    ).toBeNull()
  })

  it('rejects oversized sdp and ice candidate strings', () => {
    expect(
      parseIncomingCameraMessage({
        type: 'camera',
        kind: 'webrtc_offer',
        fromUserId: 'from',
        fromRole: 'player',
        watcherUserId: 'watcher',
        sdp: 'x'.repeat(20_000),
      }),
    ).toBeNull()

    expect(
      parseIncomingCameraMessage({
        type: 'camera',
        kind: 'webrtc_ice',
        fromUserId: 'from',
        fromRole: 'player',
        watcherUserId: 'watcher',
        candidate: 'y'.repeat(5_000),
      }),
    ).toBeNull()
  })
})
