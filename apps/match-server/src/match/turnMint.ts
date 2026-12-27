import type { IceServer } from '../http/turnCredentials'
import { extractTurnUsernames } from '../http/turnCredentials'
import { CAMERA_MATCH_BUDGET_MS, TURN_CREDENTIAL_TTL_SECONDS } from './constants'
import { listConfirmedCameras, readTransmitMsTotal } from './camera'

export const TURN_MINT_WINDOW_MS = 10 * 60 * 1000

export const TURN_MINT_MAX_PER_WINDOW = 20

/** Re-mint over the socket when older than half the credential TTL. */
export const turnMintPushMinAgeMs = (): number => (TURN_CREDENTIAL_TTL_SECONDS * 1000) / 2

export const canMintTurnForUser = (sql: SqlStorage, userId: string): boolean => {
  if (readTransmitMsTotal(sql, userId) >= CAMERA_MATCH_BUDGET_MS) {
    return false
  }

  const confirmed = listConfirmedCameras(sql)
  if (confirmed.length === 0) {
    return false
  }

  if (confirmed.some((camera) => camera.userId === userId)) {
    return true
  }

  return confirmed.length > 0
}

export const countRecentTurnMints = (sql: SqlStorage, userId: string, now: number): number => {
  const windowStart = now - TURN_MINT_WINDOW_MS
  return sql
    .exec<{ n: number }>(
      `
        SELECT COUNT(*) AS n
        FROM camera_turn_mint_log
        WHERE user_id = ? AND minted_at >= ?
      `,
      userId,
      windowStart,
    )
    .one().n
}

export const recordTurnMint = (sql: SqlStorage, userId: string, now: number): void => {
  sql.exec('INSERT INTO camera_turn_mint_log (user_id, minted_at) VALUES (?, ?)', userId, now)
}

export const lastTurnMintAt = (sql: SqlStorage, userId: string): number | null => {
  const row = sql
    .exec<{ minted_at: number | null }>(
      'SELECT MAX(minted_at) AS minted_at FROM camera_turn_mint_log WHERE user_id = ?',
      userId,
    )
    .toArray()[0]

  return row?.minted_at ?? null
}

export const shouldPushTurnMint = (sql: SqlStorage, userId: string, now: number): boolean => {
  const last = lastTurnMintAt(sql, userId)
  if (last === null) {
    return true
  }
  return now - last >= turnMintPushMinAgeMs()
}

export const storeTurnCredentials = (
  sql: SqlStorage,
  userId: string,
  iceServers: IceServer[],
  now: number,
  ttlSeconds: number,
): void => {
  const expiresAt = now + ttlSeconds * 1000
  for (const username of extractTurnUsernames(iceServers)) {
    sql.exec(
      `
        INSERT INTO camera_turn_credential (username, user_id, minted_at, expires_at)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(username) DO UPDATE SET
          user_id = excluded.user_id,
          minted_at = excluded.minted_at,
          expires_at = excluded.expires_at
      `,
      username,
      userId,
      now,
      expiresAt,
    )
  }
}

export const listTurnUsernamesForUser = (sql: SqlStorage, userId: string): string[] =>
  sql
    .exec<{ username: string }>(
      'SELECT username FROM camera_turn_credential WHERE user_id = ?',
      userId,
    )
    .toArray()
    .map((row) => row.username)

export const clearTurnCredentialsForUser = (sql: SqlStorage, userId: string): void => {
  sql.exec('DELETE FROM camera_turn_credential WHERE user_id = ?', userId)
}

export const listTurnCredentialUserIds = (sql: SqlStorage): string[] =>
  sql
    .exec<{ user_id: string }>('SELECT DISTINCT user_id FROM camera_turn_credential')
    .toArray()
    .map((row) => row.user_id)

export const clearAllTurnCredentials = (sql: SqlStorage): void => {
  sql.exec('DELETE FROM camera_turn_credential')
  sql.exec('DELETE FROM camera_turn_mint_log')
}
