import { isRecord } from '../json'
import { CAMERA_PAIRING_TTL_MS } from './constants'

export enum SocketRole {
  Player = 'player',
  Camera = 'camera',
}

export enum CameraMessageKind {
  AnnounceConfirmed = 'announce_confirmed',
  ClearConfirmed = 'clear_confirmed',
  WatchStart = 'watch_start',
  WatchStop = 'watch_stop',
  WebrtcOffer = 'webrtc_offer',
  WebrtcAnswer = 'webrtc_answer',
  WebrtcIce = 'webrtc_ice',
  CameraEnded = 'camera_ended',
  Presence = 'presence',
  CreatePairing = 'create_pairing',
  PairingCreated = 'pairing_created',
  CameraLinked = 'camera_linked',
  /** Sent to camera sockets when the active thrower changes. */
  TurnUpdate = 'turn_update',
  /** Short-lived TURN iceServers for a linked camera publisher. */
  TurnCredentials = 'turn_credentials',
}

export enum CameraEndReason {
  MatchEnded = 'match_ended',
  MatchNotActive = 'match_not_active',
  PlayModeChanged = 'play_mode_changed',
  CameraCleared = 'camera_cleared',
  CameraDisconnected = 'camera_disconnected',
}

export interface SocketIdentity {
  role: SocketRole
  userId: string
  cameraId: string | null
}

export interface ConfirmedCamera {
  userId: string
  cameraId: string
  /** True when `userId` has agreed to watch their opponent's camera. */
  viewerWatching: boolean
}

export type CameraMessage =
  | { kind: CameraMessageKind.AnnounceConfirmed; cameraId: string }
  | { kind: CameraMessageKind.ClearConfirmed }
  | { kind: CameraMessageKind.WatchStart }
  | { kind: CameraMessageKind.WatchStop }
  | { kind: CameraMessageKind.CreatePairing }
  | {
      kind: CameraMessageKind.WebrtcOffer | CameraMessageKind.WebrtcAnswer
      targetUserId: string
      targetRole: SocketRole | null
      watcherUserId: string
      sdp: string
    }
  | {
      kind: CameraMessageKind.WebrtcIce
      targetUserId: string
      targetRole: SocketRole | null
      watcherUserId: string
      candidate: unknown
    }

const MAX_CAMERA_ID_LENGTH = 128

const isSocketRole = (value: unknown): value is SocketRole =>
  value === SocketRole.Player || value === SocketRole.Camera

export const readSocketIdentity = (socket: WebSocket): SocketIdentity | null => {
  const attachment: unknown = socket.deserializeAttachment()

  if (!isRecord(attachment) || typeof attachment.userId !== 'string') {
    return null
  }

  // Attachments written before camera support have no role: they are players.
  const role = isSocketRole(attachment.role) ? attachment.role : SocketRole.Player
  const cameraId = typeof attachment.cameraId === 'string' ? attachment.cameraId : null

  return { role, userId: attachment.userId, cameraId }
}

export const parseCameraMessage = (raw: Record<string, unknown>): CameraMessage | null => {
  switch (raw.kind) {
    case CameraMessageKind.AnnounceConfirmed:
      if (
        typeof raw.cameraId !== 'string' ||
        raw.cameraId.length === 0 ||
        raw.cameraId.length > MAX_CAMERA_ID_LENGTH
      ) {
        return null
      }
      return { kind: CameraMessageKind.AnnounceConfirmed, cameraId: raw.cameraId }
    case CameraMessageKind.ClearConfirmed:
      return { kind: CameraMessageKind.ClearConfirmed }
    case CameraMessageKind.WatchStart:
      return { kind: CameraMessageKind.WatchStart }
    case CameraMessageKind.WatchStop:
      return { kind: CameraMessageKind.WatchStop }
    case CameraMessageKind.CreatePairing:
      return { kind: CameraMessageKind.CreatePairing }
    case CameraMessageKind.WebrtcOffer:
    case CameraMessageKind.WebrtcAnswer: {
      if (
        typeof raw.targetUserId !== 'string' ||
        typeof raw.sdp !== 'string' ||
        typeof raw.watcherUserId !== 'string'
      ) {
        return null
      }
      return {
        kind: raw.kind,
        targetUserId: raw.targetUserId,
        targetRole: isSocketRole(raw.targetRole) ? raw.targetRole : null,
        watcherUserId: raw.watcherUserId,
        sdp: raw.sdp,
      }
    }
    case CameraMessageKind.WebrtcIce: {
      if (
        typeof raw.targetUserId !== 'string' ||
        typeof raw.watcherUserId !== 'string' ||
        (typeof raw.candidate !== 'string' && !isRecord(raw.candidate))
      ) {
        return null
      }
      return {
        kind: CameraMessageKind.WebrtcIce,
        targetUserId: raw.targetUserId,
        targetRole: isSocketRole(raw.targetRole) ? raw.targetRole : null,
        watcherUserId: raw.watcherUserId,
        candidate: raw.candidate,
      }
    }
    default:
      return null
  }
}

export const serializeCameraMessage = (
  kind: CameraMessageKind,
  payload: Record<string, unknown> = {},
): string => JSON.stringify({ type: 'camera', kind, ...payload })

interface CameraRow {
  user_id: string
  confirmed_camera_id: string | null
  viewer_watching_opponent: number
  [column: string]: string | number | null
}

export const listConfirmedCameras = (sql: SqlStorage): ConfirmedCamera[] =>
  sql
    .exec<CameraRow>(
      `
        SELECT user_id, confirmed_camera_id, viewer_watching_opponent
        FROM match_camera
        WHERE confirmed_camera_id IS NOT NULL
        ORDER BY user_id
      `,
    )
    .toArray()
    .map((row) => ({
      userId: row.user_id,
      cameraId: row.confirmed_camera_id ?? '',
      viewerWatching: row.viewer_watching_opponent === 1,
    }))

export const readConfirmedCameraId = (sql: SqlStorage, userId: string): string | null => {
  const row = sql
    .exec<CameraRow>(
      'SELECT user_id, confirmed_camera_id, viewer_watching_opponent FROM match_camera WHERE user_id = ?',
      userId,
    )
    .toArray()[0]

  return row?.confirmed_camera_id ?? null
}

export const isViewerWatching = (sql: SqlStorage, userId: string): boolean => {
  const row = sql
    .exec<CameraRow>(
      'SELECT user_id, confirmed_camera_id, viewer_watching_opponent FROM match_camera WHERE user_id = ?',
      userId,
    )
    .toArray()[0]

  return row?.viewer_watching_opponent === 1
}

export const setConfirmedCamera = (sql: SqlStorage, userId: string, cameraId: string): void => {
  sql.exec(
    `
      INSERT INTO match_camera (user_id, confirmed_camera_id, viewer_watching_opponent)
      VALUES (?, ?, 0)
      ON CONFLICT(user_id) DO UPDATE SET confirmed_camera_id = excluded.confirmed_camera_id
    `,
    userId,
    cameraId,
  )
}

/** Clears the user's camera and consent from anyone watching it. */
export const clearConfirmedCamera = (sql: SqlStorage, userId: string): void => {
  sql.exec('UPDATE match_camera SET confirmed_camera_id = NULL WHERE user_id = ?', userId)
  sql.exec('UPDATE match_camera SET viewer_watching_opponent = 0 WHERE user_id != ?', userId)
}

export const setViewerWatching = (sql: SqlStorage, userId: string, watching: boolean): void => {
  sql.exec(
    `
      INSERT INTO match_camera (user_id, confirmed_camera_id, viewer_watching_opponent)
      VALUES (?, NULL, ?)
      ON CONFLICT(user_id) DO UPDATE SET viewer_watching_opponent = excluded.viewer_watching_opponent
    `,
    userId,
    watching ? 1 : 0,
  )
}

export const hasCameraData = (sql: SqlStorage): boolean => {
  const cameras = sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM match_camera').one().n
  const pairings = sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM camera_pairing').one().n
  return cameras > 0 || pairings > 0
}

export const clearAllCameraData = (sql: SqlStorage): void => {
  sql.exec('DELETE FROM match_camera')
  sql.exec('DELETE FROM camera_pairing')
}

const randomToken = (): string => {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  let binary = ''

  for (const byte of bytes) {
    binary += String.fromCharCode(byte)
  }

  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
}

export interface CameraPairing {
  token: string
  expiresAt: number
}

export const createPairingToken = (
  sql: SqlStorage,
  ownerUserId: string,
  now: number,
): CameraPairing => {
  sql.exec('DELETE FROM camera_pairing WHERE expires_at < ? OR used_at IS NOT NULL', now)

  const token = randomToken()
  const expiresAt = now + CAMERA_PAIRING_TTL_MS
  sql.exec(
    'INSERT INTO camera_pairing (token, owner_user_id, expires_at, used_at) VALUES (?, ?, ?, NULL)',
    token,
    ownerUserId,
    expiresAt,
  )

  return { token, expiresAt }
}

interface PairingRow {
  owner_user_id: string
  expires_at: number
  used_at: number | null
  [column: string]: string | number | null
}

/** Burns the token. Returns the owner user id, or null if unknown, expired, or used. */
export const redeemPairingToken = (sql: SqlStorage, token: string, now: number): string | null => {
  const row = sql
    .exec<PairingRow>(
      'SELECT owner_user_id, expires_at, used_at FROM camera_pairing WHERE token = ?',
      token,
    )
    .toArray()[0]

  if (row === undefined || row.used_at !== null || row.expires_at < now) {
    return null
  }

  sql.exec('UPDATE camera_pairing SET used_at = ? WHERE token = ?', now, token)
  return row.owner_user_id
}
