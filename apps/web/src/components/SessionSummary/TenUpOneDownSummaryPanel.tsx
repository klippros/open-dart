import { SimpleGrid } from '@chakra-ui/react'
import { formatDoubleCheckout, formatInteger } from '../../lib/analytics/formatAnalytics'
import { computeTenUpOneDownSingleSessionStats } from '../../lib/tenUpOneDown/tenUpOneDownVisitStats'
import type { GameSession } from '@open-dart/game/types/gameSession'
import { StatCard } from './StatCard'

export interface TenUpOneDownSummaryPanelProps {
  session: GameSession
}

export const TenUpOneDownSummaryPanel = ({ session }: TenUpOneDownSummaryPanelProps) => {
  const stats = computeTenUpOneDownSingleSessionStats(session)

  if (stats === null) {
    return null
  }

  return (
    <SimpleGrid columns={{ base: 1, sm: 2 }} gap={3}>
      <StatCard
        label="Checkouts"
        value={formatInteger(stats.checkouts)}
        detail={`${stats.visitCount} visit${stats.visitCount === 1 ? '' : 's'}`}
      />
      <StatCard
        label="Checkout rate"
        value={formatDoubleCheckout({
          successes: stats.checkouts,
          attempts: stats.checkoutAttempts,
        })}
      />
      {stats.highestCheckout !== null && (
        <StatCard label="Highest checkout" value={formatInteger(stats.highestCheckout)} />
      )}
    </SimpleGrid>
  )
}
