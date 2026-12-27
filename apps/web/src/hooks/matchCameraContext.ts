import { createContext, useContext } from 'react'
import type { RefObject } from 'react'
import type { CameraWatchErrorKind } from '../lib/camera/cameraErrorCopy'
import type { CameraStreamStatus } from '../lib/camera/cameraPrivacyNotice'
import type { IncomingCameraMessage, OutgoingCameraMessage } from '../lib/camera/cameraProtocol'
import type { CameraCrop, CropSquareSource } from '../lib/camera/cropSquare'
import type { CameraDeviceOption } from '../lib/camera/selectExactDevice'

export enum MatchCameraSourceKind {
  Local = 'local',
}

export interface MatchCameraConfirmedSource {
  kind: MatchCameraSourceKind
  /** Local deviceId. */
  id: string
  label: string
}

export interface MatchCameraContextValue {
  /** True only for active synchronous online matches. */
  available: boolean
  menuOpen: boolean
  setMenuOpen: (open: boolean) => void
  localDevices: CameraDeviceOption[]
  pendingDeviceId: string | null
  setPendingDeviceId: (deviceId: string | null) => void
  confirmedSource: MatchCameraConfirmedSource | null
  confirmPendingLocal: () => Promise<boolean>
  /** Promote menu drafts (device/crop) to the live outbound stream. */
  applyCameraDraft: () => Promise<void>
  clearConfirmed: () => void
  /** True after continuous outbound hits the inactivity pause; Awaken or next turn resumes. */
  transmitPaused: boolean
  awakenTransmit: () => void
  /** Opponent paused their outbound feed for this visit (viewer indication only). */
  opponentTransmitPaused: boolean
  /** Live cropped preview of the local outbound feed (also used while transmit-paused). */
  livePreviewStream: MediaStream | null
  /** True when menu device/crop drafts differ from the live confirmed settings. */
  draftDirty: boolean
  /** Draft zoom edited in the menu (not sent until Apply / Start). */
  zoom: number
  setZoom: (zoom: number) => void
  /** Draft crop edited in the menu (not sent until Apply / Start). */
  crop: CameraCrop
  setCrop: (crop: CameraCrop) => void
  /** Raw camera frame size for the current menu preview source. */
  previewSourceSize: CropSquareSource | null
  streamStatus: CameraStreamStatus
  /** True while frames are actually leaving this match toward the opponent. */
  isTransmitting: boolean
  canvasRef: RefObject<HTMLCanvasElement | null>
  previewStream: MediaStream | null
  croppedTrack: MediaStreamTrack | null
  previewError: string | null
  /** Why the opponent camera watch stopped, if it failed while watching. */
  watchError: CameraWatchErrorKind | null
  /** Retry the opponent camera connection after a watch error. */
  refreshOpponentCameraConnection: () => void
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
  /** False while the match WebSocket is connecting or reconnecting. */
  matchSocketConnected: boolean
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
