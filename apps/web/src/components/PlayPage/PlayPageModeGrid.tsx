import { Button, SimpleGrid, Text } from '@chakra-ui/react'
import { Link as RouterLink } from 'react-router-dom'
import { isOnlineMatchesEnabled } from '../../lib/matchServer/config'
import { LiveIndicator } from '../LiveIndicator/LiveIndicator'
import type { PlayPageModeLink } from './playPageModes'

export interface PlayPageModeGridProps {
  modes: readonly PlayPageModeLink[]
}

export const PlayPageModeGrid = ({ modes }: PlayPageModeGridProps) => (
  <SimpleGrid columns={{ base: 2, lg: 3 }} gap={4}>
    {modes.map((mode) => (
      <Button
        key={mode.id}
        asChild
        variant="cta"
        h="auto"
        py={5}
        px={5}
        flexDirection="column"
        alignItems="flex-start"
        gap={1}
        textAlign="left"
        whiteSpace="normal"
        w="full"
        minW={0}
        position="relative"
      >
        <RouterLink to={mode.to} style={{ minWidth: 0 }}>
          <LiveIndicator show={isOnlineMatchesEnabled && mode.onlineCapable === true} />
          <Text fontSize="lg" fontWeight="semibold" color="white" whiteSpace="normal">
            {mode.label}
          </Text>
        </RouterLink>
      </Button>
    ))}
  </SimpleGrid>
)
