import { Box, Dialog, Portal, Stack } from '@chakra-ui/react'
import { useRef } from 'react'
import type { GameSession } from '@open-dart/game/types/gameSession'
import { useAuth } from '../../hooks/authContext'
import { getMatchSummaryHeader } from '../../lib/history/sessionSummary'
import { darkDialogContentProps } from '../darkDialogContentProps'
import { ShareResultActions } from '../ShareResultImage/ShareResultActions'
import {
  resolveSharePlayerName,
  resolveSharePlayerNameFromSession,
} from '../ShareResultImage/resolveSharePlayerName'
import { MatchSummaryBody } from '../SessionSummary/MatchSummaryBody'
import { MatchSummaryTitle } from '../SessionSummary/MatchSummaryTitle'

export interface SessionSummaryDialogProps {
  open: boolean
  session: GameSession | null
  initialLegNumber?: number | null
  playerName?: string | null
  onClose: () => void
}

export const SessionSummaryDialog = ({
  open,
  session,
  initialLegNumber,
  playerName: playerNameProp = null,
  onClose,
}: SessionSummaryDialogProps) => {
  const { profile } = useAuth()
  const shareRootRef = useRef<HTMLDivElement>(null)

  if (session === null) {
    return null
  }

  const header = getMatchSummaryHeader(session)
  const playerName =
    resolveSharePlayerName(playerNameProp, null) ??
    resolveSharePlayerNameFromSession(session, profile?.displayName)

  return (
    <Dialog.Root
      open={open}
      placement="center"
      onOpenChange={(details) => {
        if (!details.open) {
          onClose()
        }
      }}
    >
      <Portal>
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
              <Dialog.Body>
                <MatchSummaryBody session={session} initialLegNumber={initialLegNumber} />
              </Dialog.Body>
            </Box>
            <Dialog.Footer>
              <Stack w="full">
                <ShareResultActions shareRootRef={shareRootRef} />
              </Stack>
            </Dialog.Footer>
            <Dialog.CloseTrigger />
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  )
}
