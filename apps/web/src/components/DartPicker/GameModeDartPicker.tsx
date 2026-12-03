import { Box } from '@chakra-ui/react'
import type { ReactNode } from 'react'
import { AroundTheClockDartPicker } from './AroundTheClockDartPicker'
import { BigNumbersDartPicker } from './BigNumbersDartPicker'
import { ClaimTheBoardDartPicker } from './ClaimTheBoardDartPicker'
import { Bob27DartPicker } from './Bob27DartPicker'
import { DartPicker } from './DartPicker'
import { HunterDartPicker } from './HunterDartPicker/HunterDartPicker'
import { JdcChallengeDartPicker } from './JdcChallengeDartPicker/JdcChallengeDartPicker'
import { NinetyNineDartsDartPicker } from './NinetyNineDartsDartPicker/NinetyNineDartsDartPicker'
import { ScoringInputCard } from './ScoringInputCard/ScoringInputCard'
import { TenUpOneDownDartPicker } from './TenUpOneDownDartPicker'
import { VisitScorePicker } from './VisitScorePicker/VisitScorePicker'
import {
  isAroundTheClockConfig,
  isClaimTheBoardConfig,
  isNinetyNineDartsConfig,
} from '@open-dart/game/game/gameConfigGuards'
import { supportsVisitScoreInput } from '@open-dart/game/game/gameModeDefinitions'
import type { DartThrow } from '@open-dart/game/types/dart'
import type { GameConfig } from '@open-dart/game/types/gameMode'
import { GameModeId } from '@open-dart/game/types/gameMode'
import { NinetyNineDartsTargetKind } from '@open-dart/game/types/ninetyNineDarts'
import { VisitInputMode } from '@open-dart/game/types/visit'

export interface GameModeDartPickerProps {
  mode: GameModeId
  config: GameConfig
  aroundTheClockTargetIndex?: number
  claimTheBoardTargetIndex?: number
  bob27TargetIndex?: number
  bigNumbersTargetIndex?: number
  hunterFieldNumber?: number
  jdcChallengeVisitIndex?: number
  checkoutTarget?: number
  pendingDarts: DartThrow[]
  visitEntryMode: VisitInputMode
  onVisitEntryModeChange: (mode: VisitInputMode) => void
  onDart: (dart: DartThrow) => void
  onDarts: (darts: DartThrow[]) => void
  onVisitScore: (score: number) => void
  onUndo: () => void
  inputDisabled: boolean
  undoDisabled?: boolean
}

export const GameModeDartPicker = ({
  mode,
  config,
  aroundTheClockTargetIndex,
  claimTheBoardTargetIndex,
  bob27TargetIndex,
  bigNumbersTargetIndex,
  hunterFieldNumber,
  jdcChallengeVisitIndex,
  checkoutTarget,
  pendingDarts,
  visitEntryMode,
  onVisitEntryModeChange,
  onDart,
  onDarts,
  onVisitScore,
  onUndo,
  inputDisabled,
  undoDisabled = inputDisabled,
}: GameModeDartPickerProps) => {
  const fill = (node: ReactNode) => (
    <Box h="100%" minH={0} w="full" display="flex" flexDirection="column">
      {node}
    </Box>
  )

  if (
    mode === GameModeId.AroundTheClock &&
    isAroundTheClockConfig(mode, config) &&
    aroundTheClockTargetIndex !== undefined
  ) {
    return fill(
      <AroundTheClockDartPicker
        committedTargetIndex={aroundTheClockTargetIndex}
        pendingDarts={pendingDarts}
        config={config}
        onDarts={onDarts}
        onUndo={onUndo}
        inputDisabled={inputDisabled}
        undoDisabled={undoDisabled}
      />,
    )
  }

  if (
    mode === GameModeId.ClaimTheBoard &&
    isClaimTheBoardConfig(mode, config) &&
    claimTheBoardTargetIndex !== undefined
  ) {
    return fill(
      <ClaimTheBoardDartPicker
        targetIndex={claimTheBoardTargetIndex}
        aimMode={config.aimMode}
        onDarts={onDarts}
        onUndo={onUndo}
        inputDisabled={inputDisabled}
        undoDisabled={undoDisabled}
      />,
    )
  }

  if (mode === GameModeId.Bob27 && bob27TargetIndex !== undefined) {
    return fill(
      <Bob27DartPicker
        targetIndex={bob27TargetIndex}
        onDarts={onDarts}
        onUndo={onUndo}
        inputDisabled={inputDisabled}
        undoDisabled={undoDisabled}
      />,
    )
  }

  if (mode === GameModeId.BigNumbers && bigNumbersTargetIndex !== undefined) {
    return fill(
      <BigNumbersDartPicker
        targetIndex={bigNumbersTargetIndex}
        onDarts={onDarts}
        onUndo={onUndo}
        inputDisabled={inputDisabled}
        undoDisabled={undoDisabled}
      />,
    )
  }

  if (mode === GameModeId.NinetyNineDarts && isNinetyNineDartsConfig(mode, config)) {
    return fill(
      <NinetyNineDartsDartPicker
        target={config.target}
        pendingDarts={pendingDarts}
        onDarts={onDarts}
        onUndo={onUndo}
        inputDisabled={inputDisabled}
        undoDisabled={undoDisabled}
      />,
    )
  }

  if (mode === GameModeId.BullRun) {
    return fill(
      <NinetyNineDartsDartPicker
        target={{ kind: NinetyNineDartsTargetKind.Bull }}
        pendingDarts={pendingDarts}
        onDarts={onDarts}
        onUndo={onUndo}
        inputDisabled={inputDisabled}
        undoDisabled={undoDisabled}
      />,
    )
  }

  if (mode === GameModeId.JdcChallenge && jdcChallengeVisitIndex !== undefined) {
    return fill(
      <JdcChallengeDartPicker
        visitIndex={jdcChallengeVisitIndex}
        pendingDarts={pendingDarts}
        onDarts={onDarts}
        onUndo={onUndo}
        inputDisabled={inputDisabled}
        undoDisabled={undoDisabled}
      />,
    )
  }

  if (mode === GameModeId.Hunter && hunterFieldNumber !== undefined) {
    return fill(
      <HunterDartPicker
        committedFieldNumber={hunterFieldNumber}
        pendingDarts={pendingDarts}
        onDarts={onDarts}
        onUndo={onUndo}
        inputDisabled={inputDisabled}
        undoDisabled={undoDisabled}
      />,
    )
  }

  if (!supportsVisitScoreInput(mode)) {
    return fill(
      <DartPicker
        onDart={onDart}
        onUndo={onUndo}
        inputDisabled={inputDisabled}
        undoDisabled={undoDisabled}
      />,
    )
  }

  const hasPendingDarts = pendingDarts.length > 0
  const showVisitScorePicker = visitEntryMode === VisitInputMode.VisitScore && !hasPendingDarts

  return fill(
    <ScoringInputCard
      entryMode={visitEntryMode}
      visitTabDisabled={hasPendingDarts}
      onEntryModeChange={onVisitEntryModeChange}
    >
      {showVisitScorePicker ? (
        mode === GameModeId.TenUpOneDown && checkoutTarget !== undefined ? (
          <TenUpOneDownDartPicker
            checkoutTarget={checkoutTarget}
            onVisitScore={onVisitScore}
            onUndo={onUndo}
            inputDisabled={inputDisabled}
            undoDisabled={undoDisabled}
          />
        ) : (
          <VisitScorePicker
            onSubmit={onVisitScore}
            onUndo={onUndo}
            inputDisabled={inputDisabled}
            undoDisabled={undoDisabled}
          />
        )
      ) : (
        <DartPicker
          onDart={onDart}
          onUndo={onUndo}
          inputDisabled={inputDisabled}
          undoDisabled={undoDisabled}
        />
      )}
    </ScoringInputCard>,
  )
}
