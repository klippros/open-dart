import { Box, Flex, Stack, Text } from '@chakra-ui/react'
import type { NinetyNineDartsLiveScoreMetric } from '@open-dart/analytics/ninetyNineVisitStats'
import type { DartThrow } from '@open-dart/game/types/dart'
import { GameModeId } from '@open-dart/game/types/gameMode'
import type { GameConfig } from '@open-dart/game/types/gameMode'
import type { Visit } from '@open-dart/game/types/visit'
import { CompactVisitHistoryRow } from './CompactVisitHistoryRow'

export interface NinetyNineDartsScorePanelProps {
  metrics: NinetyNineDartsLiveScoreMetric[]
  isActive?: boolean
  playerId: string
  visits?: Visit[]
  pendingDarts?: DartThrow[]
  currentLeg?: number
  config?: GameConfig
  waitingPlayerId?: string | null
}

export const NinetyNineDartsScorePanel = ({
  metrics,
  isActive = true,
  playerId,
  visits = [],
  pendingDarts = [],
  currentLeg,
  config,
  waitingPlayerId = null,
}: NinetyNineDartsScorePanelProps) => (
  <Box
    px={4}
    py={4}
    borderRadius="16px"
    borderWidth="1px"
    borderColor={isActive ? 'whiteAlpha.500' : 'whiteAlpha.200'}
    bg={isActive ? 'whiteAlpha.100' : 'whiteAlpha.50'}
  >
    <Stack gap={4}>
      <CompactVisitHistoryRow
        mode={GameModeId.NinetyNineDarts}
        visits={visits}
        playerId={playerId}
        currentLeg={currentLeg}
        config={config}
        pendingDarts={pendingDarts}
        includePending
        showWaitingVisit={waitingPlayerId === playerId}
      />

      <Flex align="stretch" justify="space-between" gap={2} w="full">
        {metrics.map((metric) => (
          <Flex
            key={metric.label}
            direction="column"
            align="center"
            justify="center"
            flex="1"
            minW={0}
          >
            <Text
              color="white"
              fontFamily="Archivo Black, sans-serif"
              fontSize={{ base: '3xl', sm: '4xl' }}
              lineHeight="1"
              textAlign="center"
            >
              {metric.value}
            </Text>
            <Text mt={2} fontSize="sm" color="whiteAlpha.600" textAlign="center" lineHeight="1.2">
              {metric.label}
            </Text>
          </Flex>
        ))}
      </Flex>
    </Stack>
  </Box>
)
