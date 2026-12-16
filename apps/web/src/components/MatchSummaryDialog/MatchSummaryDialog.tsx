import { Box, Button, Dialog, Stack } from '@chakra-ui/react'
import { useRef, useState } from 'react'
import { Link as RouterLink } from 'react-router-dom'
import { useAuth } from '../../hooks/authContext'
import { isSignInEnabled } from '../../lib/klipprosHost'
import type { GameSession } from '@open-dart/game/types/gameSession'
import { getMatchSummaryHeader } from '../../lib/history/sessionSummary'
import { darkDialogContentProps } from '../darkDialogContentProps'
import { ShareResultActions } from '../ShareResultImage/ShareResultActions'
import { resolveSharePlayerNameFromSession } from '../ShareResultImage/resolveSharePlayerName'
import { SignInDialog } from '../SignInDialog/SignInDialog'
import { MatchSummaryBody } from '../SessionSummary/MatchSummaryBody'
import { MatchSummaryTitle } from '../SessionSummary/MatchSummaryTitle'

export interface MatchSummaryDialogProps {
  open: boolean
  session: GameSession
  onPlayAgain: () => void
  onUndoLastDart: () => void
}

export const MatchSummaryDialog = ({
  open,
  session,
  onPlayAgain,
  onUndoLastDart,
}: MatchSummaryDialogProps) => {
  const { user, profile, isConfigured } = useAuth()
  const [signInDialogOpen, setSignInDialogOpen] = useState(false)
  const shareRootRef = useRef<HTMLDivElement>(null)
  const header = getMatchSummaryHeader(session)
  const showSignIn = isSignInEnabled && isConfigured && user === null
  const playerName = resolveSharePlayerNameFromSession(session, profile?.displayName)

  return (
    <Dialog.Root
      open={open}
      placement="center"
      closeOnInteractOutside={false}
      closeOnEscape={false}
    >
      <Dialog.Backdrop />
      <Dialog.Positioner>
        <Dialog.Content
          bg={darkDialogContentProps.bg}
          borderWidth={darkDialogContentProps.borderWidth}
          borderColor={darkDialogContentProps.borderColor}
          color={darkDialogContentProps.color}
          shadow={darkDialogContentProps.shadow}
          w="full"
          maxW={{ base: 'calc(100vw - 2rem)', sm: '28rem', md: '36rem', lg: '42rem' }}
        >
          <Box ref={shareRootRef} data-share-root="">
            <Dialog.Header>
              <Dialog.Title color="white" w="full">
                <MatchSummaryTitle header={header} playerName={playerName} branded />
              </Dialog.Title>
            </Dialog.Header>
            <Dialog.Body pb={2}>
              <MatchSummaryBody session={session} />
            </Dialog.Body>
          </Box>
          <ShareResultActions shareRootRef={shareRootRef} fileNameParts={[header.modeLabel]} />
          <Dialog.Footer>
            <Stack gap={3} w="full">
              <Stack direction={{ base: 'column', sm: 'row' }} gap={3} w="full">
                <Button variant="cancel" flex="1" onClick={onUndoLastDart}>
                  Undo last dart
                </Button>
                <Button variant="emphasis" flex="1" onClick={onPlayAgain}>
                  Play again
                </Button>
                <Button asChild variant="cancel" flex="1">
                  <RouterLink to="/play">Finish</RouterLink>
                </Button>
              </Stack>
              {showSignIn && (
                <Button
                  variant="cta"
                  w="full"
                  onClick={() => {
                    setSignInDialogOpen(true)
                  }}
                >
                  Sign in to sync
                </Button>
              )}
            </Stack>
          </Dialog.Footer>
          <SignInDialog open={signInDialogOpen} onOpenChange={setSignInDialogOpen} />
        </Dialog.Content>
      </Dialog.Positioner>
    </Dialog.Root>
  )
}
