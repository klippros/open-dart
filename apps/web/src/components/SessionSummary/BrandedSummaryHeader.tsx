import { Stack, Text } from '@chakra-ui/react'
import type { ReactNode } from 'react'
import { SummaryCardLogo } from './SummaryCardLogo'

export interface BrandedSummaryHeaderProps {
  title: string
  subtitle: string
  playerName?: string | null
  badge?: ReactNode
}

/** Logo + title/date-style header for non-match summary cards (e.g. timeline charts). */
export const BrandedSummaryHeader = ({
  title,
  subtitle,
  playerName = null,
  badge,
}: BrandedSummaryHeaderProps) => (
  <Stack gap={3} w="full">
    <Stack direction="row" align="flex-start" justify="space-between" gap={3} w="full">
      <SummaryCardLogo />
      <Stack gap={0} align="flex-end" textAlign="right" minW={0}>
        <Stack direction="row" align="center" gap={2} justify="flex-end" minW={0}>
          <Text fontWeight="semibold" color="white" truncate>
            {title}
          </Text>
          {badge}
        </Stack>
        <Text fontSize="sm" color="whiteAlpha.600" fontWeight="normal">
          {subtitle}
        </Text>
      </Stack>
    </Stack>
    {playerName !== null && (
      <Stack direction="row" align="center" justify="flex-end" gap={3} w="full">
        <Text fontWeight="semibold" color="white" truncate textAlign="right">
          {playerName}
        </Text>
      </Stack>
    )}
  </Stack>
)
