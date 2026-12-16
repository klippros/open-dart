import { Heading, Stack } from '@chakra-ui/react'
import { PlayPageModeGrid } from './PlayPageModeGrid'
import { MATCH_MODES } from './playPageModes'

export const PlayPageMatchSection = () => (
  <Stack gap={4}>
    <Heading as="h2" size="lg" color="white" fontFamily="Archivo Black, sans-serif">
      Match
    </Heading>
    <PlayPageModeGrid modes={MATCH_MODES} />
  </Stack>
)
