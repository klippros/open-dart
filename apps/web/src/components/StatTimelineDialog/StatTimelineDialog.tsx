import { Box, Dialog, Portal, Stack, Text } from '@chakra-ui/react'
import { useRef } from 'react'
import type { StatTimeline, StatTimelinePoint } from '../../lib/analytics/statTimelines'
import { darkDialogContentProps } from '../darkDialogContentProps'
import { ShareResultButton } from '../ShareResultImage/ShareResultButton'
import { resolveSharePlayerName } from '../ShareResultImage/resolveSharePlayerName'
import { StatTimelineChart } from './StatTimelineChart'

export interface StatTimelineDialogProps {
  open: boolean
  timeline: StatTimeline | null
  playerName?: string | null
  onClose: () => void
  onPointClick?: (point: StatTimelinePoint) => void
}

const formatPointUnit = (unit: StatTimeline['pointUnitLabel'], count: number): string => {
  if (unit === 'leg') {
    return count === 1 ? 'leg' : 'legs'
  }

  return count === 1 ? 'session' : 'sessions'
}

export const StatTimelineDialog = ({
  open,
  timeline,
  playerName: playerNameProp = null,
  onClose,
  onPointClick,
}: StatTimelineDialogProps) => {
  const shareRootRef = useRef<HTMLDivElement>(null)

  if (timeline === null) {
    return null
  }

  const plottablePoints = timeline.points.filter((point) => point.value !== null)
  const unitLabel = formatPointUnit(timeline.pointUnitLabel, plottablePoints.length)
  const playerName = resolveSharePlayerName(playerNameProp, null)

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
            w="calc(100vw - 2rem)"
            maxW="none"
            mx="auto"
            overflow="hidden"
          >
            <Box ref={shareRootRef} data-share-root="">
              <Dialog.Header
                px={{ base: 4, md: 6 }}
                flexDirection="column"
                alignItems="flex-start"
                gap={1}
              >
                <Dialog.Title color="white">{timeline.metricLabel}</Dialog.Title>
                <Dialog.Description color="whiteAlpha.700" fontSize="sm">
                  {timeline.scopeLabel} · {plottablePoints.length} {unitLabel} with data · select a
                  point for details, then tap the card to open the session
                </Dialog.Description>
              </Dialog.Header>
              <Dialog.Body px={{ base: 3, md: 6 }} pb={{ base: 4, md: 6 }} overflow="visible">
                {plottablePoints.length > 0 ? (
                  <StatTimelineChart
                    points={timeline.points}
                    format={timeline.format}
                    onPointClick={onPointClick}
                  />
                ) : (
                  <Text fontSize="sm" color="whiteAlpha.700" lineHeight="1.55">
                    No {formatPointUnit(timeline.pointUnitLabel, 2)} in this period have a value for
                    this stat yet.
                  </Text>
                )}
              </Dialog.Body>
            </Box>
            <Dialog.Footer px={{ base: 4, md: 6 }}>
              <Stack w="full">
                <ShareResultButton
                  shareRootRef={shareRootRef}
                  playerName={playerName}
                  fileName="open-dart-chart.png"
                  w="full"
                />
              </Stack>
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  )
}
