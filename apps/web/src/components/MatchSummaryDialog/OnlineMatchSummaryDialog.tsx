import { Badge, Box, Dialog, HStack, Stack, Text } from '@chakra-ui/react'
import { useRef } from 'react'
import {
  getOnlineMatchEndingLabel,
  getOnlineMatchSummaryHeader,
} from '../../lib/history/onlineHistorySummary'
import type { OnlineMatchHistoryRow } from '../../lib/matchServer/types'
import { useAuth } from '../../hooks/authContext'
import { darkDialogContentProps } from '../darkDialogContentProps'
import { ShareResultButton } from '../ShareResultImage/ShareResultButton'
import { resolveSharePlayerName } from '../ShareResultImage/resolveSharePlayerName'
import { MatchSummaryTitle } from '../SessionSummary/MatchSummaryTitle'
import { TruncatedName } from '../TruncatedName/TruncatedName'

export interface OnlineMatchSummaryDialogProps {
  open: boolean
  match: OnlineMatchHistoryRow | null
  playerName?: string | null
  onClose: () => void
}

export const OnlineMatchSummaryDialog = ({
  open,
  match,
  playerName: playerNameProp = null,
  onClose,
}: OnlineMatchSummaryDialogProps) => {
  const { profile } = useAuth()
  const shareRootRef = useRef<HTMLDivElement>(null)

  if (match === null) {
    return null
  }

  const header = getOnlineMatchSummaryHeader(match)
  const endingLabel = getOnlineMatchEndingLabel(match.endingKind)
  const legsLabel = `${match.legsToWin} leg${match.legsToWin === 1 ? '' : 's'}`
  const opponentName = match.opponentDisplayName
  const playerName =
    resolveSharePlayerName(playerNameProp, null) ??
    resolveSharePlayerName(profile?.displayName, null)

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
                <MatchSummaryTitle
                  header={header}
                  badge={
                    <Badge colorPalette="orange" variant="subtle">
                      Online
                    </Badge>
                  }
                />
              </Dialog.Title>
            </Dialog.Header>
            <Dialog.Body>
              <Stack gap={1}>
                {opponentName !== null && (
                  <HStack gap={1} minW={0}>
                    <Text
                      as="span"
                      flexShrink={0}
                      fontSize="sm"
                      color="whiteAlpha.900"
                      lineHeight="1.55"
                    >
                      vs
                    </Text>
                    <TruncatedName
                      name={opponentName}
                      fontSize="sm"
                      color="whiteAlpha.900"
                      lineHeight="1.55"
                    />
                  </HStack>
                )}
                <Text fontSize="sm" color="whiteAlpha.700" lineHeight="1.55">
                  {endingLabel} · {legsLabel}
                </Text>
              </Stack>
            </Dialog.Body>
          </Box>
          <Dialog.Footer>
            <Stack w="full">
              <ShareResultButton shareRootRef={shareRootRef} playerName={playerName} w="full" />
            </Stack>
          </Dialog.Footer>
          <Dialog.CloseTrigger />
        </Dialog.Content>
      </Dialog.Positioner>
    </Dialog.Root>
  )
}
