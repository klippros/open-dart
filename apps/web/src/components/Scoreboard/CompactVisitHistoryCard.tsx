import { Box, Text } from '@chakra-ui/react'
import { CompactVisitCardTone } from './compactVisitHistoryCards'
import type { CompactVisitCard } from './compactVisitHistoryCards'

const TONE_STYLES: Record<
  CompactVisitCardTone,
  { bg: string; borderColor: string; bodyColor: string; smallColor: string }
> = {
  [CompactVisitCardTone.White]: {
    bg: 'whiteAlpha.100',
    borderColor: 'whiteAlpha.300',
    bodyColor: 'white',
    smallColor: 'whiteAlpha.600',
  },
  [CompactVisitCardTone.Red]: {
    bg: 'red.900',
    borderColor: 'red.400',
    bodyColor: 'red.100',
    smallColor: 'red.200',
  },
  [CompactVisitCardTone.Green]: {
    bg: 'green.900',
    borderColor: 'green.400',
    bodyColor: 'green.100',
    smallColor: 'green.200',
  },
  [CompactVisitCardTone.Gold]: {
    bg: 'yellow.900',
    borderColor: 'yellow.400',
    bodyColor: 'yellow.100',
    smallColor: 'yellow.200',
  },
}

export interface CompactVisitHistoryCardProps {
  card: CompactVisitCard
}

export const CompactVisitHistoryCard = ({ card }: CompactVisitHistoryCardProps) => {
  const styles = TONE_STYLES[card.tone]

  return (
    <Box
      flexShrink={0}
      w="2.75rem"
      minH="3.5rem"
      px={1}
      py={1.5}
      borderRadius="8px"
      borderWidth="1px"
      borderColor={styles.borderColor}
      bg={styles.bg}
      display="flex"
      flexDirection="column"
      alignItems="center"
      justifyContent="space-between"
      textAlign="center"
      aria-label={`${card.smallPrint} ${card.body}`}
    >
      <Text
        fontSize="2xs"
        lineHeight="1"
        color={styles.smallColor}
        whiteSpace="nowrap"
        overflow="hidden"
        textOverflow="ellipsis"
        maxW="100%"
      >
        {card.smallPrint}
      </Text>
      <Text
        fontFamily="Archivo Black, sans-serif"
        fontSize="md"
        lineHeight="1"
        color={styles.bodyColor}
        mt={1}
      >
        {card.body}
      </Text>
    </Box>
  )
}
