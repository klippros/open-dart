import { GameModeId } from '@open-dart/game/types/gameMode'
import { VisitInputMode } from '@open-dart/game/types/visit'
import { getBob27Target } from '@open-dart/game/bob27/bob27Rules'
import { getClaimTheBoardTarget } from '@open-dart/game/claimTheBoard/claimTheBoardRules'
import { getHunterFieldNumber } from '@open-dart/game/hunter/hunterClock'
import { AroundTheClockAimMode } from '@open-dart/game/types/aroundTheClock'
import type { VoiceCommandHelpSection } from '../voice/voiceCommandHelp'
import { getVoiceCommandHelpSection } from '../voice/voiceCommandHelp'

export interface DartPickerHelpContent {
  title: string
  paragraphs: string[]
  voice?: VoiceCommandHelpSection
}

export interface GameModePickerTargets {
  aroundTheClockTargetIndex?: number
  claimTheBoardTargetIndex?: number
  bob27TargetIndex?: number
  bigNumbersTargetIndex?: number
  hunterFieldNumber?: number
  jdcChallengeVisitIndex?: number
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

const readPlayerTargetIndex = (engineState: object, playerId: string): number | undefined => {
  if (!('players' in engineState) || !isRecord(engineState.players)) {
    return undefined
  }

  const player = engineState.players[playerId]
  if (!isRecord(player) || typeof player.targetIndex !== 'number') {
    return undefined
  }

  return player.targetIndex
}

const readPlayerFieldIndex = (engineState: object, playerId: string): number | undefined => {
  if (!('players' in engineState) || !isRecord(engineState.players)) {
    return undefined
  }

  const player = engineState.players[playerId]
  if (!isRecord(player) || typeof player.fieldIndex !== 'number') {
    return undefined
  }

  return player.fieldIndex
}

const readSharedTargetIndex = (engineState: object): number | undefined => {
  if (!('sharedTargetIndex' in engineState) || typeof engineState.sharedTargetIndex !== 'number') {
    return undefined
  }

  return engineState.sharedTargetIndex
}

const readPlayerVisitsCompleted = (engineState: object, playerId: string): number | undefined => {
  if (!('players' in engineState) || !isRecord(engineState.players)) {
    return undefined
  }

  const player = engineState.players[playerId]
  if (!isRecord(player) || typeof player.visitsCompleted !== 'number') {
    return undefined
  }

  return player.visitsCompleted
}

/** Reads mode-specific dart-picker target indices from engine state. */
export const getGameModePickerTargets = (
  mode: GameModeId,
  engineState: unknown,
  activePlayerId: string,
): GameModePickerTargets => {
  if (!isRecord(engineState)) {
    return {}
  }

  if (mode === GameModeId.ClaimTheBoard) {
    return { claimTheBoardTargetIndex: readSharedTargetIndex(engineState) }
  }

  if (mode === GameModeId.Hunter) {
    const fieldIndex = readPlayerFieldIndex(engineState, activePlayerId)

    if (fieldIndex === undefined) {
      return {}
    }

    return { hunterFieldNumber: getHunterFieldNumber(fieldIndex) }
  }

  const targetIndex = readPlayerTargetIndex(engineState, activePlayerId)

  if (mode === GameModeId.AroundTheClock) {
    return { aroundTheClockTargetIndex: targetIndex }
  }

  if (mode === GameModeId.Bob27) {
    return { bob27TargetIndex: targetIndex }
  }

  if (mode === GameModeId.BigNumbers) {
    return { bigNumbersTargetIndex: targetIndex }
  }

  if (mode === GameModeId.JdcChallenge) {
    const visitsCompleted = readPlayerVisitsCompleted(engineState, activePlayerId)
    return {
      jdcChallengeVisitIndex: visitsCompleted ?? 0,
    }
  }

  return {}
}

export const getDartPickerHelpContent = (
  mode: GameModeId,
  targetIndex?: number,
  visitEntryMode: VisitInputMode = VisitInputMode.PerDart,
  aimMode: AroundTheClockAimMode = AroundTheClockAimMode.Any,
): DartPickerHelpContent => {
  const voice = getVoiceCommandHelpSection(mode, { visitEntryMode }) ?? undefined

  if (mode === GameModeId.AroundTheClock) {
    return {
      title: 'How to score',
      paragraphs: [
        'Press the dart you hit on. "No hits" records the remaining darts of this visit as misses.',
      ],
      voice,
    }
  }

  if (mode === GameModeId.ClaimTheBoard) {
    const targetLabel =
      targetIndex === undefined ? 'the target' : getClaimTheBoardTarget(targetIndex, aimMode).label

    return {
      title: 'How to score',
      paragraphs: [
        `Record how many times you hit ${targetLabel}. Each hit scores the face value of that target. A miss keeps the target for the next player.`,
        'Highest score wins when someone hits the finish. On a tie, the player who hits that finishing target wins.',
      ],
      voice,
    }
  }

  if (mode === GameModeId.Bob27) {
    const targetLabel = targetIndex === undefined ? 'the target' : getBob27Target(targetIndex).label

    return {
      title: 'How to score',
      paragraphs: [
        `Record how many times you hit ${targetLabel}. Each hit adds the double score, zero hits subtract it; then the next target starts.`,
      ],
      voice,
    }
  }

  if (mode === GameModeId.BigNumbers) {
    return {
      title: 'How to score',
      paragraphs: [
        'Record how many times you hit the large single of the current number — doubles, trebles, and the small single do not count. Enough hits advances one; fewer hits send you back one (or keep you on 1).',
      ],
      voice,
    }
  }

  if (mode === GameModeId.NinetyNineDarts) {
    return {
      title: 'How to score',
      paragraphs: [
        'Use the three dart columns left to right. Bottom to top: Miss, Single, Treble, Double (no Treble on bull).',
        'Enter one outcome per dart in order. Undo removes the last dart.',
      ],
      voice,
    }
  }

  if (mode === GameModeId.JdcChallenge) {
    return {
      title: 'How to score',
      paragraphs: [
        'Shanghai visits: three columns for the current number. Bottom to top: Miss, Single, Treble, Double. Hit all three rings for a 100-point Shanghai bonus.',
        'Doubles visits: each column is one target (D1, D2, D3…). Hit or Miss only. The bullseye scores 100; the outer bull does not count.',
      ],
      voice,
    }
  }

  if (mode === GameModeId.BullRun) {
    return {
      title: 'How to score',
      paragraphs: [
        'Aim at the bull. Outer bull scores 1, bullseye scores 2. First to the target wins.',
        'Use the three dart columns left to right: Miss, Single, Double. Undo removes the last dart.',
      ],
      voice,
    }
  }

  if (mode === GameModeId.Hunter) {
    return {
      title: 'How to score',
      paragraphs: [
        'Aim at your current number. Single advances one field, double two, treble three around the board clockwise.',
        'Land on or pass your opponent to win. Use the three dart columns: Miss, Single, Treble, Double.',
      ],
      voice,
    }
  }

  if (mode === GameModeId.TenUpOneDown) {
    if (visitEntryMode === VisitInputMode.VisitScore) {
      return {
        title: 'How to score',
        paragraphs: [
          'Tap Checkout when you check out the target, or Failed when you do not. Undo removes the last visit.',
          'Use the Dart tab to enter each dart on the board and see checkout paths update live.',
        ],
        voice,
      }
    }

    return {
      title: 'How to score',
      paragraphs: [
        'Keyboard: D/T for double/treble, type the segment number, then Space to confirm. B bull, Tab miss, Backspace undo, Esc clear modifier.',
        'Press a number on the board to score; slide to correct before releasing. Center arms double/treble. Bull, 25, and Miss are below the board.',
        'Use the Visit tab for a quick Failed or Checkout instead of entering each dart.',
      ],
      voice,
    }
  }

  if (visitEntryMode === VisitInputMode.VisitScore) {
    return {
      title: 'How to score',
      paragraphs: [
        'Enter the total for your visit (0–180) with the number pad or keyboard, then Enter. Scores above the remaining total bust automatically.',
        'Backspace edits the number, Escape clears it, and Undo removes the last visit.',
        'Use the Dart tab to enter each dart on the board instead.',
      ],
      voice,
    }
  }

  return {
    title: 'How to score',
    paragraphs: [
      'Keyboard: D/T for double/treble, type the segment number, then Space to confirm. B bull, Tab miss, Backspace undo, Esc clear modifier.',
      'Press a number on the board to score; slide to correct before releasing. Center arms double/treble. Bull, 25, and Miss are below the board.',
      'Use the Visit tab to enter a visit total instead.',
    ],
  }
}
