import { describe, expect, it } from 'vitest'
import { DEFAULT_HUMAN_PLAYER_NAME } from '@open-dart/game/game/playerFactory'
import { PlayerKind } from '@open-dart/game/types/player'
import type { GameSession } from '@open-dart/game/types/gameSession'
import { GameModeId, GameStatus } from '@open-dart/game/types/gameMode'
import { resolveSharePlayerName, resolveSharePlayerNameFromSession } from './resolveSharePlayerName'

const sampleSession = (name: string): GameSession => ({
  id: 'session-1',
  mode: GameModeId.X01,
  config: { startScore: 501, doubleIn: false, doubleOut: true },
  players: [{ id: 'player-1', name, kind: PlayerKind.Human }],
  visits: [],
  status: GameStatus.Completed,
  startedAt: '2026-01-01T00:00:00.000Z',
  completedAt: '2026-01-01T00:00:00.000Z',
})

describe('resolveSharePlayerName', () => {
  it('prefers a trimmed profile display name', () => {
    expect(resolveSharePlayerName('  Timon  ', 'Alice')).toBe('Timon')
  })

  it('uses a non-placeholder session name when profile is empty', () => {
    expect(resolveSharePlayerName(null, 'Alice')).toBe('Alice')
    expect(resolveSharePlayerName('   ', 'Alice')).toBe('Alice')
  })

  it('omits the default You placeholder and blank names', () => {
    expect(resolveSharePlayerName(null, DEFAULT_HUMAN_PLAYER_NAME)).toBeNull()
    expect(resolveSharePlayerName(undefined, '')).toBeNull()
    expect(resolveSharePlayerName(null, null)).toBeNull()
  })
})

describe('resolveSharePlayerNameFromSession', () => {
  it('reads the human player name from the session', () => {
    expect(resolveSharePlayerNameFromSession(sampleSession('Timon'), null)).toBe('Timon')
    expect(resolveSharePlayerNameFromSession(sampleSession(DEFAULT_HUMAN_PLAYER_NAME), null)).toBe(
      null,
    )
    expect(
      resolveSharePlayerNameFromSession(sampleSession(DEFAULT_HUMAN_PLAYER_NAME), 'Profile'),
    ).toBe('Profile')
  })
})
