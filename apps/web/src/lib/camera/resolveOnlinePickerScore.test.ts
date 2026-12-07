import { describe, expect, it } from 'vitest'
import { resolveOnlinePickerRemaining } from './resolveOnlinePickerScore'

describe('resolveOnlinePickerRemaining', () => {
  it('uses the local player remaining even when the opponent is active', () => {
    expect(
      resolveOnlinePickerRemaining({
        localPlayerId: 'me',
        players: [
          { playerId: 'me', primaryScore: 321, isActive: false },
          { playerId: 'them', primaryScore: 40, isActive: true },
        ],
      }),
    ).toBe(321)
  })

  it('falls back to zero when the local player is missing', () => {
    expect(
      resolveOnlinePickerRemaining({
        localPlayerId: 'me',
        players: [{ playerId: 'them', primaryScore: 40, isActive: true }],
      }),
    ).toBe(0)
  })
})
