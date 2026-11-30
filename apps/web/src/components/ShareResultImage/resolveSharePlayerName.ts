import { DEFAULT_HUMAN_PLAYER_NAME } from '@open-dart/game/game/playerFactory'
import { PlayerKind } from '@open-dart/game/types/player'
import type { GameSession } from '@open-dart/game/types/gameSession'

const trimName = (value: string | null | undefined): string | null => {
  const trimmed = value?.trim()

  if (trimmed === undefined || trimmed === '') {
    return null
  }

  return trimmed
}

/** Prefer profile display name; else a real session name (not the "You" placeholder). */
export const resolveSharePlayerName = (
  profileDisplayName?: string | null,
  sessionPlayerName?: string | null,
): string | null => {
  const fromProfile = trimName(profileDisplayName)

  if (fromProfile !== null) {
    return fromProfile
  }

  const fromSession = trimName(sessionPlayerName)

  if (fromSession === null || fromSession === DEFAULT_HUMAN_PLAYER_NAME) {
    return null
  }

  return fromSession
}

export const resolveSharePlayerNameFromSession = (
  session: GameSession,
  profileDisplayName?: string | null,
): string | null => {
  const human =
    session.players.find((player) => player.kind === PlayerKind.Human) ?? session.players[0]

  return resolveSharePlayerName(profileDisplayName, human?.name)
}
