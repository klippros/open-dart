import { Box, Button, Dialog } from '@chakra-ui/react'
import { useRef } from 'react'
import type { GameSession } from '@open-dart/game/types/gameSession'
import { Link as RouterLink } from 'react-router-dom'
import { useAuth } from '../../hooks/authContext'
import { getMatchSummaryHeader } from '../../lib/history/sessionSummary'
import { darkDialogContentProps } from '../darkDialogContentProps'
import { ShareResultActions } from '../ShareResultImage/ShareResultActions'
import { resolveSharePlayerNameFromSession } from '../ShareResultImage/resolveSharePlayerName'
import { MatchSummaryBody } from '../SessionSummary/MatchSummaryBody'
import { MatchSummaryTitle } from '../SessionSummary/MatchSummaryTitle'

export interface OnlineMatchCompletedDialogProps {
  open: boolean
  session: GameSession
}

export const OnlineMatchCompletedDialog = ({ open, session }: OnlineMatchCompletedDialogProps) => {
  const { profile } = useAuth()
  const shareRootRef = useRef<HTMLDivElement>(null)

  if (!open) {
    return null
  }

  const header = getMatchSummaryHeader(session)
  const playerName = resolveSharePlayerNameFromSession(session, profile?.displayName)

  return (
    <Dialog.Root open placement="center" closeOnInteractOutside={false} closeOnEscape={false}>
      <Dialog.Backdrop />
      <Dialog.Positioner>
        <Dialog.Content
          bg={darkDialogContentProps.bg}
          borderWidth={darkDialogContentProps.borderWidth}
          borderColor={darkDialogContentProps.borderColor}
          color={darkDialogContentProps.color}
          shadow={darkDialogContentProps.shadow}
          w="full"
          maxW={{ base: 'calc(100vw - 2rem)', sm: '28rem', md: '36rem' }}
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
            <Button asChild variant="emphasis" w="full">
              <RouterLink to="/play">Back to play</RouterLink>
            </Button>
          </Dialog.Footer>
        </Dialog.Content>
      </Dialog.Positioner>
    </Dialog.Root>
  )
}
