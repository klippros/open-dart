import { describe, expect, it } from 'vitest'
import { MatchServerApiError } from '../matchServer/api'
import {
  CameraWatchErrorKind,
  cameraWatchErrorCanRefresh,
  cameraWatchErrorFromEndReason,
  cameraWatchErrorFromStartFailure,
  cameraWatchErrorMessage,
} from './cameraErrorCopy'
import { CameraEndReason } from './cameraProtocol'

describe('cameraWatchErrorMessage', () => {
  it('explains a dropped connection and that refresh can restore it', () => {
    expect(cameraWatchErrorMessage(CameraWatchErrorKind.ConnectionInterrupted)).toContain(
      'connection timer expires',
    )
    expect(cameraWatchErrorMessage(CameraWatchErrorKind.ConnectionInterrupted)).toContain('Refresh')
  })

  it('explains a stream time limit and that the opponent can start again', () => {
    expect(cameraWatchErrorMessage(CameraWatchErrorKind.OpponentStreamLimit)).toContain(
      'stream time limit ran out',
    )
    expect(cameraWatchErrorMessage(CameraWatchErrorKind.OpponentStreamLimit)).toContain(
      'start streaming again',
    )
  })
})

describe('cameraWatchErrorCanRefresh', () => {
  it('offers refresh for recoverable watch failures', () => {
    expect(cameraWatchErrorCanRefresh(CameraWatchErrorKind.ConnectionInterrupted)).toBe(true)
    expect(cameraWatchErrorCanRefresh(CameraWatchErrorKind.OpponentStreamLimit)).toBe(true)
    expect(cameraWatchErrorCanRefresh(CameraWatchErrorKind.RateLimited)).toBe(true)
  })

  it('hides refresh after the match can no longer carry camera video', () => {
    expect(cameraWatchErrorCanRefresh(CameraWatchErrorKind.MatchEnded)).toBe(false)
    expect(cameraWatchErrorCanRefresh(CameraWatchErrorKind.MatchNotActive)).toBe(false)
    expect(cameraWatchErrorCanRefresh(CameraWatchErrorKind.PlayModeChanged)).toBe(false)
  })
})

describe('cameraWatchErrorFromEndReason', () => {
  it('maps opponent camera end reasons to watch errors', () => {
    expect(cameraWatchErrorFromEndReason(CameraEndReason.StreamLimit)).toBe(
      CameraWatchErrorKind.OpponentStreamLimit,
    )
    expect(cameraWatchErrorFromEndReason(CameraEndReason.CameraCleared)).toBe(
      CameraWatchErrorKind.OpponentStopped,
    )
    expect(cameraWatchErrorFromEndReason(CameraEndReason.CameraDisconnected)).toBe(
      CameraWatchErrorKind.OpponentDisconnected,
    )
  })
})

describe('cameraWatchErrorFromStartFailure', () => {
  it('maps TURN rate limits separately from other setup failures', () => {
    expect(
      cameraWatchErrorFromStartFailure(
        new MatchServerApiError('rate_limited', 429, 'rate_limited'),
      ),
    ).toBe(CameraWatchErrorKind.RateLimited)
    expect(cameraWatchErrorFromStartFailure(new Error('network down'))).toBe(
      CameraWatchErrorKind.ConnectionSetupFailed,
    )
  })
})
