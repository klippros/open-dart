import { MatchServerApiError } from '../matchServer/api'
import { CameraEndReason } from './cameraProtocol'

export enum CameraWatchErrorKind {
  ConnectionInterrupted = 'connection_interrupted',
  ConnectionFailed = 'connection_failed',
  RelayFailed = 'relay_failed',
  TimedOut = 'timed_out',
  RateLimited = 'rate_limited',
  ConnectionSetupFailed = 'connection_setup_failed',
  MatchSocketLost = 'match_socket_lost',
  OpponentStreamLimit = 'opponent_stream_limit',
  OpponentStopped = 'opponent_stopped',
  OpponentDisconnected = 'opponent_disconnected',
  MatchEnded = 'match_ended',
  MatchNotActive = 'match_not_active',
  PlayModeChanged = 'play_mode_changed',
}

export const cameraWatchErrorMessage = (kind: CameraWatchErrorKind): string => {
  switch (kind) {
    case CameraWatchErrorKind.ConnectionInterrupted:
      return 'The live camera connection dropped. This often happens after the connection timer expires. Refresh to reconnect.'
    case CameraWatchErrorKind.ConnectionFailed:
      return 'The live camera connection failed. Refresh to try connecting again.'
    case CameraWatchErrorKind.RelayFailed:
      return 'The camera could not connect through the secure relay. Refresh to try again.'
    case CameraWatchErrorKind.TimedOut:
      return "The opponent's camera did not respond in time. Refresh to try again."
    case CameraWatchErrorKind.RateLimited:
      return 'Too many camera connection attempts. Wait a few minutes, then refresh.'
    case CameraWatchErrorKind.ConnectionSetupFailed:
      return 'Could not start a secure camera connection. Refresh to try again.'
    case CameraWatchErrorKind.MatchSocketLost:
      return 'The match connection dropped, so the camera feed stopped. Refresh after the match reconnects.'
    case CameraWatchErrorKind.OpponentStreamLimit:
      return "The opponent's camera stopped because its stream time limit ran out. They can start streaming again if they still have time left. Refresh once they do."
    case CameraWatchErrorKind.OpponentStopped:
      return 'The opponent stopped their camera. Refresh if they start streaming again.'
    case CameraWatchErrorKind.OpponentDisconnected:
      return "The opponent's camera disconnected. Refresh if they start streaming again."
    case CameraWatchErrorKind.MatchEnded:
      return 'The match ended, so the camera feed stopped.'
    case CameraWatchErrorKind.MatchNotActive:
      return 'The camera stopped because the match is no longer active.'
    case CameraWatchErrorKind.PlayModeChanged:
      return 'The camera stopped because the match switched to async play.'
    default: {
      const exhaustive: never = kind
      return exhaustive
    }
  }
}

export const cameraWatchErrorCanRefresh = (kind: CameraWatchErrorKind): boolean =>
  kind !== CameraWatchErrorKind.MatchEnded &&
  kind !== CameraWatchErrorKind.MatchNotActive &&
  kind !== CameraWatchErrorKind.PlayModeChanged

export const cameraWatchErrorFromEndReason = (reason: CameraEndReason): CameraWatchErrorKind => {
  switch (reason) {
    case CameraEndReason.StreamLimit:
      return CameraWatchErrorKind.OpponentStreamLimit
    case CameraEndReason.CameraCleared:
      return CameraWatchErrorKind.OpponentStopped
    case CameraEndReason.CameraDisconnected:
      return CameraWatchErrorKind.OpponentDisconnected
    case CameraEndReason.MatchEnded:
      return CameraWatchErrorKind.MatchEnded
    case CameraEndReason.MatchNotActive:
      return CameraWatchErrorKind.MatchNotActive
    case CameraEndReason.PlayModeChanged:
      return CameraWatchErrorKind.PlayModeChanged
    default: {
      const exhaustive: never = reason
      return exhaustive
    }
  }
}

export const cameraWatchErrorFromStartFailure = (error: unknown): CameraWatchErrorKind => {
  if (
    error instanceof MatchServerApiError &&
    (error.status === 429 || error.code === 'rate_limited')
  ) {
    return CameraWatchErrorKind.RateLimited
  }

  return CameraWatchErrorKind.ConnectionSetupFailed
}

export const cameraPublisherStreamLimitMessage =
  'Your camera stopped because the stream time limit ran out. Start streaming again if this match still has camera time left.'

export const cameraPermissionDeniedMessage =
  'Camera permission was denied. Allow camera access in the browser, then try again.'

export const cameraUnavailableMessage =
  'That camera is unavailable. Choose another camera and start streaming again.'

export const cameraTrackUnavailableMessage =
  'The camera stopped sending video. Start streaming again to reconnect it.'
