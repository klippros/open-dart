import { describe, expect, it } from 'vitest'
import { shouldReuseIceServerCache } from './iceServerCache'

describe('shouldReuseIceServerCache', () => {
  it('reuses a fresh cache', () => {
    expect(shouldReuseIceServerCache(1_000, 1_000 + 60_000, 7.5 * 60_000)).toBe(true)
  })

  it('refetches when empty or stale', () => {
    expect(shouldReuseIceServerCache(null, 1_000)).toBe(false)
    expect(shouldReuseIceServerCache(1_000, 1_000 + 8 * 60_000, 7.5 * 60_000)).toBe(false)
  })
})
