import { Box, Flex, Spinner } from '@chakra-ui/react'
import type { DartThrow } from '@open-dart/game/types/dart'
import type { GameConfig, GameModeId } from '@open-dart/game/types/gameMode'
import type { Visit } from '@open-dart/game/types/visit'
import { CompactVisitHistoryCard } from './CompactVisitHistoryCard'
import { getCompactVisitHistoryCards } from './compactVisitHistoryCards'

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

  if (cards.length === 0 && !showWaitingVisit) {
    return null
  }

  return (
    <Flex
      gap={1.5}
      overflowX="auto"
      w="full"
      minW={0}
      className="hide-scrollbar"
      py={0.5}
      align="stretch"
    >
      {showWaitingVisit && (
        <Box
          flexShrink={0}
          w="2.75rem"
          minH="3.5rem"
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
      {cards.map((card) => (
        <CompactVisitHistoryCard key={card.id} card={card} />
      ))}
    </Flex>
  )
}
