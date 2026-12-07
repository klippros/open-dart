export enum CameraMessageKind {
  AnnounceConfirmed = 'announce_confirmed',
  ClearConfirmed = 'clear_confirmed',
  WatchStart = 'watch_start',
  WatchStop = 'watch_stop',
  TransmitPaused = 'transmit_paused',
  WebrtcOffer = 'webrtc_offer',
  WebrtcAnswer = 'webrtc_answer',
  WebrtcIce = 'webrtc_ice',
  CameraEnded = 'camera_ended',
  Presence = 'presence',
  TurnCredentials = 'turn_credentials',
}

export enum CameraSocketRole {
  Player = 'player',
  Camera = 'camera',
}

export enum CameraEndReason {
  MatchEnded = 'match_ended',
  MatchNotActive = 'match_not_active',
  PlayModeChanged = 'play_mode_changed',
  CameraCleared = 'camera_cleared',
  CameraDisconnected = 'camera_disconnected',
  StreamLimit = 'stream_limit',
}

/** Reject oversized SDP before it hits the main thread / WebRTC. */
export const MAX_SDP_CHARS = 16 * 1024

/** Reject oversized ICE candidate strings. */
export const MAX_ICE_CANDIDATE_CHARS = 2 * 1024

export interface CameraPresenceEntry {
  userId: string
  cameraId: string
  viewerWatching: boolean
}

export type OutgoingCameraMessage =
  | { kind: CameraMessageKind.AnnounceConfirmed; cameraId: string }
  | { kind: CameraMessageKind.ClearConfirmed }
  | { kind: CameraMessageKind.WatchStart }
  | { kind: CameraMessageKind.WatchStop }
  | { kind: CameraMessageKind.TransmitPaused; paused: boolean }
  | {
      kind: CameraMessageKind.WebrtcOffer | CameraMessageKind.WebrtcAnswer
      targetUserId: string
      targetRole?: CameraSocketRole
      /** User who clicked Watch / created the offer for this peer leg. */
      watcherUserId: string
      sdp: string
    }
  | {
      kind: CameraMessageKind.WebrtcIce
      targetUserId: string
      targetRole?: CameraSocketRole
      /** User who clicked Watch / created the offer for this peer leg. */
      watcherUserId: string
      candidate: RTCIceCandidateInit
    }

export type IncomingCameraMessage =
  | {
      kind: CameraMessageKind.Presence
      cameras: CameraPresenceEntry[]
    }
  | { kind: CameraMessageKind.WatchStart | CameraMessageKind.WatchStop; fromUserId: string }
  | {
      kind: CameraMessageKind.TransmitPaused
      fromUserId: string
      paused: boolean
    }
  | {
      kind: CameraMessageKind.WebrtcOffer | CameraMessageKind.WebrtcAnswer
      fromUserId: string
      fromRole: CameraSocketRole
      watcherUserId: string
      sdp: string
    }
  | {
      kind: CameraMessageKind.WebrtcIce
      fromUserId: string
      fromRole: CameraSocketRole
      watcherUserId: string
      candidate: RTCIceCandidateInit | string
    }
  | {
      kind: CameraMessageKind.CameraEnded
      reason: CameraEndReason
      userId?: string
    }
  | { kind: CameraMessageKind.TurnCredentials; iceServers: RTCIceServer[] }

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isCameraSocketRole = (value: unknown): value is CameraSocketRole =>
  value === 'player' || value === 'camera'

const isCameraEndReason = (value: unknown): value is CameraEndReason =>
  value === 'match_ended' ||
  value === 'match_not_active' ||
  value === 'play_mode_changed' ||
  value === 'camera_cleared' ||
  value === 'camera_disconnected' ||
  value === 'stream_limit'

const isIceServer = (value: unknown): value is RTCIceServer => {
  if (!isRecord(value)) {
    return false
  }
  return typeof value.urls === 'string' || Array.isArray(value.urls)
}

const readIceServers = (value: unknown): RTCIceServer[] | undefined => {
  if (!Array.isArray(value)) {
    return undefined
  }
  const servers = value.filter(isIceServer)
  return servers.length > 0 ? servers : undefined
}

export const toCameraClientPayload = (message: OutgoingCameraMessage): Record<string, unknown> => ({
  type: 'camera',
  ...message,
})

export const parseIncomingCameraMessage = (raw: unknown): IncomingCameraMessage | null => {
  if (!isRecord(raw) || raw.type !== 'camera' || typeof raw.kind !== 'string') {
    return null
  }

  switch (raw.kind) {
    case 'presence': {
      if (!Array.isArray(raw.cameras)) {
        return null
      }
      const cameras: CameraPresenceEntry[] = []
      for (const entry of raw.cameras) {
        if (
          !isRecord(entry) ||
          typeof entry.userId !== 'string' ||
          typeof entry.cameraId !== 'string'
        ) {
          continue
        }
        cameras.push({
          userId: entry.userId,
          cameraId: entry.cameraId,
          viewerWatching: entry.viewerWatching === true,
        })
      }
      return { kind: CameraMessageKind.Presence, cameras }
    }
    case 'watch_start':
    case 'watch_stop':
      if (typeof raw.fromUserId !== 'string') {
        return null
      }
      return {
        kind:
          raw.kind === 'watch_start' ? CameraMessageKind.WatchStart : CameraMessageKind.WatchStop,
        fromUserId: raw.fromUserId,
      }
    case 'transmit_paused':
      if (typeof raw.fromUserId !== 'string' || typeof raw.paused !== 'boolean') {
        return null
      }
      return {
        kind: CameraMessageKind.TransmitPaused,
        fromUserId: raw.fromUserId,
        paused: raw.paused,
      }
    case 'webrtc_offer':
    case 'webrtc_answer':
      if (
        typeof raw.fromUserId !== 'string' ||
        typeof raw.sdp !== 'string' ||
        typeof raw.watcherUserId !== 'string'
      ) {
        return null
      }
      if (raw.sdp.length === 0 || raw.sdp.length > MAX_SDP_CHARS) {
        return null
      }
      if (!isCameraSocketRole(raw.fromRole)) {
        return null
      }
      return {
        kind:
          raw.kind === 'webrtc_offer'
            ? CameraMessageKind.WebrtcOffer
            : CameraMessageKind.WebrtcAnswer,
        fromUserId: raw.fromUserId,
        fromRole: raw.fromRole,
        watcherUserId: raw.watcherUserId,
        sdp: raw.sdp,
      }
    case 'webrtc_ice': {
      if (
        typeof raw.fromUserId !== 'string' ||
        typeof raw.watcherUserId !== 'string' ||
        !isCameraSocketRole(raw.fromRole)
      ) {
        return null
      }
      if (typeof raw.candidate === 'string') {
        if (raw.candidate.length > MAX_ICE_CANDIDATE_CHARS) {
          return null
        }
        return {
          kind: CameraMessageKind.WebrtcIce,
          fromUserId: raw.fromUserId,
          fromRole: raw.fromRole,
          watcherUserId: raw.watcherUserId,
          candidate: raw.candidate,
        }
      }
      if (!isRecord(raw.candidate)) {
        return null
      }
      const candidateLine =
        typeof raw.candidate.candidate === 'string' ? raw.candidate.candidate : undefined
      if (candidateLine !== undefined && candidateLine.length > MAX_ICE_CANDIDATE_CHARS) {
        return null
      }
      return {
        kind: CameraMessageKind.WebrtcIce,
        fromUserId: raw.fromUserId,
        fromRole: raw.fromRole,
        watcherUserId: raw.watcherUserId,
        candidate: {
          candidate: candidateLine,
          sdpMid: typeof raw.candidate.sdpMid === 'string' ? raw.candidate.sdpMid : undefined,
          sdpMLineIndex:
            typeof raw.candidate.sdpMLineIndex === 'number'
              ? raw.candidate.sdpMLineIndex
              : undefined,
          usernameFragment:
            typeof raw.candidate.usernameFragment === 'string'
              ? raw.candidate.usernameFragment
              : undefined,
        },
      }
    }
    case 'camera_ended':
      if (!isCameraEndReason(raw.reason)) {
        return null
      }
      return {
        kind: CameraMessageKind.CameraEnded,
        reason: raw.reason,
        userId: typeof raw.userId === 'string' ? raw.userId : undefined,
      }
    case 'turn_credentials': {
      const iceServers = readIceServers(raw.iceServers)
      if (iceServers === undefined) {
        return null
      }
      return {
        kind: CameraMessageKind.TurnCredentials,
        iceServers,
      }
    }
    default:
      return null
  }
}
