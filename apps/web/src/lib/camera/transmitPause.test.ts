import { describe, expect, it } from 'vitest'
import {
  resolveShouldSendOutboundVideoWithPause,
  resolveTransmitPauseTransition,
} from './transmitPause'

const baseGate = {
  hasConfirmedCamera: true,
  opponentWatching: true,
  isLocalTurn: true,
  hasCroppedTrack: true,
}

describe('resolveShouldSendOutboundVideoWithPause', () => {
  it('sends when eligible and not paused', () => {
    expect(resolveShouldSendOutboundVideoWithPause({ ...baseGate, transmitPaused: false })).toBe(
      true,
    )
  })

  it('does not send while paused', () => {
    expect(resolveShouldSendOutboundVideoWithPause({ ...baseGate, transmitPaused: true })).toBe(
      false,
    )
  })
})

describe('resolveTransmitPauseTransition', () => {
  it('starts a segment when send becomes eligible', () => {
    expect(
      resolveTransmitPauseTransition({
        baseShouldSend: true,
        transmitPaused: false,
        segmentStartedAt: null,
        now: 1_000,
        pauseAfterMs: 120_000,
      }),
    ).toEqual({
      transmitPaused: false,
      segmentStartedAt: 1_000,
      timeoutMs: 120_000,
    })
  })

  it('pauses after the continuous window', () => {
    expect(
      resolveTransmitPauseTransition({
        baseShouldSend: true,
        transmitPaused: false,
        segmentStartedAt: 1_000,
        now: 121_000,
        pauseAfterMs: 120_000,
      }),
    ).toEqual({
      transmitPaused: true,
      segmentStartedAt: null,
      timeoutMs: null,
    })
  })

  it('clears the segment when send is no longer eligible', () => {
    expect(
      resolveTransmitPauseTransition({
        baseShouldSend: false,
        transmitPaused: false,
        segmentStartedAt: 1_000,
        now: 50_000,
        pauseAfterMs: 120_000,
      }),
    ).toEqual({
      transmitPaused: false,
      segmentStartedAt: null,
      timeoutMs: null,
    })
  })

  it('stays paused until awaken/turn reset', () => {
    expect(
      resolveTransmitPauseTransition({
        baseShouldSend: true,
        transmitPaused: true,
        segmentStartedAt: 1_000,
        now: 50_000,
        pauseAfterMs: 120_000,
      }),
    ).toEqual({
      transmitPaused: true,
      segmentStartedAt: null,
      timeoutMs: null,
    })
  })

  it('keeps the segment when eligibility stays true across ticks', () => {
    const first = resolveTransmitPauseTransition({
      baseShouldSend: true,
      transmitPaused: false,
      segmentStartedAt: null,
      now: 1_000,
      pauseAfterMs: 120_000,
    })
    expect(
      resolveTransmitPauseTransition({
        baseShouldSend: true,
        transmitPaused: false,
        segmentStartedAt: first.segmentStartedAt,
        now: 30_000,
        pauseAfterMs: 120_000,
      }),
    ).toEqual({
      transmitPaused: false,
      segmentStartedAt: 1_000,
      timeoutMs: 91_000,
    })
  })
})
