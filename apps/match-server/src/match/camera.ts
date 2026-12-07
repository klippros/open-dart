import { isRecord } from '../json'
import { CAMERA_CONFIRMED_MAX_MS, CAMERA_MATCH_BUDGET_MS, CAMERA_PAIRING_TTL_MS } from './constants'

export enum SocketRole {
  Player = 'player',
  Camera = 'camera',
}

export enum CameraMessageKind {
  AnnounceConfirmed = 'announce_confirmed',
  ClearConfirmed = 'clear_confirmed',
  WatchStart = 'watch_start',
  WatchStop = 'watch_stop',
  /** Publisher paused outbound after the inactivity timer (or resumed). */
  TransmitPaused = 'transmit_paused',
  WebrtcOffer = 'webrtc_offer',
  WebrtcAnswer = 'webrtc_answer',
  WebrtcIce = 'webrtc_ice',
  CameraEnded = 'camera_ended',
  Presence = 'presence',
  /** Short-lived TURN iceServers pushed when a watch session starts. */
  TurnCredentials = 'turn_credentials',
}

export enum CameraEndReason {
  MatchEnded = 'match_ended',
  MatchNotActive = 'match_not_active',
  PlayModeChanged = 'play_mode_changed',
  CameraCleared = 'camera_cleared',
  CameraDisconnected = 'camera_disconnected',
  StreamLimit = 'stream_limit',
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
  | { kind: CameraMessageKind.TransmitPaused; paused: boolean }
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
    case CameraMessageKind.TransmitPaused:
      if (typeof raw.paused !== 'boolean') {
        return null
      }
      return { kind: CameraMessageKind.TransmitPaused, paused: raw.paused }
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
  confirmed_at: number | null
  transmit_ms_total: number | null
  [column: string]: string | number | null
}

const CAMERA_ROW_COLUMNS =
  'user_id, confirmed_camera_id, viewer_watching_opponent, confirmed_at, transmit_ms_total'

const readCameraRow = (sql: SqlStorage, userId: string): CameraRow | undefined =>
  sql
    .exec<CameraRow>(`SELECT ${CAMERA_ROW_COLUMNS} FROM match_camera WHERE user_id = ?`, userId)
    .toArray()[0]

export const listConfirmedCameras = (sql: SqlStorage): ConfirmedCamera[] =>
  sql
    .exec<CameraRow>(
      `
        SELECT ${CAMERA_ROW_COLUMNS}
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
  const row = readCameraRow(sql, userId)
  return row?.confirmed_camera_id ?? null
}

export const isViewerWatching = (sql: SqlStorage, userId: string): boolean => {
  const row = readCameraRow(sql, userId)
  return row?.viewer_watching_opponent === 1
}

export const readTransmitMsTotal = (sql: SqlStorage, userId: string): number => {
  const row = readCameraRow(sql, userId)
  return typeof row?.transmit_ms_total === 'number' ? row.transmit_ms_total : 0
}

/** Folds open confirmed time into transmit_ms_total and clears confirmed fields. */
export const foldConfirmedElapsed = (sql: SqlStorage, userId: string, now: number): void => {
  const row = readCameraRow(sql, userId)
  if (row === undefined || row.confirmed_at === null) {
    return
  }

  const elapsed = Math.max(0, now - row.confirmed_at)
  const total = (typeof row.transmit_ms_total === 'number' ? row.transmit_ms_total : 0) + elapsed
  sql.exec(
    `
      UPDATE match_camera
      SET transmit_ms_total = ?, confirmed_at = NULL, confirmed_camera_id = NULL
      WHERE user_id = ?
    `,
    total,
    userId,
  )
}

export type AnnounceCameraResult =
  { ok: true; limitAt: number } | { ok: false; reason: 'budget_exhausted' }

/**
 * Confirms a camera and schedules when the continuous/budget limit hits.
 * Rejects when the per-match confirmed-on budget is already exhausted.
 */
export const setConfirmedCamera = (
  sql: SqlStorage,
  userId: string,
  cameraId: string,
  now: number,
): AnnounceCameraResult => {
  foldConfirmedElapsed(sql, userId, now)

  const used = readTransmitMsTotal(sql, userId)
  if (used >= CAMERA_MATCH_BUDGET_MS) {
    return { ok: false, reason: 'budget_exhausted' }
  }

  const remainingBudget = CAMERA_MATCH_BUDGET_MS - used
  const limitAt = now + Math.min(CAMERA_CONFIRMED_MAX_MS, remainingBudget)

  sql.exec(
    `
      INSERT INTO match_camera (
        user_id, confirmed_camera_id, viewer_watching_opponent, confirmed_at, transmit_ms_total
      )
      VALUES (?, ?, 0, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        confirmed_camera_id = excluded.confirmed_camera_id,
        confirmed_at = excluded.confirmed_at
    `,
    userId,
    cameraId,
    now,
    used,
  )

  return { ok: true, limitAt }
}

/** Clears the user's camera and consent from anyone watching it. */
export const clearConfirmedCamera = (sql: SqlStorage, userId: string, now = Date.now()): void => {
  foldConfirmedElapsed(sql, userId, now)
  sql.exec(
    `
      UPDATE match_camera
      SET confirmed_camera_id = NULL, confirmed_at = NULL
      WHERE user_id = ?
    `,
    userId,
  )
  sql.exec('UPDATE match_camera SET viewer_watching_opponent = 0 WHERE user_id != ?', userId)
}

/** Earliest continuous/budget limit among confirmed cameras, or null. */
export const earliestCameraLimitAt = (sql: SqlStorage): number | null => {
  const rows = sql
    .exec<CameraRow>(
      `
        SELECT ${CAMERA_ROW_COLUMNS}
        FROM match_camera
        WHERE confirmed_camera_id IS NOT NULL AND confirmed_at IS NOT NULL
      `,
    )
    .toArray()

  let earliest: number | null = null
  for (const row of rows) {
    if (row.confirmed_at === null) {
      continue
    }
    const used = typeof row.transmit_ms_total === 'number' ? row.transmit_ms_total : 0
    const remainingBudget = Math.max(0, CAMERA_MATCH_BUDGET_MS - used)
    const limitAt = row.confirmed_at + Math.min(CAMERA_CONFIRMED_MAX_MS, remainingBudget)
    if (earliest === null || limitAt < earliest) {
      earliest = limitAt
    }
  }
  return earliest
}

/** User ids whose confirmed session has hit continuous or match budget limits. */
export const listCameraLimitDueUserIds = (sql: SqlStorage, now: number): string[] => {
  const rows = sql
    .exec<CameraRow>(
      `
        SELECT ${CAMERA_ROW_COLUMNS}
        FROM match_camera
        WHERE confirmed_camera_id IS NOT NULL AND confirmed_at IS NOT NULL
      `,
    )
    .toArray()

  const due: string[] = []
  for (const row of rows) {
    if (row.confirmed_at === null) {
      continue
    }
    const used = typeof row.transmit_ms_total === 'number' ? row.transmit_ms_total : 0
    const elapsed = Math.max(0, now - row.confirmed_at)
    if (elapsed >= CAMERA_CONFIRMED_MAX_MS || used + elapsed >= CAMERA_MATCH_BUDGET_MS) {
      due.push(row.user_id)
    }
  }
  return due
}

export const setViewerWatching = (sql: SqlStorage, userId: string, watching: boolean): void => {
  sql.exec(
    `
      INSERT INTO match_camera (
        user_id, confirmed_camera_id, viewer_watching_opponent, confirmed_at, transmit_ms_total
      )
      VALUES (?, NULL, ?, NULL, 0)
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
