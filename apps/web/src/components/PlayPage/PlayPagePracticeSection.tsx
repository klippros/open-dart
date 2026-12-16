import { Heading, Stack } from '@chakra-ui/react'
import { PlayPageModeGrid } from './PlayPageModeGrid'
import { PRACTICE_MODES } from './playPageModes'

export const PlayPagePracticeSection = () => (
  <Stack gap={4}>
    <Heading as="h2" size="lg" color="white" fontFamily="Archivo Black, sans-serif">
      Practice
    </Heading>
    <PlayPageModeGrid modes={PRACTICE_MODES} />
  </Stack>
)
