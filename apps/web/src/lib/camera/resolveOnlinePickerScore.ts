export interface OnlinePickerPlayerScore {
  playerId: string
  primaryScore: number
  isActive: boolean
}

/** Remaining score for the online match picker — always the local card, never the thrower. */
export const resolveOnlinePickerRemaining = (input: {
  localPlayerId: string
  players: readonly OnlinePickerPlayerScore[]
}): number =>
  input.players.find((player) => player.playerId === input.localPlayerId)?.primaryScore ?? 0
