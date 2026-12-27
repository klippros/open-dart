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
import {
  getVisitHistoryFadeMask,
  getVisitHistoryOverflowFades,
  getVisitHistoryWheelScrollLeft,
  visitHistoryIsAtEnd,
  visitHistoryOverflows,
} from './compactVisitHistoryScroll'
import type { VisitHistoryOverflowFades } from './compactVisitHistoryScroll'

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
  includePending?: boolean
  showWaitingVisit?: boolean
  /**
   * Band placement on a shared score surface: center (default), or hug the
   * left/right side for multi-player boards like Hunter.
   */
  align?: CompactVisitHistoryAlign
}

const NO_FADES: VisitHistoryOverflowFades = { fadeLeft: false, fadeRight: false }

const bandMarginProps = (align: CompactVisitHistoryAlign) => {
  if (align === 'start') {
    return { mr: 'auto' as const }
  }
  if (align === 'end') {
    return { ml: 'auto' as const }
  }
  return { mx: 'auto' as const }
}

const readScrollMetrics = (viewport: HTMLDivElement) => ({
  scrollLeft: viewport.scrollLeft,
  clientWidth: viewport.clientWidth,
  scrollWidth: viewport.scrollWidth,
})

export const CompactVisitHistoryRow = ({
  mode,
  visits,
  playerId,
  currentLeg,
  config,
  pendingDarts,
  includePending = false,
  showWaitingVisit = false,
  align = 'center',
}: CompactVisitHistoryRowProps) => {
  const cards = getCompactVisitHistoryCards({
    mode,
    visits,
    playerId,
    currentLeg,
    config,
    pendingDarts,
    includePending,
  })
  const viewportRef = useRef<HTMLDivElement>(null)
  const trackRef = useRef<HTMLDivElement>(null)
  const previousEntryCountRef = useRef(0)
  const pinToNewestRef = useRef(true)
  const [overflows, setOverflows] = useState(false)
  const [fades, setFades] = useState<VisitHistoryOverflowFades>(NO_FADES)
  const bandMargins = bandMarginProps(align)
  const entryCount = cards.length + (showWaitingVisit ? 1 : 0)
  const isEmpty = entryCount === 0
  const fadeMask = getVisitHistoryFadeMask(fades)

  const syncScrollChrome = (viewport: HTMLDivElement) => {
    const metrics = readScrollMetrics(viewport)
    setOverflows(visitHistoryOverflows(metrics))
    setFades(getVisitHistoryOverflowFades(metrics))
  }

  const scrollToNewest = (viewport: HTMLDivElement) => {
    viewport.scrollLeft = viewport.scrollWidth
    syncScrollChrome(viewport)
  }

  useLayoutEffect(() => {
    if (isEmpty) {
      previousEntryCountRef.current = 0
      pinToNewestRef.current = true
      setOverflows(false)
      setFades(NO_FADES)
      return undefined
    }

    const viewport = viewportRef.current
    const track = trackRef.current
    if (viewport === null || track === null) {
      return undefined
    }

    const entryAdded = entryCount > previousEntryCountRef.current
    previousEntryCountRef.current = entryCount

    if (entryAdded) {
      pinToNewestRef.current = true
    }

    if (pinToNewestRef.current) {
      scrollToNewest(viewport)
    } else {
      syncScrollChrome(viewport)
    }

    const observer = new ResizeObserver(() => {
      const current = viewportRef.current
      if (current === null) {
        return
      }

      if (pinToNewestRef.current || visitHistoryIsAtEnd(readScrollMetrics(current))) {
        pinToNewestRef.current = true
        current.scrollLeft = current.scrollWidth
      }
      syncScrollChrome(current)
    })
    observer.observe(viewport)
    observer.observe(track)

    const handleWheel = (event: WheelEvent) => {
      const current = viewportRef.current
      if (current === null) {
        return
      }

      const nextScrollLeft = getVisitHistoryWheelScrollLeft(
        readScrollMetrics(current),
        event.deltaX,
        event.deltaY,
      )
      if (nextScrollLeft === null) {
        return
      }

      event.preventDefault()
      current.scrollLeft = nextScrollLeft
      syncScrollChrome(current)
    }

    viewport.addEventListener('wheel', handleWheel, { passive: false })

    return () => {
      observer.disconnect()
      viewport.removeEventListener('wheel', handleWheel)
    }
  }, [isEmpty, entryCount, overflows])

  // Keep the row height before the first card so the score card doesn't jump.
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
        overflowX="auto"
        overflowY="hidden"
        className="hide-scrollbar"
        w="full"
        minW={0}
        justify={overflows ? 'flex-start' : 'center'}
        py={0.5}
        css={{
          overscrollBehaviorX: 'contain',
          WebkitOverflowScrolling: 'touch',
        }}
        style={
          fadeMask === undefined
            ? undefined
            : {
                maskImage: fadeMask,
                WebkitMaskImage: fadeMask,
              }
        }
        onScroll={(event) => {
          pinToNewestRef.current = visitHistoryIsAtEnd(readScrollMetrics(event.currentTarget))
          syncScrollChrome(event.currentTarget)
        }}
      >
        <Flex
          ref={trackRef}
          gap={1.5}
          align="stretch"
          flexShrink={0}
          minH={COMPACT_VISIT_CARD_MIN_HEIGHT}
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
