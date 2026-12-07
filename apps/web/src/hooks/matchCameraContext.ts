import { createContext, useContext } from 'react'
import type { RefObject } from 'react'
import type { CameraStreamStatus } from '../lib/camera/cameraPrivacyNotice'
import type { IncomingCameraMessage, OutgoingCameraMessage } from '../lib/camera/cameraProtocol'
import type { CameraDeviceOption } from '../lib/camera/selectExactDevice'

export enum MatchCameraSourceKind {
  Local = 'local',
  Linked = 'linked',
}

export interface MatchCameraConfirmedSource {
  kind: MatchCameraSourceKind
  /** Local deviceId, or a remote camera publisher id. */
  id: string
  label: string
}

export interface MatchCameraContextValue {
  /** True only for active synchronous online matches. */
  available: boolean
  menuOpen: boolean
  setMenuOpen: (open: boolean) => void
  localDevices: CameraDeviceOption[]
  linkedCameras: MatchCameraConfirmedSource[]
  pendingDeviceId: string | null
  setPendingDeviceId: (deviceId: string | null) => void
  confirmedSource: MatchCameraConfirmedSource | null
  confirmPendingLocal: () => Promise<void>
  /** Promote menu drafts (device/zoom) to the live outbound stream. */
  applyCameraDraft: () => Promise<void>
  clearConfirmed: () => void
  /** True when menu device/zoom drafts differ from the live confirmed settings. */
  draftDirty: boolean
  /** Draft zoom edited in the menu (not sent until Apply / Start). */
  zoom: number
  setZoom: (zoom: number) => void
  streamStatus: CameraStreamStatus
  /** True while frames are actually leaving this match toward the opponent. */
  isTransmitting: boolean
  canvasRef: RefObject<HTMLCanvasElement | null>
  previewStream: MediaStream | null
  /** Remote preview from a linked camera via the same-player direct path. */
  linkedPreviewStream: MediaStream | null
  croppedTrack: MediaStreamTrack | null
  previewError: string | null
  /** Live ICE/signaling progress while opponentRemoteStream is still null. */
  peerConnectionStatus: string | null
  privacyNoticeAccepted: boolean
  setPrivacyNoticeAccepted: (accepted: boolean) => void
  /** Pass `requestPermission: true` only when the camera menu is open. */
  refreshDevices: (options?: { requestPermission?: boolean }) => Promise<void>
  /** Opponent has a confirmed camera available to watch. */
  opponentCameraAvailable: boolean
  /** Local player chose to watch the opponent camera. */
  watchingOpponent: boolean
  setWatchingOpponent: (watching: boolean) => void
  opponentRemoteStream: MediaStream | null
  /** Start pairing another camera (phase 3). */
  addLinkedCameraAvailable: boolean
  startLinkedCameraPairing: () => Promise<{ url: string; token: string } | null>
  pairingUrl: string | null
  revokeLinkedCamera: (cameraId: string) => void
  /** Called by the online match board to bind match camera session state. */
  bindMatchSession: (session: MatchCameraSessionBinding | null) => void
}

export interface MatchCameraSessionBinding {
  matchId: string
  currentUserId: string
  /** True when it is this player's turn to throw. */
  isLocalTurn: boolean
  /** Opponent user id when present. */
  opponentUserId: string | null
  /** Send a camera signaling payload over the match WebSocket. */
  sendCameraMessage: (message: OutgoingCameraMessage) => void
  /** Increments when the match socket queues camera signaling. */
  cameraSignalEpoch: number
  /** Drain queued camera signaling messages (offer/answer/ICE/presence). */
  takeCameraSignals: () => IncomingCameraMessage[]
  matchActive: boolean
  playModeSynchronous: boolean
}

export const MatchCameraContext = createContext<MatchCameraContextValue | null>(null)

export const useMatchCamera = (): MatchCameraContextValue => {
  const value = useContext(MatchCameraContext)

  if (value === null) {
    throw new Error('useMatchCamera must be used within MatchCameraProvider')
  }

  return value
}
