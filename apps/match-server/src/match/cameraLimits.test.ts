import { describe, expect, it } from 'vitest'
import { CAMERA_CONFIRMED_MAX_MS, CAMERA_MATCH_BUDGET_MS } from './constants'
import {
  clearConfirmedCamera,
  earliestCameraLimitAt,
  listCameraLimitDueUserIds,
  readTransmitMsTotal,
  setConfirmedCamera,
} from './camera'

class MemorySql {
  private readonly rows: Record<string, unknown>[] = []

  exec<T extends Record<string, unknown>>(
    query: string,
    ...params: unknown[]
  ): {
    toArray: () => T[]
    one: () => T
  } {
    const normalized = query.replace(/\s+/gu, ' ').trim()

    if (normalized.startsWith('INSERT INTO match_camera')) {
      const [userId, cameraId, confirmedAt, transmitMs] = params as [string, string, number, number]
      const existing = this.rows.find((row) => row.user_id === userId)
      if (existing === undefined) {
        this.rows.push({
          user_id: userId,
          confirmed_camera_id: cameraId,
          viewer_watching_opponent: 0,
          confirmed_at: confirmedAt,
          transmit_ms_total: transmitMs,
        })
      } else {
        existing.confirmed_camera_id = cameraId
        existing.confirmed_at = confirmedAt
      }
      return { toArray: () => [], one: () => ({}) as T }
    }

    if (normalized.startsWith('UPDATE match_camera SET transmit_ms_total')) {
      const [total, userId] = params as [number, string]
      const row = this.rows.find((entry) => entry.user_id === userId)
      if (row !== undefined) {
        row.transmit_ms_total = total
        row.confirmed_at = null
        row.confirmed_camera_id = null
      }
      return { toArray: () => [], one: () => ({}) as T }
    }

    if (normalized.startsWith('UPDATE match_camera SET confirmed_camera_id = NULL, confirmed_at')) {
      const [userId] = params as [string]
      const row = this.rows.find((entry) => entry.user_id === userId)
      if (row !== undefined) {
        row.confirmed_camera_id = null
        row.confirmed_at = null
      }
      return { toArray: () => [], one: () => ({}) as T }
    }

    if (
      normalized.startsWith('UPDATE match_camera SET viewer_watching_opponent = 0 WHERE user_id !=')
    ) {
      return { toArray: () => [], one: () => ({}) as T }
    }

    if (normalized.includes('FROM match_camera WHERE user_id = ?')) {
      const [userId] = params as [string]
      const row = this.rows.find((entry) => entry.user_id === userId)
      const matched = (row === undefined ? [] : [row]) as T[]
      return {
        toArray: () => matched,
        one: () => matched[0] ?? ({} as T),
      }
    }

    if (normalized.includes('FROM match_camera WHERE confirmed_camera_id IS NOT NULL')) {
      const matched = this.rows.filter(
        (row) => row.confirmed_camera_id !== null && row.confirmed_at !== null,
      ) as T[]
      return { toArray: () => matched, one: () => matched[0] ?? ({} as T) }
    }

    throw new Error(`Unhandled SQL in test stub: ${normalized}`)
  }
}

describe('camera stream limit helpers', () => {
  it('rejects announce when match budget is exhausted', () => {
    const sql = new MemorySql() as unknown as SqlStorage
    const first = setConfirmedCamera(sql, 'user-a', 'cam', 1_000)
    expect(first.ok).toBe(true)
    clearConfirmedCamera(sql, 'user-a', 1_000 + CAMERA_MATCH_BUDGET_MS)
    expect(readTransmitMsTotal(sql, 'user-a')).toBe(CAMERA_MATCH_BUDGET_MS)
    expect(setConfirmedCamera(sql, 'user-a', 'cam', 1_000 + CAMERA_MATCH_BUDGET_MS + 1)).toEqual({
      ok: false,
      reason: 'budget_exhausted',
    })
  })

  it('lists users due for continuous limit', () => {
    const sql = new MemorySql() as unknown as SqlStorage
    expect(setConfirmedCamera(sql, 'user-a', 'cam', 1_000).ok).toBe(true)
    expect(listCameraLimitDueUserIds(sql, 1_000 + CAMERA_CONFIRMED_MAX_MS)).toEqual(['user-a'])
    expect(earliestCameraLimitAt(sql)).toBe(1_000 + CAMERA_CONFIRMED_MAX_MS)
  })
})
