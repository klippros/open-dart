import { Box, Stack, Text } from '@chakra-ui/react'
import type { ReactNode } from 'react'
import type { MatchSummaryHeader } from '../../lib/history/sessionSummary'
import { SummaryCardLogo } from './SummaryCardLogo'

export interface MatchSummaryTitleProps {
  header: MatchSummaryHeader
  badge?: ReactNode
  /** Shown on the branded second row (dialogs / share cards). */
  playerName?: string | null
  /** Logo + title/date row and result/name row for summary cards. */
  branded?: boolean
}

export const MatchSummaryTitle = ({
  header,
  badge,
  playerName = null,
  branded = false,
}: MatchSummaryTitleProps) => {
  if (!branded) {
    return (
      <Stack gap={1} w="full">
        <Stack direction="row" align="center" justify="space-between" gap={3} w="full">
          <Stack direction="row" align="center" gap={2} minW={0}>
            <Text fontWeight="semibold" color="white" truncate>
              {header.modeLabel}
            </Text>
            {badge}
          </Stack>
          {header.resultLabel !== null && (
            <Text fontWeight="semibold" color="white" flexShrink={0}>
              {header.resultLabel}
            </Text>
          )}
        </Stack>
        <Text fontSize="sm" color="whiteAlpha.600" fontWeight="normal">
          {header.completedAtLabel}
        </Text>
      </Stack>
    )
  }

  const showSecondRow = header.resultLabel !== null || playerName !== null

  return (
    <Stack gap={3} w="full">
      <Stack direction="row" align="flex-start" justify="space-between" gap={3} w="full">
        <SummaryCardLogo />
        <Stack gap={0} align="flex-end" textAlign="right" minW={0}>
          <Stack direction="row" align="center" gap={2} justify="flex-end" minW={0}>
            <Text fontWeight="semibold" color="white" truncate>
              {header.modeLabel}
            </Text>
            {badge}
          </Stack>
          <Text fontSize="sm" color="whiteAlpha.600" fontWeight="normal">
            {header.completedAtLabel}
          </Text>
        </Stack>
      </Stack>
      {showSecondRow && (
        <Stack direction="row" align="center" justify="space-between" gap={3} w="full">
          {header.resultLabel !== null ? (
            <Text fontWeight="semibold" color="white" minW={0}>
              {header.resultLabel}
            </Text>
          ) : (
            <Box />
          )}
          {playerName !== null && (
            <Text fontWeight="semibold" color="white" truncate textAlign="right" flexShrink={0}>
              {playerName}
            </Text>
          )}
        </Stack>
      )}
    </Stack>
  )
}
