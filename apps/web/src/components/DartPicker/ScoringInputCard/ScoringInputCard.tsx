import { Box, Flex } from '@chakra-ui/react'
import type { ReactNode } from 'react'
import { VisitInputMode } from '@open-dart/game/types/visit'
import { ScoringFolderTab } from './ScoringFolderTab'

export interface ScoringInputCardProps {
  entryMode: VisitInputMode
  visitTabDisabled?: boolean
  onEntryModeChange: (mode: VisitInputMode) => void
  children: ReactNode
}

export const ScoringInputCard = ({
  entryMode,
  visitTabDisabled = false,
  onEntryModeChange,
  children,
}: ScoringInputCardProps) => (
  <Flex direction="column" h="100%" minH={0} w="full">
    <Flex flexShrink={0} justify="flex-end" align="flex-end" gap={1} mb={2}>
      <ScoringFolderTab
        label="Visit"
        active={entryMode === VisitInputMode.VisitScore}
        disabled={visitTabDisabled}
        onClick={() => {
          onEntryModeChange(VisitInputMode.VisitScore)
        }}
      />
      <ScoringFolderTab
        label="Dart"
        active={entryMode === VisitInputMode.PerDart}
        onClick={() => {
          onEntryModeChange(VisitInputMode.PerDart)
        }}
      />
    </Flex>
    <Box flex="1" minH={0} display="flex" flexDirection="column">
      {children}
    </Box>
  </Flex>
)
