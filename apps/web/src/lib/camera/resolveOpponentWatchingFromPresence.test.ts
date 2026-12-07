import { describe, expect, it } from 'vitest'
import { resolveOpponentWatchingFromPresence } from './resolveOpponentWatchingFromPresence'

describe('resolveOpponentWatchingFromPresence', () => {
  it('keeps prior watching when the opponent is omitted from Presence', () => {
    expect(resolveOpponentWatchingFromPresence(undefined, true)).toBe(true)
    expect(resolveOpponentWatchingFromPresence(undefined, false)).toBe(false)
  })

  it('syncs from Presence when the opponent is listed', () => {
    expect(resolveOpponentWatchingFromPresence({ viewerWatching: true }, false)).toBe(true)
    expect(resolveOpponentWatchingFromPresence({ viewerWatching: false }, true)).toBe(false)
  })
})
