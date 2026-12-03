import { Box, Flex, Spinner } from '@chakra-ui/react'
import { useLayoutEffect, useRef, useState } from 'react'
import type { DartThrow } from '@open-dart/game/types/dart'
import type { GameConfig, GameModeId } from '@open-dart/game/types/gameMode'
import type { Visit } from '@open-dart/game/types/visit'
import {
  COMPACT_VISIT_CARD_MIN_HEIGHT,
  COMPACT_VISIT_CARD_MIN_WIDTH,
  CompactVisitHistoryCard,
} from './CompactVisitHistoryCard'
import { getCompactVisitHistoryCards } from './compactVisitHistoryCards'

/** Width of the visit-card strip inside a score panel / shared board. */
export const COMPACT_VISIT_HISTORY_BAND_WIDTH = '80%'

export type CompactVisitHistoryAlign = 'center' | 'start' | 'end'

export interface CompactVisitHistoryRowProps {
  mode: GameModeId
  visits: Visit[]
  playerId: string
  currentLeg?: number
  config?: GameConfig
  pendingDarts?: DartThrow[]
  aroundTheClockTargetIndex?: number
  includePending?: boolean
  showWaitingVisit?: boolean
  /** Keep row height even when this player has no cards yet (two-player alignment). */
  reserveSpace?: boolean
  /**
   * Band placement on a shared score surface: center (default), or hug the
   * left/right side for multi-player boards like Hunter.
   */
  align?: CompactVisitHistoryAlign
}

const LEFT_FADE_MASK = 'linear-gradient(to right, transparent 0%, black 1.25rem, black 100%)'

const bandMarginProps = (align: CompactVisitHistoryAlign) => {
  if (align === 'start') {
    return { mr: 'auto' as const }
  }
  if (align === 'end') {
    return { ml: 'auto' as const }
  }
  return { mx: 'auto' as const }
}

export const CompactVisitHistoryRow = ({
  mode,
  visits,
  playerId,
  currentLeg,
  config,
  pendingDarts,
  aroundTheClockTargetIndex,
  includePending = false,
  showWaitingVisit = false,
  reserveSpace = false,
  align = 'center',
}: CompactVisitHistoryRowProps) => {
  const cards = getCompactVisitHistoryCards({
    mode,
    visits,
    playerId,
    currentLeg,
    config,
    pendingDarts,
    aroundTheClockTargetIndex,
    includePending,
  })
  const viewportRef = useRef<HTMLDivElement>(null)
  const trackRef = useRef<HTMLDivElement>(null)
  const [overflows, setOverflows] = useState(false)
  const bandMargins = bandMarginProps(align)

  const isEmpty = cards.length === 0 && !showWaitingVisit

  useLayoutEffect(() => {
    if (isEmpty) {
      setOverflows(false)
      return undefined
    }

    const viewport = viewportRef.current
    const track = trackRef.current
    if (viewport === null || track === null) {
      return undefined
    }

    const updateOverflow = () => {
      setOverflows(track.scrollWidth > viewport.clientWidth + 1)
    }

    updateOverflow()
    const observer = new ResizeObserver(updateOverflow)
    observer.observe(viewport)
    observer.observe(track)
    return () => {
      observer.disconnect()
    }
  }, [isEmpty, cards.length, showWaitingVisit])

  if (isEmpty && !reserveSpace) {
    return null
  }

  if (isEmpty) {
    return (
      <Box
        w={COMPACT_VISIT_HISTORY_BAND_WIDTH}
        maxW={COMPACT_VISIT_HISTORY_BAND_WIDTH}
        {...bandMargins}
        minW={0}
        minH={COMPACT_VISIT_CARD_MIN_HEIGHT}
        py={0.5}
        aria-hidden
      />
    )
  }

  return (
    <Box
      w={COMPACT_VISIT_HISTORY_BAND_WIDTH}
      maxW={COMPACT_VISIT_HISTORY_BAND_WIDTH}
      {...bandMargins}
      minW={0}
    >
      <Flex
        ref={viewportRef}
        overflow="hidden"
        w="full"
        minW={0}
        // flex-end keeps the newest (right) visible once the track overflows;
        // mx=auto on the track centers while there is free space.
        justify="flex-end"
        py={0.5}
        style={
          overflows
            ? {
                maskImage: LEFT_FADE_MASK,
                WebkitMaskImage: LEFT_FADE_MASK,
              }
            : undefined
        }
      >
        <Flex
          ref={trackRef}
          gap={1.5}
          align="stretch"
          flexShrink={0}
          minH={COMPACT_VISIT_CARD_MIN_HEIGHT}
          mx="auto"
        >
          {cards.map((card) => (
            <CompactVisitHistoryCard key={card.id} card={card} />
          ))}
          {showWaitingVisit && (
            <Box
              flexShrink={0}
              minW={COMPACT_VISIT_CARD_MIN_WIDTH}
              minH={COMPACT_VISIT_CARD_MIN_HEIGHT}
              borderRadius="8px"
              borderWidth="1px"
              borderColor="whiteAlpha.300"
              bg="whiteAlpha.100"
              display="flex"
              alignItems="center"
              justifyContent="center"
              role="status"
            >
              <Spinner
                size="xs"
                color="whiteAlpha.800"
                borderWidth="2px"
                aria-label="Waiting for opponent"
              />
            </Box>
          )}
        </Flex>
      </Flex>
    </Box>
  )
}
