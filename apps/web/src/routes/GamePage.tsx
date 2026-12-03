import { Box, Flex } from '@chakra-ui/react'
import { GameModeDartPicker } from '../components/DartPicker/GameModeDartPicker'
import { GameBoardLayout } from '../components/GameBoardLayout'
import { InputFlash } from '../components/InputFlash/InputFlash'
import { Scoreboard } from '../components/Scoreboard/Scoreboard'
import { useGamePage } from '../hooks/useGamePage'
import { shouldHideVisitDartSlots } from '../lib/game/resolveVisitEntryMode'
import { GamePageDialogs } from './GamePageDialogs'

export const GamePage = () => {
  const {
    controller,
    recordDart,
    recordDarts,
    recordVisitScore,
    undoDart,
    restart,
    loadState,
    startNewGame,
    abortDialogOpen,
    cancelAbortMatch,
    confirmAbortMatch,
    resumeSavedGame,
    pickerTargets,
    visitEntryMode,
    setVisitEntryMode,
    inputFlash,
  } = useGamePage()

  const inputDisabled = controller.isComplete || loadState.kind === 'conflict'

  const activeCheckoutTarget = controller.scoreboard.players.find(
    (player) => player.isActive,
  )?.primaryScore

  return (
    <GameBoardLayout>
      <GamePageDialogs
        resumeConflictSession={
          loadState.kind === 'conflict' ? loadState.savedSnapshot.session : null
        }
        onResumeSaved={resumeSavedGame}
        onStartNew={startNewGame}
        abortDialogOpen={abortDialogOpen}
        onAbortDialogOpenChange={(open) => {
          if (!open) {
            cancelAbortMatch()
          }
        }}
        onConfirmAbortMatch={confirmAbortMatch}
        showMatchSummary={controller.isComplete}
        completedSession={controller.isComplete ? controller.session : null}
        onPlayAgain={restart}
        onUndoLastDart={undoDart}
      />
      <InputFlash flash={inputFlash} />
      <Flex
        direction="column"
        h="100%"
        minH={0}
        flex="1"
        px={6}
        pt={3}
        pb={4}
        gap={3}
        overflowY="auto"
        className="hide-scrollbar"
      >
        <Box flexShrink={0}>
          <Scoreboard
            mode={controller.session.mode}
            scoreboard={controller.scoreboard}
            pendingDarts={controller.pendingDarts}
            visits={controller.session.visits}
            players={controller.session.players}
            config={controller.session.config}
            matchProgress={controller.session.matchProgress}
            hideVisitDartSlots={shouldHideVisitDartSlots(
              visitEntryMode,
              controller.pendingDarts.length,
              activeCheckoutTarget,
            )}
          />
        </Box>
        <Box flex="1" minH={0} display="flex" flexDirection="column">
          <GameModeDartPicker
            mode={controller.session.mode}
            config={controller.session.config}
            aroundTheClockTargetIndex={pickerTargets.aroundTheClockTargetIndex}
            claimTheBoardTargetIndex={pickerTargets.claimTheBoardTargetIndex}
            bob27TargetIndex={pickerTargets.bob27TargetIndex}
            bigNumbersTargetIndex={pickerTargets.bigNumbersTargetIndex}
            hunterFieldNumber={pickerTargets.hunterFieldNumber}
            jdcChallengeVisitIndex={pickerTargets.jdcChallengeVisitIndex}
            checkoutTarget={activeCheckoutTarget}
            pendingDarts={controller.pendingDarts}
            visitEntryMode={visitEntryMode}
            onVisitEntryModeChange={setVisitEntryMode}
            onDart={recordDart}
            onDarts={recordDarts}
            onVisitScore={recordVisitScore}
            onUndo={undoDart}
            inputDisabled={inputDisabled}
          />
        </Box>
      </Flex>
    </GameBoardLayout>
  )
}
