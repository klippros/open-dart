import { SimpleGrid, Stack } from '@chakra-ui/react'
import {
  computeAroundTheClockSingleSessionStats,
  computeAroundTheClockSingleSessionTargets,
} from '@open-dart/analytics/aroundTheClockStats'
import { formatCount, formatInteger } from '../../lib/analytics/formatAnalytics'
import type { GameSession } from '@open-dart/game/types/gameSession'
import { AroundTheClockHeatmap } from '../OwnProfileStats/AroundTheClockHeatmap/AroundTheClockHeatmap'
import { StatCard } from './StatCard'

export interface AroundTheClockSummaryPanelProps {
  session: GameSession
}

const formatPerFieldDetail = (value: number | null): string | undefined =>
  value === null ? undefined : `${formatCount(value)} per field`

export const AroundTheClockSummaryPanel = ({ session }: AroundTheClockSummaryPanelProps) => {
  const stats = computeAroundTheClockSingleSessionStats(session)
  const targets = computeAroundTheClockSingleSessionTargets(session)

  if (stats === null || targets === null) {
    return null
  }

  return (
    <Stack gap={4}>
      <SimpleGrid columns={{ base: 1, sm: 2 }} gap={3}>
        <StatCard
          label="Darts thrown"
          value={formatInteger(stats.dartsThrown)}
          detail={formatPerFieldDetail(stats.avgDartsPerField)}
        />
        <StatCard
          label="Fields completed"
          value={`${stats.fieldsCompleted}/${stats.totalFields}`}
          detail={
            stats.isComplete
              ? 'Full run complete'
              : stats.currentTargetLabel === null
                ? undefined
                : `Stopped on ${stats.currentTargetLabel}`
          }
        />
      </SimpleGrid>
      <AroundTheClockHeatmap targets={targets} />
    </Stack>
  )
}
