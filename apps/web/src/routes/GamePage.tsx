import { Box, Flex, useBreakpointValue } from '@chakra-ui/react'
import { ContentContainer } from '../components/ContentContainer'
import { GameModeDartPicker } from '../components/DartPicker/GameModeDartPicker'
import { GameBoardLayout } from '../components/GameBoardLayout'
import { InputFlash } from '../components/InputFlash/InputFlash'
import { Scoreboard } from '../components/Scoreboard/Scoreboard'
import { useGamePage } from '../hooks/useGamePage'
import { shouldHideVisitDartSlots } from '../lib/game/resolveVisitEntryMode'
import { gameMobileChromeBreakpoint, mainContentMaxWidth } from '../layout'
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
  const isMobile =
    useBreakpointValue({ base: true, [gameMobileChromeBreakpoint]: false }, { ssr: false }) ?? true

  const inputDisabled = controller.isComplete || loadState.kind === 'conflict'

  const dialogs = (
    <GamePageDialogs
      resumeConflictSession={loadState.kind === 'conflict' ? loadState.savedSnapshot.session : null}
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
  )

  const flashOverlay = <InputFlash flash={inputFlash} />

  const activeCheckoutTarget = controller.scoreboard.players.find(
    (player) => player.isActive,
  )?.primaryScore

  const scoreboard = (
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
  )

  const picker = (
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
  )

  if (isMobile) {
    return (
      <Flex direction="column" h="100%" minH={0} w="full" maxW={mainContentMaxWidth} mx="auto">
        {dialogs}
        {flashOverlay}
        <Box flexShrink={0} px={6} pt={3} pb={3}>
          {scoreboard}
        </Box>
        <Box flex="1" minH={0} />
        <Box flexShrink={0} px={6} pt={4} pb={4}>
          {picker}
        </Box>
      </Flex>
    )
  }

  return (
    <ContentContainer
      h="100%"
      minH={0}
      display="flex"
      flexDirection="column"
      flex="1"
      overflowY="auto"
      className="hide-scrollbar"
    >
      {dialogs}
      {flashOverlay}
      <Flex direction="column" h="100%" minH={0} flex="1" pt={{ base: 3, md: 4 }} pb={10}>
        <GameBoardLayout>
          <Flex direction="column" justify="space-between" gap={8} flex="1" minH="100%">
            {scoreboard}
            {picker}
          </Flex>
        </GameBoardLayout>
      </Flex>
    </ContentContainer>
  )
}
